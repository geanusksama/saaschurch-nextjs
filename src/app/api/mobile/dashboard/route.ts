import { NextRequest } from 'next/server';
import { montarDashboard } from '@/lib/mobile/dashboard';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';
import { exigirPermissao } from '@/lib/permissoes/servidor';

/** Painel Mobile › Dashboard de uso do app. Regras e fontes em src/lib/mobile/dashboard.ts. */
export async function GET(req: NextRequest) {
  return rotaMobile(req, 'mobile_painel', 'view', async ({ campoId, igreja }, user) => {
    const negado = await exigirPermissao(user, 'mobile_painel.painel.dashboard');
    if (negado) return negado;
    return jsonSemCache(await montarDashboard(campoId, igreja, new URL(req.url).searchParams.get('mes')));
  });
}
