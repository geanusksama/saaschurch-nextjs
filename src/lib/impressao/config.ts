/**
 * Perfis de impressão (tabela config_impressao): papel, margens, calibração e
 * grade de cópias por folha. Este arquivo é usado no servidor (validação) e no
 * navegador (montar a página de impressão), por isso não importa nada de
 * servidor.
 *
 * Medidas sempre em milímetros. O deslocamento X/Y é a calibração da
 * impressora: quando a carteirinha sai 2 mm para a direita, coloca-se -2 no X.
 */

export const TIPOS_IMPRESSAO = ['RECIBO', 'CARTEIRINHA', 'ETIQUETA', 'RELATORIO'] as const;
export type TipoImpressao = (typeof TIPOS_IMPRESSAO)[number];

export const ROTULO_TIPO: Record<TipoImpressao, string> = {
  RECIBO: 'Recibo', CARTEIRINHA: 'Carteirinha / Credencial', ETIQUETA: 'Etiquetas', RELATORIO: 'Relatórios',
};

export type ConfigImpressao = {
  id?: string;
  tipo: TipoImpressao;
  nome: string;
  papel: string;
  papelLarguraMm: number;
  /** null = bobina contínua (impressora térmica): a altura acompanha o conteúdo. */
  papelAlturaMm: number | null;
  orientacao: 'portrait' | 'landscape';
  margemSuperiorMm: number;
  margemInferiorMm: number;
  margemEsquerdaMm: number;
  margemDireitaMm: number;
  deslocamentoXMm: number;
  deslocamentoYMm: number;
  escala: number;
  fonteTamanhoPt: number;
  itemLarguraMm: number | null;
  itemAlturaMm: number | null;
  colunas: number;
  linhas: number;
  espacoHorizontalMm: number;
  espacoVerticalMm: number;
  frenteVerso: 'MESMA_FOLHA' | 'FOLHAS_SEPARADAS' | 'SO_FRENTE';
  vias: number;
  mostrarBordasCorte: boolean;
  padrao: boolean;
  ativo: boolean;
};

/** Papéis prontos. "Personalizado" deixa largura e altura livres. */
export const PAPEIS: Array<{ id: string; nome: string; largura: number; altura: number | null }> = [
  { id: 'A4', nome: 'A4 (210 × 297 mm)', largura: 210, altura: 297 },
  { id: 'CARTA', nome: 'Carta (216 × 279 mm)', largura: 215.9, altura: 279.4 },
  { id: 'OFICIO', nome: 'Ofício (216 × 330 mm)', largura: 215.9, altura: 330.2 },
  { id: 'A5', nome: 'A5 (148 × 210 mm)', largura: 148, altura: 210 },
  { id: 'BOBINA80', nome: 'Bobina térmica 80 mm', largura: 80, altura: null },
  { id: 'BOBINA58', nome: 'Bobina térmica 58 mm', largura: 58, altura: null },
  { id: 'CR80', nome: 'Cartão PVC CR80 (85,6 × 54 mm)', largura: 85.6, altura: 54 },
  { id: 'PERSONALIZADO', nome: 'Personalizado', largura: 210, altura: 297 },
];

export const PADRAO_POR_TIPO: Record<TipoImpressao, Omit<ConfigImpressao, 'tipo' | 'nome'>> = {
  RECIBO: base({ papel: 'A4', margemSuperiorMm: 8, margemInferiorMm: 8, margemEsquerdaMm: 8, margemDireitaMm: 8, fonteTamanhoPt: 10 }),
  CARTEIRINHA: base({ papel: 'A4', margemSuperiorMm: 10, margemEsquerdaMm: 10, itemLarguraMm: 85.6, itemAlturaMm: 54, colunas: 2, linhas: 5, espacoHorizontalMm: 4, espacoVerticalMm: 2, mostrarBordasCorte: true }),
  ETIQUETA: base({ papel: 'CARTA', margemSuperiorMm: 12, margemEsquerdaMm: 4, itemLarguraMm: 101.45, itemAlturaMm: 25.4, colunas: 2, linhas: 10, espacoHorizontalMm: 5, espacoVerticalMm: 0, fonteTamanhoPt: 9, frenteVerso: 'SO_FRENTE' }),
  RELATORIO: base({ papel: 'A4', fonteTamanhoPt: 9, frenteVerso: 'SO_FRENTE' }),
};

function base(p: Partial<ConfigImpressao>): Omit<ConfigImpressao, 'tipo' | 'nome'> {
  const papel = PAPEIS.find((x) => x.id === (p.papel ?? 'A4')) ?? PAPEIS[0];
  return {
    papel: papel.id, papelLarguraMm: papel.largura, papelAlturaMm: papel.altura, orientacao: 'portrait',
    margemSuperiorMm: 10, margemInferiorMm: 10, margemEsquerdaMm: 10, margemDireitaMm: 10,
    deslocamentoXMm: 0, deslocamentoYMm: 0, escala: 100, fonteTamanhoPt: 10,
    itemLarguraMm: null, itemAlturaMm: null, colunas: 1, linhas: 1, espacoHorizontalMm: 0, espacoVerticalMm: 0,
    frenteVerso: 'MESMA_FOLHA', vias: 1, mostrarBordasCorte: false, padrao: false, ativo: true,
    ...p,
  };
}

const num = (v: unknown, min: number, max: number, padrao: number) => {
  // Campo não enviado fica com o padrão (Number('') daria 0 e viraria o mínimo).
  if (v === null || v === undefined || String(v).trim() === '') return padrao;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : padrao;
};
const numOuNulo = (v: unknown, min: number, max: number) => (v === null || v === undefined || v === '' ? null : num(v, min, max, min));

/** Valida e completa um perfil vindo do formulário. */
export function normalizarConfig(b: Record<string, unknown>): { config: ConfigImpressao } | { erro: string } {
  const tipo = String(b.tipo || '') as TipoImpressao;
  if (!TIPOS_IMPRESSAO.includes(tipo)) return { erro: 'Tipo de documento inválido.' };
  const nome = String(b.nome || '').trim().slice(0, 120);
  if (!nome) return { erro: 'Dê um nome ao perfil (ex.: "Impressora da secretaria").' };
  const d = { ...PADRAO_POR_TIPO[tipo] };
  const papel = PAPEIS.some((p) => p.id === b.papel) ? String(b.papel) : d.papel;
  // Medida não enviada vem do papel escolhido (A4, bobina...); enviada, vale a enviada.
  const doPapel = PAPEIS.find((p) => p.id === papel) ?? PAPEIS[0];
  const config: ConfigImpressao = {
    tipo, nome, papel,
    papelLarguraMm: num(b.papelLarguraMm, 20, 1000, doPapel.largura),
    papelAlturaMm: 'papelAlturaMm' in b ? numOuNulo(b.papelAlturaMm, 20, 3000) : doPapel.altura,
    orientacao: b.orientacao === 'landscape' ? 'landscape' : 'portrait',
    margemSuperiorMm: num(b.margemSuperiorMm, 0, 100, d.margemSuperiorMm),
    margemInferiorMm: num(b.margemInferiorMm, 0, 100, d.margemInferiorMm),
    margemEsquerdaMm: num(b.margemEsquerdaMm, 0, 100, d.margemEsquerdaMm),
    margemDireitaMm: num(b.margemDireitaMm, 0, 100, d.margemDireitaMm),
    deslocamentoXMm: num(b.deslocamentoXMm, -50, 50, 0),
    deslocamentoYMm: num(b.deslocamentoYMm, -50, 50, 0),
    escala: Math.round(num(b.escala, 25, 400, 100)),
    fonteTamanhoPt: num(b.fonteTamanhoPt, 4, 48, d.fonteTamanhoPt),
    itemLarguraMm: numOuNulo(b.itemLarguraMm, 5, 1000),
    itemAlturaMm: numOuNulo(b.itemAlturaMm, 5, 1000),
    colunas: Math.round(num(b.colunas, 1, 20, d.colunas)),
    linhas: Math.round(num(b.linhas, 1, 50, d.linhas)),
    espacoHorizontalMm: num(b.espacoHorizontalMm, 0, 100, d.espacoHorizontalMm),
    espacoVerticalMm: num(b.espacoVerticalMm, 0, 100, d.espacoVerticalMm),
    frenteVerso: b.frenteVerso === 'FOLHAS_SEPARADAS' || b.frenteVerso === 'SO_FRENTE' ? b.frenteVerso : 'MESMA_FOLHA',
    vias: Math.round(num(b.vias, 1, 5, 1)),
    mostrarBordasCorte: Boolean(b.mostrarBordasCorte),
    padrao: Boolean(b.padrao),
    ativo: b.ativo === undefined ? true : Boolean(b.ativo),
  };
  // A grade tem que caber na folha (com bobina, só a largura conta).
  const { largura, altura } = dimensoesFolha(config);
  if (config.itemLarguraMm) {
    const usadaL = config.margemEsquerdaMm + config.colunas * config.itemLarguraMm + (config.colunas - 1) * config.espacoHorizontalMm;
    if (usadaL > largura + 0.5) return { erro: `As ${config.colunas} coluna(s) ocupam ${usadaL.toFixed(1)} mm e a folha tem ${largura.toFixed(1)} mm de largura.` };
  }
  if (config.itemAlturaMm && altura) {
    const usadaA = config.margemSuperiorMm + config.linhas * config.itemAlturaMm + (config.linhas - 1) * config.espacoVerticalMm;
    if (usadaA > altura + 0.5) return { erro: `As ${config.linhas} linha(s) ocupam ${usadaA.toFixed(1)} mm e a folha tem ${altura.toFixed(1)} mm de altura.` };
  }
  return { config };
}

/** Largura/altura efetivas da folha, já considerando a orientação. */
export function dimensoesFolha(c: Pick<ConfigImpressao, 'papelLarguraMm' | 'papelAlturaMm' | 'orientacao'>) {
  if (c.papelAlturaMm == null) return { largura: c.papelLarguraMm, altura: null as number | null };
  return c.orientacao === 'landscape'
    ? { largura: Math.max(c.papelLarguraMm, c.papelAlturaMm), altura: Math.min(c.papelLarguraMm, c.papelAlturaMm) }
    : { largura: Math.min(c.papelLarguraMm, c.papelAlturaMm), altura: Math.max(c.papelLarguraMm, c.papelAlturaMm) };
}

/** Regra @page para a janela de impressão. Bobina: altura "auto" deixa a térmica cortar no fim. */
export function cssPagina(c: ConfigImpressao): string {
  const { largura, altura } = dimensoesFolha(c);
  const tamanho = altura ? `${largura}mm ${altura}mm` : `${largura}mm auto`;
  return `@page { size: ${tamanho}; margin: 0; }
html, body { margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: ${c.fonteTamanhoPt}pt; }`;
}

/** Posição (mm) de cada item da grade numa folha, com calibração aplicada. */
export function posicoesGrade(c: ConfigImpressao): Array<{ x: number; y: number }> {
  const larg = c.itemLarguraMm ?? 0, alt = c.itemAlturaMm ?? 0;
  const out: Array<{ x: number; y: number }> = [];
  for (let l = 0; l < c.linhas; l++) {
    for (let col = 0; col < c.colunas; col++) {
      out.push({
        x: c.margemEsquerdaMm + c.deslocamentoXMm + col * (larg + c.espacoHorizontalMm),
        y: c.margemSuperiorMm + c.deslocamentoYMm + l * (alt + c.espacoVerticalMm),
      });
    }
  }
  return out;
}

/** Perfil a usar: o padrão ativo do tipo, ou o primeiro ativo, ou o padrão de fábrica. */
export function escolherPerfil(perfis: ConfigImpressao[], tipo: TipoImpressao, id?: string | null): ConfigImpressao {
  const doTipo = perfis.filter((p) => p.tipo === tipo && p.ativo);
  return doTipo.find((p) => p.id === id) ?? doTipo.find((p) => p.padrao) ?? doTipo[0] ?? { tipo, nome: 'Padrão do sistema', ...PADRAO_POR_TIPO[tipo] };
}
