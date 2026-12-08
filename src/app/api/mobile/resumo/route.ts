import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { RECURSOS, TIPOS_SEM_APROVACAO } from '@/lib/mobile/definicoes';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';

/**
 * Painel Mobile — o que está esperando alguém do campo: solicitações em
 * análise, Pix para conferir, pedidos e reembolsos. Contagens só; as listas
 * ficam nas telas de cada assunto. Secretário/tesoureiro de uma igreja vê só
 * a própria igreja (mesma regra das listas).
 */
export async function GET(req: NextRequest) {
  return rotaMobile(req, 'mobile_painel', 'view', async ({ campoId, igreja }) => {
    const daIgreja = igreja ? { churchId: igreja } : {};
    const agora = new Date();
    const [solicitacoes, contribuicoes, pedidos, reembolsos, contas, eventos] = await Promise.all([
      prisma.appV3Solicitacao.count({ where: { campoId, ...daIgreja, tipo: { notIn: TIPOS_SEM_APROVACAO }, status: { in: RECURSOS.solicitacoes.pendentes!.valores } } }),
      prisma.appV3Contribuicao.count({ where: { campoId, ...daIgreja, status: { in: RECURSOS.contribuicoes.pendentes!.valores } } }),
      prisma.appV3Pedido.count({ where: { campoId, ...daIgreja, status: { in: RECURSOS.pedidos.pendentes!.valores } } }),
      prisma.appV3Reembolso.count({ where: { status: 'SOLICITADO', perfil: { campoId, ...daIgreja } } }),
      prisma.appV3Perfil.count({ where: { campoId, ...daIgreja, excluidoEm: null } }),
      prisma.appV3Evento.count({ where: { campoId, escopo: 'CAMPO', publicado: true, inicio: { gte: agora } } }),
    ]);
    return jsonSemCache({ solicitacoes, contribuicoes, pedidos, reembolsos, contas, eventos });
  });
}
