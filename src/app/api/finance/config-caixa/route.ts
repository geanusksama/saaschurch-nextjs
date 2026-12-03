import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { campoAtivoId } from '@/lib/campoAtivo';
import { acumulaSaldo, podeIgreja } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET ?churchId= → { acumula } — a igreja leva o saldo de um mês para o outro? */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.view');
    if (negado) return negado;
    // Lista (tabela de Abertura e Fechamento): ?churchIds=a,b,c → { acumula: { id: bool } }
    const lista = (req.nextUrl.searchParams.get('churchIds') || '').split(',').filter((x) => UUID.test(x)).slice(0, 2000);
    if (lista.length) {
      const linhas = await prisma.$queryRawUnsafe<Array<{ id: string; acumula: boolean }>>(
        `select c.id::text, coalesce(f.acumular_saldo, false) as acumula
           from churches c join regionais r on r.id = c.regional_id
           left join financeiro_config_igreja f on f.church_id = c.id
          where c.id = any($1::uuid[]) and r.campo_id = $2::uuid`, lista, campoAtivoId(user));
      return NextResponse.json({ acumula: Object.fromEntries(linhas.map((l) => [l.id, l.acumula])) }, { headers: NO_STORE });
    }
    const churchId = req.nextUrl.searchParams.get('churchId') || '';
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    return NextResponse.json({ acumula: await acumulaSaldo(churchId) }, { headers: NO_STORE });
  });
}

/** PUT { churchId, acumula } — liga/desliga o saldo acumulado da igreja. */
export async function PUT(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.config.saldo_anterior');
    if (negado) return negado;
    const b = await req.json().catch(() => ({}));
    const churchId = typeof b.churchId === 'string' ? b.churchId : '';
    if (!UUID.test(churchId) || typeof b.acumula !== 'boolean') return NextResponse.json({ error: 'Informe a igreja e a opção.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    await prisma.$executeRawUnsafe(
      `insert into financeiro_config_igreja (church_id, acumular_saldo, updated_by, updated_by_nome, updated_at)
       values ($1::uuid, $2, $3::uuid, $4, now())
       on conflict (church_id) do update set acumular_saldo = excluded.acumular_saldo, updated_by = excluded.updated_by,
         updated_by_nome = excluded.updated_by_nome, updated_at = now()`,
      churchId, b.acumula, user.id, user.fullName || user.email || 'Usuário');
    return NextResponse.json({ ok: true, acumula: b.acumula }, { headers: NO_STORE });
  });
}
