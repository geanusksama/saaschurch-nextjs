import { NextRequest } from 'next/server';
import { importarVideos, videosDoCanal } from '@/lib/mobile/conteudoExterno';
import { ErroMobile } from '@/lib/mobile/recursosServidor';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';
import { exigirPermissao } from '@/lib/permissoes/servidor';

/**
 * Painel Mobile › Cultos — importar do YouTube (feed público do canal).
 *
 * POST { acao: 'previa', canal }                       → { videos[] } (com jaCadastrado)
 * POST { acao: 'importar', canal, ids[], tipo }         → { criados }
 *   tipo: VIDEO (aba Vídeos) | SHORT (aba Shorts). Repetidos são ignorados.
 */
export const dynamic = 'force-dynamic';
const PERM_IMPORTAR = 'tela_mobile_recursos.mobile_recurso.importar_youtube';

export async function POST(req: NextRequest) {
  return rotaMobile(req, 'mobile_midias', 'create', async (ctx, user) => {
    const negado = await exigirPermissao(user, PERM_IMPORTAR);
    if (negado) return negado;
    const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const canal = String(corpo.canal ?? '');
    const videos = await videosDoCanal(canal, ctx.campoId);
    if (corpo.acao !== 'importar') return jsonSemCache({ videos });
    const ids = new Set(Array.isArray(corpo.ids) ? corpo.ids.map(String) : []);
    const tipo = corpo.tipo === 'SHORT' ? 'SHORT' : 'VIDEO';
    const escolhidos = videos.filter((v) => ids.has(v.videoId));
    if (escolhidos.length === 0) throw new ErroMobile('Marque ao menos um vídeo.');
    return jsonSemCache({ criados: await importarVideos(ctx.campoId, escolhidos, tipo) });
  });
}
