import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { campoAtivoId } from '@/lib/campoAtivo';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { podeIgreja } from '@/lib/financeiro/saldos';
import { conferirComIa, type LinhaParaIa } from '@/lib/financeiro/extratoIa';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST { churchId, itens } → conferência da prévia do extrato pela IA do campo.
 * Nada é gravado: devolve alertas e planos sugeridos para a tabela da prévia.
 */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'extrato_bancario.importacao.importar');
    if (negado) return negado;
    const b = await req.json().catch(() => ({}));
    const churchId = String(b.churchId || '');
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    const linhas: LinhaParaIa[] = (Array.isArray(b.itens) ? b.itens : []).slice(0, 5000).map((bruto: unknown) => { const x = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>; return {
      indice: Number(x.indice), data: String(x.data ?? '').slice(0, 10), tipo: x.tipo === 'D' ? 'D' : 'C',
      valor: Number(x.valor) || 0, historico: String(x.historico ?? '').slice(0, 300), documento: x.documento ? String(x.documento).slice(0, 60) : null,
      situacao: String(x.situacao ?? '').slice(0, 40), plano: x.plano ? String(x.plano).slice(0, 120) : null,
    }; }).filter((l: LinhaParaIa) => Number.isInteger(l.indice));
    if (!linhas.length) return NextResponse.json({ error: 'Nada para conferir.' }, { status: 400 });
    const planos = await prisma.$queryRawUnsafe<Array<{ nome: string; tipo: string }>>(
      `select nome, tipo from plano_de_contas where ativo and nome is not null order by nome limit 1000`);
    const r = await conferirComIa(campoAtivoId(user), linhas, planos);
    return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } });
  });
}
