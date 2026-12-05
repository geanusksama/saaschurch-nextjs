import { NextRequest } from 'next/server';
import { ErroDetalhe, listarPessoas } from '@/lib/mobile/dashboard';
import { negado, pode } from '@/lib/mobile/acesso';
import { ErroMobile } from '@/lib/mobile/recursosServidor';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';
import { exigirPermissao } from '@/lib/permissoes/servidor';

/**
 * Painel Mobile › Dashboard › clique num gráfico: as contas por trás do valor.
 * Mostra nome e contato, então exige também ver "Contas do app" (mobile_membros).
 */
export async function GET(req: NextRequest) {
  return rotaMobile(req, 'mobile_painel', 'view', async ({ campoId, igreja }, user) => {
    const bloqueio = await exigirPermissao(user, 'mobile_painel.painel.dashboard');
    if (bloqueio) return bloqueio;
    if (!(await pode(user, 'mobile_membros', 'view'))) return negado('Sem permissão para ver as contas do app.');
    const q = new URL(req.url).searchParams;
    try {
      return jsonSemCache(await listarPessoas(campoId, igreja, q.get('mes'), q.get('dim') ?? '', q.get('valor') ?? ''));
    } catch (e) {
      if (e instanceof ErroDetalhe) throw new ErroMobile(e.message, 400);
      throw e;
    }
  });
}
