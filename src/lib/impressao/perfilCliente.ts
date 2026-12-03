import { apiBase } from '../apiBase';
import { dimensoesFolha, type ConfigImpressao, type TipoImpressao } from './config';

/**
 * Perfil de impressão que o campo cadastrou para o tipo (o marcado como padrão,
 * senão o primeiro ativo). Devolve null quando não há perfil — quem imprime
 * mantém o layout de sempre. Erro de rede também vira null: imprimir no
 * formato antigo é melhor que não imprimir.
 */
export async function carregarPerfilImpressao(tipo: TipoImpressao, limiteMs = 2500): Promise<ConfigImpressao | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), limiteMs);
  try {
    const token = localStorage.getItem('mrm_token');
    const res = await fetch(`${apiBase}/finance/config-impressao?tipo=${tipo}`, {
      cache: 'no-store',
      signal: ctrl.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return null;
    const json = await res.json();
    const ativos = ((json?.perfis || []) as ConfigImpressao[]).filter((p) => p.tipo === tipo && p.ativo);
    return ativos.find((p) => p.padrao) ?? ativos[0] ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * CSS de impressão de documento corrido (recibo) a partir do perfil: tamanho
 * do papel, margens, calibração (deslocamento) e escala. Vem DEPOIS do CSS do
 * documento, então a regra @page daqui prevalece.
 */
export function cssDocumentoPerfil(c: ConfigImpressao, seletorVia = '.via'): string {
  const { largura, altura } = dimensoesFolha(c);
  const tamanho = altura ? `${largura}mm ${altura}mm` : `${largura}mm auto`;
  const util = Math.max(10, largura - c.margemEsquerdaMm - c.margemDireitaMm);
  const fator = (c.escala || 100) / 100;
  return `
    body { font-size: ${c.fonteTamanhoPt}pt; }
    @media print {
      @page { size: ${tamanho}; margin: ${c.margemSuperiorMm}mm ${c.margemDireitaMm}mm ${c.margemInferiorMm}mm ${c.margemEsquerdaMm}mm; }
      html, body { padding: 0 !important; margin: 0 !important; max-width: none !important; }
      ${seletorVia} { width: ${(util / fator).toFixed(2)}mm; transform: translate(${c.deslocamentoXMm}mm, ${c.deslocamentoYMm}mm) scale(${fator}); transform-origin: top left; }
      ${seletorVia} + ${seletorVia} { ${altura ? 'break-before: page; page-break-before: always;' : 'margin-top: 6mm; border-top: 1px dashed #000; padding-top: 6mm;'} }
    }`;
}
