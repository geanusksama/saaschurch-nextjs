/**
 * Carteirinha / credencial: layout dos campos sobre a arte do modelo
 * (tbcarteirinha.layout_frente / layout_verso) e a página de impressão em
 * grade, conforme o perfil CARTEIRINHA de Config. de Impressão.
 *
 * Posições em milímetros a partir do canto superior esquerdo do cartão.
 * Roda no navegador e no servidor (validação): não importa nada de servidor.
 */
import { dimensoesFolha, posicoesGrade, type ConfigImpressao } from './config';

export type CampoLayout = {
  campo: string;
  x: number;
  y: number;
  /** Largura da caixa do texto (mm); para a foto, largura da foto. */
  largura: number;
  /** Só a foto usa: altura em mm. */
  altura?: number;
  fontePt: number;
  negrito: boolean;
  cor: string;
  alinhamento: 'left' | 'center' | 'right';
  maiusculas: boolean;
};

export type Face = 'frente' | 'verso';

/** Campos que podem ir no cartão. A chave é o que fica salvo no layout. */
export const CAMPOS_CARTEIRINHA: Array<{ campo: string; rotulo: string }> = [
  { campo: 'foto', rotulo: 'Foto' },
  { campo: 'nome', rotulo: 'Nome' },
  { campo: 'rol', rotulo: 'ROL' },
  { campo: 'titulo', rotulo: 'Título' },
  { campo: 'igreja', rotulo: 'Igreja' },
  { campo: 'regional', rotulo: 'Regional' },
  { campo: 'campo_nome', rotulo: 'Campo' },
  { campo: 'numero', rotulo: 'Nº da credencial' },
  { campo: 'emissao', rotulo: 'Emissão' },
  { campo: 'validade', rotulo: 'Validade' },
  { campo: 'cpf', rotulo: 'CPF' },
  { campo: 'rg', rotulo: 'RG' },
  { campo: 'nascimento', rotulo: 'Nascimento' },
  { campo: 'batismo', rotulo: 'Batismo' },
  { campo: 'membro_desde', rotulo: 'Membro desde' },
  { campo: 'estado_civil', rotulo: 'Estado civil' },
  { campo: 'naturalidade', rotulo: 'Naturalidade' },
  { campo: 'pai', rotulo: 'Pai' },
  { campo: 'mae', rotulo: 'Mãe' },
  { campo: 'conjuge', rotulo: 'Cônjuge' },
];

export const ROTULO_CAMPO = Object.fromEntries(CAMPOS_CARTEIRINHA.map((c) => [c.campo, c.rotulo])) as Record<string, string>;

/** Dados fictícios da aba Prévia do layout: mostram o cartão como sai, sem expor membro de verdade. */
export const EXEMPLO_CARTEIRINHA: Record<string, string> = {
  nome: 'JOÃO DA SILVA EXEMPLO', rol: '12345', titulo: 'PASTOR', igreja: '01-002-042 - JD EXEMPLO', regional: 'Regional 02',
  campo_nome: 'Campo de Exemplo', numero: '000123', emissao: '03/12/2026', validade: '03/12/2028', cpf: '123.456.789-00',
  rg: '12.345.678-9', nascimento: '15/04/1980', batismo: '20/06/1998', membro_desde: '10/01/1999', estado_civil: 'Casado(a)',
  naturalidade: 'Campinas - SP', pai: 'José da Silva Exemplo', mae: 'Maria da Silva Exemplo', conjuge: 'Ana Souza Exemplo',
};

export function novoCampo(campo: string, y = 10): CampoLayout {
  if (campo === 'foto') return { campo, x: 4, y: 12, largura: 20, altura: 26, fontePt: 8, negrito: false, cor: '#000000', alinhamento: 'left', maiusculas: false };
  return { campo, x: 28, y, largura: 54, fontePt: 8, negrito: campo === 'nome', cor: '#000000', alinhamento: 'left', maiusculas: campo === 'nome' };
}

/** Layout de partida quando o modelo ainda não tem nenhum. */
export const LAYOUT_PADRAO: Record<Face, CampoLayout[]> = {
  frente: [novoCampo('foto'), novoCampo('nome', 14), novoCampo('titulo', 20), novoCampo('rol', 25), novoCampo('igreja', 30), novoCampo('validade', 40)],
  verso: [novoCampo('cpf', 10), novoCampo('nascimento', 15), novoCampo('membro_desde', 20), novoCampo('mae', 25)],
};

const COR = /^#[0-9a-f]{6}$/i;
const n = (v: unknown, min: number, max: number, d: number) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x * 10) / 10)) : d;
};

/** Valida o JSON vindo da tela/banco. Campo desconhecido é descartado. */
export function normalizarLayout(v: unknown): CampoLayout[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 40).flatMap((c): CampoLayout[] => {
    if (!c || typeof c !== 'object') return [];
    const o = c as Record<string, unknown>;
    if (typeof o.campo !== 'string' || !(o.campo in ROTULO_CAMPO)) return [];
    const al = o.alinhamento === 'center' || o.alinhamento === 'right' ? o.alinhamento : 'left';
    return [{
      campo: o.campo,
      x: n(o.x, -20, 300, 0),
      y: n(o.y, -20, 300, 0),
      largura: n(o.largura, 2, 300, 40),
      ...(o.campo === 'foto' ? { altura: n(o.altura, 2, 300, 26) } : {}),
      fontePt: n(o.fontePt, 3, 40, 8),
      negrito: o.negrito === true,
      cor: typeof o.cor === 'string' && COR.test(o.cor) ? o.cor : '#000000',
      alinhamento: al,
      maiusculas: o.maiusculas === true,
    }];
  });
}

/** Dados de uma credencial já com o membro (formato da rota /credential-requests/report). */
export type DadosCarteirinha = {
  nome?: string | null;
  numero?: string | null;
  dataemissao?: string | null;
  datavalidade?: string | null;
  churchName?: string | null;
  regionalName?: string | null;
  fieldName?: string | null;
  member?: {
    fullName?: string; photoUrl?: string; rol?: string; ecclesiasticalTitle?: string; cpf?: string; rg?: string;
    birthDate?: string; baptismDate?: string; membershipDate?: string; maritalStatus?: string;
    naturalityCity?: string; naturalityState?: string; fatherName?: string; motherName?: string; spouseName?: string;
  } | null;
};

const dataBr = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('/') : s || '');

export function valorCampo(d: DadosCarteirinha, campo: string): string {
  const m = d.member || {};
  switch (campo) {
    case 'nome': return m.fullName || d.nome || '';
    case 'rol': return m.rol ? `ROL ${m.rol}` : '';
    case 'titulo': return m.ecclesiasticalTitle || '';
    case 'igreja': return d.churchName || '';
    case 'regional': return d.regionalName || '';
    case 'campo_nome': return d.fieldName || '';
    case 'numero': return d.numero || '';
    case 'emissao': return dataBr(d.dataemissao);
    case 'validade': return dataBr(d.datavalidade);
    case 'cpf': return m.cpf || '';
    case 'rg': return m.rg || '';
    case 'nascimento': return dataBr(m.birthDate);
    case 'batismo': return dataBr(m.baptismDate);
    case 'membro_desde': return dataBr(m.membershipDate);
    case 'estado_civil': return m.maritalStatus || '';
    case 'naturalidade': return [m.naturalityCity, m.naturalityState].filter(Boolean).join(' - ');
    case 'pai': return m.fatherName || '';
    case 'mae': return m.motherName || '';
    case 'conjuge': return m.spouseName || '';
    default: return '';
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
/** Só http(s) e data:image vão para dentro de url()/src. */
const urlSegura = (u?: string | null) => (u && /^(https?:\/\/|data:image\/)/i.test(u) ? u.replace(/["'()\\\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`) : '');

/** HTML de um cartão (frente ou verso). Usado na impressão e na prévia do layout. */
export function htmlCartao(arte: string | null | undefined, layout: CampoLayout[], dados: DadosCarteirinha | null, largura: number, altura: number, bordaCorte: boolean, exemplo?: Record<string, string>): string {
  const fundo = urlSegura(arte);
  const campos = layout.map((c) => {
    if (c.campo === 'foto') {
      const foto = dados ? urlSegura(dados.member?.photoUrl) : '';
      const estilo = `left:${c.x}mm;top:${c.y}mm;width:${c.largura}mm;height:${c.altura ?? 26}mm;`;
      return foto
        ? `<img class="cf" style="${estilo}object-fit:cover;" src="${foto}" alt="">`
        : `<div class="cf" style="${estilo}border:0.2mm dashed #94a3b8;font-size:6pt;color:#64748b;display:flex;align-items:center;justify-content:center;">FOTO</div>`;
    }
    const texto = dados ? valorCampo(dados, c.campo) : exemplo?.[c.campo] ?? `[${ROTULO_CAMPO[c.campo]}]`;
    return `<div class="ct" style="left:${c.x}mm;top:${c.y}mm;width:${c.largura}mm;font-size:${c.fontePt}pt;font-weight:${c.negrito ? 700 : 400};color:${c.cor};text-align:${c.alinhamento};${c.maiusculas ? 'text-transform:uppercase;' : ''}">${esc(texto)}</div>`;
  }).join('');
  return `<div class="cartao${bordaCorte ? ' corte' : ''}" style="width:${largura}mm;height:${altura}mm;${fundo ? `background-image:url('${fundo}');` : ''}">${campos}</div>`;
}

export const CSS_CARTAO = `
  .cartao { position: relative; overflow: hidden; background-size: 100% 100%; background-repeat: no-repeat; box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
  .cartao.corte { outline: 0.2mm dashed #94a3b8; }
  .cartao .ct { position: absolute; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: clip; }
  .cartao .cf { position: absolute; }
`;

export type ModeloCarteirinha = {
  frente?: string | null;
  verso?: string | null;
  largura?: number | string | null;
  altura?: number | string | null;
  layout_frente?: unknown;
  layout_verso?: unknown;
};

/**
 * Layout de uma face. Nunca configurado (null) usa o padrão; configurado vazio
 * ([]) é respeitado — verso só com a arte, sem nenhum dado.
 */
export function layoutDaFace(modelo: ModeloCarteirinha, face: Face): CampoLayout[] {
  const bruto = face === 'frente' ? modelo.layout_frente : modelo.layout_verso;
  return Array.isArray(bruto) ? normalizarLayout(bruto) : LAYOUT_PADRAO[face];
}

/**
 * Página de impressão completa: folhas com a grade do perfil. Frente e verso
 * conforme o perfil — na mesma folha (verso ao lado da frente, para dobrar),
 * em folhas separadas (verso espelhado, para impressão frente e verso) ou só
 * a frente.
 */
export function htmlImpressaoCarteirinhas(itens: Array<{ dados: DadosCarteirinha; modelo: ModeloCarteirinha }>, perfil: ConfigImpressao, titulo: string): string {
  const { largura: folhaL, altura: folhaA } = dimensoesFolha(perfil);
  const slots = posicoesGrade(perfil);
  const porFolha = Math.max(1, slots.length);
  const cols = Math.max(1, perfil.colunas), lins = Math.max(1, perfil.linhas);
  const larguraItem = (it: { modelo: ModeloCarteirinha }) => perfil.itemLarguraMm ?? (Number(it.modelo.largura) || 85.6);
  const cartao = (it: { dados: DadosCarteirinha; modelo: ModeloCarteirinha }, face: Face) => {
    const A = perfil.itemAlturaMm ?? (Number(it.modelo.altura) || 54);
    return htmlCartao(face === 'frente' ? it.modelo.frente : it.modelo.verso, layoutDaFace(it.modelo, face), it.dados, larguraItem(it), A, perfil.mostrarBordasCorte);
  };
  type Peca = { html: string; x: number; y: number };
  const folha = (pecas: Peca[]) =>
    `<section class="folha">${pecas.map((p) => `<div class="slot" style="left:${p.x}mm;top:${p.y}mm;">${p.html}</div>`).join('')}</section>`;
  const noSlot = (html: string, i: number): Peca => ({ html, x: slots[i].x, y: slots[i].y });

  const folhas: string[] = [];
  if (perfil.frenteVerso === 'MESMA_FOLHA') {
    // Frente e verso lado a lado na MESMA linha (colunas 1-2, 3-4...), para
    // dobrar. Com coluna ímpar a última da linha fica vazia; com uma coluna
    // só, o verso vai na linha de baixo.
    const lugares: Array<[number, number]> = [];
    if (cols >= 2) {
      for (let l = 0; l < lins; l++) for (let c = 0; c + 1 < cols; c += 2) lugares.push([l * cols + c, l * cols + c + 1]);
    } else {
      for (let l = 0; l + 1 < lins; l += 2) lugares.push([l, l + 1]);
    }
    if (lugares.length === 0) {
      // Grade de um cartão só: uma folha com a frente e outra com o verso.
      for (const it of itens) { folhas.push(folha([noSlot(cartao(it, 'frente'), 0)])); folhas.push(folha([noSlot(cartao(it, 'verso'), 0)])); }
    } else {
      for (let i = 0; i < itens.length; i += lugares.length) {
        const lote = itens.slice(i, i + lugares.length);
        folhas.push(folha(lote.flatMap((it, k) => [noSlot(cartao(it, 'frente'), lugares[k][0]), noSlot(cartao(it, 'verso'), lugares[k][1])])));
      }
    }
  } else {
    for (let i = 0; i < itens.length; i += porFolha) {
      const lote = itens.slice(i, i + porFolha);
      folhas.push(folha(lote.map((it, k) => noSlot(cartao(it, 'frente'), k))));
      if (perfil.frenteVerso === 'FOLHAS_SEPARADAS') {
        // Verso espelhado de verdade: a folha vira pela borda maior, então o
        // cartão que estava a x mm da esquerda fica a x mm da DIREITA. A
        // calibração (deslocamento X) continua valendo no mesmo sentido.
        folhas.push(folha(lote.map((it, k) => {
          const xSemCalib = slots[k].x - perfil.deslocamentoXMm;
          return { html: cartao(it, 'verso'), x: folhaL - xSemCalib - larguraItem(it) * ((perfil.escala || 100) / 100) + perfil.deslocamentoXMm, y: slots[k].y };
        })));
      }
    }
  }
  const vias = Math.max(1, Math.min(5, perfil.vias || 1));
  const todas = Array.from({ length: vias }, () => folhas.join('')).join('');
  const escala = (perfil.escala || 100) / 100;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(titulo)}</title><style>
  @page { size: ${folhaL}mm ${folhaA ?? 297}mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #e2e8f0; }
  .folha { position: relative; width: ${folhaL}mm; height: ${folhaA ?? 297}mm; overflow: hidden; background: #fff; margin: 0 auto 8mm; break-after: page; page-break-after: always; }
  .folha:last-child { break-after: auto; page-break-after: auto; }
  .slot { position: absolute; transform: scale(${escala}); transform-origin: top left; }
  ${CSS_CARTAO}
  .barra { position: sticky; top: 0; z-index: 5; display: flex; gap: 8px; justify-content: center; padding: 8px; background: #fff; border-bottom: 1px solid #cbd5e1; margin-bottom: 8mm; font-family: Arial, sans-serif; }
  .barra button { border: 0; border-radius: 8px; padding: 9px 18px; font-weight: bold; cursor: pointer; background: #0f172a; color: #fff; }
  .barra button + button { background: #f1f5f9; color: #334155; }
  @media print { html, body { background: #fff; } .barra { display: none; } .folha { margin: 0; } }
</style></head><body>
<div class="barra"><button onclick="window.print()">Imprimir</button><button onclick="window.close()">Fechar</button></div>
${todas}
<script>
  // Imprime sozinha quando as artes e fotos carregarem e fecha a janela ao
  // terminar (ou cancelar) a impressão — não fica página aberta para trás.
  window.onafterprint = function () { window.close(); };
  window.onload = function () {
    var imgs = Array.prototype.slice.call(document.images);
    // A arte é background-image (não entra em document.images): carrega cada uma à parte antes de imprimir.
    Array.prototype.slice.call(document.querySelectorAll('.cartao')).forEach(function (el) {
      var m = /url\\(["']?([^"')]+)["']?\\)/.exec(el.style.backgroundImage || '');
      if (m) { var im = new Image(); im.src = m[1]; imgs.push(im); }
    });
    Promise.all(imgs.map(function (i) { return i.complete ? 0 : new Promise(function (r) { i.onload = i.onerror = r; }); }))
      .then(function () { setTimeout(function () { window.print(); }, 300); });
  };
</script>
</body></html>`;
}
