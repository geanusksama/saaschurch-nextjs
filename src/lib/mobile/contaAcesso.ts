/**
 * Contas do app — aprovar/recusar o acesso (appv3_perfis.acesso).
 * Função pura: monta o que a aprovação grava, ou diz por que não pode.
 * Quem grava (e confere campo e permissão) é aplicarAcao, em recursosServidor.ts.
 */
export const ACESSOS = ['PENDENTE', 'APROVADO', 'RECUSADO'] as const;
export type Acesso = (typeof ACESSOS)[number];

export const MOTIVO_APROVADO = 'Aprovado pela secretaria';
export const MAX_LOTE = 200;

export type DadosAcesso = { acesso: Acesso; acessoPor: string; acessoEm: Date; acessoMotivo: string };

export function montarAcesso(
  acao: unknown, motivo: unknown, usuarioId: string | null | undefined, agora: Date = new Date(),
): { dados: DadosAcesso } | { erro: string } {
  if (!usuarioId) return { erro: 'Usuário sem identificação para registrar a decisão.' };
  const texto = typeof motivo === 'string' ? motivo.trim() : '';
  if (acao === 'aprovar') {
    return { dados: { acesso: 'APROVADO', acessoPor: usuarioId, acessoEm: agora, acessoMotivo: texto || MOTIVO_APROVADO } };
  }
  if (acao === 'recusar') {
    if (!texto) return { erro: 'Informe o motivo da recusa.' };
    return { dados: { acesso: 'RECUSADO', acessoPor: usuarioId, acessoEm: agora, acessoMotivo: texto.slice(0, 500) } };
  }
  return { erro: 'Ação desconhecida.' };
}
