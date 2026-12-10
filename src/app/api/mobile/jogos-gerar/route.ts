import { NextRequest } from 'next/server';
import { gerarQuestoes } from '@/lib/mobile/conteudoExterno';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';
import { exigirPermissao } from '@/lib/permissoes/servidor';

/**
 * Painel Mobile › EBD e jogos — "Buscar questões novas".
 * POST { jogo: QUIZ|VF|FORCA, quantidade, tema? } → { novas[], repetidas }
 * Só gera a prévia: o painel mostra e grava as escolhidas pelo cadastro normal.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 90;
const PERM_GERAR = 'tela_mobile_recursos.mobile_recurso.gerar_questoes';

export async function POST(req: NextRequest) {
  return rotaMobile(req, 'mobile_ebd', 'create', async (ctx, user) => {
    const negado = await exigirPermissao(user, PERM_GERAR);
    if (negado) return negado;
    const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return jsonSemCache(await gerarQuestoes(ctx.campoId, String(corpo.jogo ?? ''), Number(corpo.quantidade ?? 10), String(corpo.tema ?? '')));
  });
}
