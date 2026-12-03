import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { campoAtivoId } from '@/lib/campoAtivo';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { dataValida, podeIgreja } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET ?churchId= → saldos de implantação da igreja (um por conta e data). */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.view');
    if (negado) return negado;
    const churchId = req.nextUrl.searchParams.get('churchId') || '';
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    const linhas = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `select si.id::text, si.banco_id::text as "bancoId", coalesce(b.nome, 'Sem conta') as conta, to_char(si.data_saldo, 'YYYY-MM-DD') as "dataSaldo",
              si.valor::float8 as valor, si.observacao, si.created_by_nome as "criadoPor", si.created_at as "criadoEm"
         from financeiro_saldos_iniciais si left join bancos b on b.id = si.banco_id
        where si.church_id = $1::uuid order by si.data_saldo desc, conta`, churchId);
    return NextResponse.json({ saldos: linhas }, { headers: NO_STORE });
  });
}

/** POST { churchId, bancoId|null, dataSaldo, valor, observacao? } — grava (ou troca) a implantação da conta na data. */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.saldo_inicial.registrar');
    if (negado) return negado;
    const b = await req.json().catch(() => ({}));
    const churchId = typeof b.churchId === 'string' ? b.churchId : '';
    const bancoId = typeof b.bancoId === 'string' && UUID.test(b.bancoId) ? b.bancoId : null;
    const valor = Number(String(b.valor ?? '').replace(',', '.'));
    const observacao = typeof b.observacao === 'string' ? b.observacao.trim().slice(0, 500) || null : null;
    if (!UUID.test(churchId) || !dataValida(b.dataSaldo) || !Number.isFinite(valor) || Math.abs(valor) > 1e12) {
      return NextResponse.json({ error: 'Informe igreja, data e valor válidos.' }, { status: 400 });
    }
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    if (bancoId) {
      // Conta tem que ser do campo ativo (ou global, sem campo).
      const ok = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
        `select id::text from bancos where id = $1::uuid and (campo_id is null or campo_id = $2::uuid)`, bancoId, campoAtivoId(user));
      if (!ok.length) return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 400 });
    }
    // Mês já fechado não aceita implantação: mudaria o saldo registrado.
    const fechado = await prisma.$queryRawUnsafe<Array<{ ano: number }>>(
      `select ano from financeiro_fechamentos where church_id = $1::uuid and situacao = 'FECHADO'
          and make_date(ano, mes, 1) + interval '1 month' > $2::date limit 1`, churchId, b.dataSaldo);
    if (fechado.length) return NextResponse.json({ error: 'Há mês fechado a partir desta data. Estorne o fechamento antes de registrar o saldo.' }, { status: 409 });
    const nome = user.fullName || user.email || 'Usuário';
    await prisma.$transaction([
      prisma.$executeRawUnsafe(
        `delete from financeiro_saldos_iniciais where church_id = $1::uuid and banco_id is not distinct from $2::uuid and data_saldo = $3::date`,
        churchId, bancoId, b.dataSaldo),
      prisma.$executeRawUnsafe(
        `insert into financeiro_saldos_iniciais (church_id, banco_id, data_saldo, valor, observacao, created_by, created_by_nome)
         values ($1::uuid, $2::uuid, $3::date, $4, $5, $6::uuid, $7)`,
        churchId, bancoId, b.dataSaldo, Math.round(valor * 100) / 100, observacao, user.id, nome),
    ]);
    return NextResponse.json({ ok: true });
  });
}

/** DELETE ?id= — remove uma implantação. */
export async function DELETE(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.saldo_inicial.excluir');
    if (negado) return negado;
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!UUID.test(id)) return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
    const [si] = await prisma.$queryRawUnsafe<Array<{ church_id: string; data_saldo: Date }>>(
      `select church_id::text, data_saldo from financeiro_saldos_iniciais where id = $1::uuid`, id);
    if (!si || !(await podeIgreja(user, si.church_id))) return NextResponse.json({ error: 'Registro não encontrado.' }, { status: 404 });
    const fechado = await prisma.$queryRawUnsafe<Array<{ ano: number }>>(
      `select ano from financeiro_fechamentos where church_id = $1::uuid and situacao = 'FECHADO'
          and make_date(ano, mes, 1) + interval '1 month' > $2::date limit 1`, si.church_id, si.data_saldo);
    if (fechado.length) return NextResponse.json({ error: 'Há mês fechado a partir desta data. Estorne o fechamento antes.' }, { status: 409 });
    await prisma.$executeRawUnsafe(`delete from financeiro_saldos_iniciais where id = $1::uuid`, id);
    return NextResponse.json({ ok: true });
  });
}
