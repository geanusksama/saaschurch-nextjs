import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { dataValida, podeIgreja, resumoPeriodo } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

/**
 * GET ?churchId=&de=AAAA-MM-DD&ate=AAAA-MM-DD
 * Saldo anterior ao período, entradas, saídas, saldo final e saldo por conta.
 * Usado pelo Livro Caixa para o mês não começar do zero.
 */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'cashbook.view');
    if (negado) return negado;
    const p = req.nextUrl.searchParams;
    const churchId = p.get('churchId') || '';
    const de = p.get('de'), ate = p.get('ate');
    if (!churchId || !dataValida(de) || !dataValida(ate) || ate < de) {
      return NextResponse.json({ error: 'Informe a igreja e um período válido.' }, { status: 400 });
    }
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    return NextResponse.json(await resumoPeriodo(churchId, de, ate), { headers: { 'Cache-Control': 'no-store' } });
  });
}
