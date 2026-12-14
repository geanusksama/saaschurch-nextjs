import { formatarDataPura as dataFicha, formatarDataRegistro as dataRegistro } from '../dataSemFuso';
import { fotoDisponivel } from '../fotoMembro';

/**
 * Ficha de membro em A4 retrato, com foto: uma por página. O mesmo HTML serve
 * para a prévia do modal e para a impressão, então o que se vê é o que sai.
 */

type Texto = string | null | undefined;

export type MembroFicha = {
  id: string;
  fullName: string;
  preferredName?: Texto;
  fantasyName?: Texto;
  photoUrl?: Texto;
  memberType?: Texto;
  rol?: number | null;
  cpf?: Texto;
  cnpj?: Texto;
  rg?: Texto;
  birthDate?: Texto;
  gender?: Texto;
  maritalStatus?: Texto;
  naturalityCity?: Texto;
  naturalityState?: Texto;
  nationality?: Texto;
  mobile?: Texto;
  phone?: Texto;
  email?: Texto;
  addressStreet?: Texto;
  addressNumber?: Texto;
  addressComplement?: Texto;
  addressNeighborhood?: Texto;
  addressCity?: Texto;
  addressState?: Texto;
  addressZipcode?: Texto;
  ecclesiasticalTitle?: Texto;
  ecclesiasticalTitleRef?: { name: string } | null;
  membershipStatus?: Texto;
  membershipDate?: Texto;
  baptismStatus?: Texto;
  baptismDate?: Texto;
  churchFunctions?: Array<{ function?: { name: string | null } | null }> | null;
  churchName?: Texto;
  regionalName?: Texto;
  spouseName?: Texto;
  fatherName?: Texto;
  motherName?: Texto;
  voterRegistration?: Texto;
  voterZone?: Texto;
  voterSection?: Texto;
  occupation?: Texto;
  company?: Texto;
  emergencyContactName?: Texto;
  emergencyContactPhone?: Texto;
  notes?: Texto;
};

export type CampoFicha = {
  id: string;
  rotulo: string;
  /** Largura mínima em %, antes de a linha esticar para preencher. */
  largura: number;
  valor: (m: MembroFicha) => Texto;
};

export type GrupoFicha = { id: string; rotulo: string; campos: CampoFicha[]; desmarcado?: boolean };

const ehPJ = (m: MembroFicha) => (m.memberType || '').trim().toUpperCase() === 'PJ';
const ehPF = (m: MembroFicha) => (m.memberType || '').trim().toUpperCase() === 'PF';

function documento(m: MembroFicha): string {
  const bruto = (ehPJ(m) ? m.cnpj : m.cpf) || '';
  const d = bruto.replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return bruto;
}

function telefone(valor: Texto): string {
  const d = (valor || '').replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return valor || '';
}

const juntar = (partes: Texto[], separador: string) => partes.filter(Boolean).join(separador);

/** O cadastro grava a situação do batismo em código. */
const BATISMO: Record<string, string> = { baptized: 'Batizado(a)', not_baptized: 'Não batizado(a)' };

export const GRUPOS_FICHA: GrupoFicha[] = [
  {
    id: 'pessoais', rotulo: 'Dados pessoais', campos: [
      { id: 'nomePreferido', rotulo: 'Nome preferido', largura: 30, valor: (m) => (ehPJ(m) ? m.fantasyName : m.preferredName) },
      { id: 'documento', rotulo: 'CPF / CNPJ', largura: 22, valor: documento },
      { id: 'rg', rotulo: 'RG', largura: 20, valor: (m) => m.rg },
      { id: 'nascimento', rotulo: 'Nascimento', largura: 18, valor: (m) => dataFicha(m.birthDate) },
      { id: 'sexo', rotulo: 'Sexo', largura: 18, valor: (m) => m.gender },
      { id: 'estadoCivil', rotulo: 'Estado civil', largura: 18, valor: (m) => m.maritalStatus },
      { id: 'naturalidade', rotulo: 'Naturalidade', largura: 28, valor: (m) => juntar([m.naturalityCity, m.naturalityState], ' / ') },
      { id: 'nacionalidade', rotulo: 'Nacionalidade', largura: 22, valor: (m) => m.nationality },
    ],
  },
  {
    id: 'contato', rotulo: 'Contato', campos: [
      { id: 'celular', rotulo: 'Celular', largura: 22, valor: (m) => telefone(m.mobile) },
      { id: 'telefone', rotulo: 'Telefone', largura: 22, valor: (m) => telefone(m.phone) },
      { id: 'email', rotulo: 'E-mail', largura: 44, valor: (m) => m.email },
    ],
  },
  {
    id: 'endereco', rotulo: 'Endereço', campos: [
      { id: 'logradouro', rotulo: 'Rua e número', largura: 60, valor: (m) => juntar([m.addressStreet, m.addressNumber], ', ') },
      { id: 'complemento', rotulo: 'Complemento', largura: 28, valor: (m) => m.addressComplement },
      { id: 'bairro', rotulo: 'Bairro', largura: 30, valor: (m) => m.addressNeighborhood },
      { id: 'cidade', rotulo: 'Cidade / UF', largura: 30, valor: (m) => juntar([m.addressCity, m.addressState], ' / ') },
      { id: 'cep', rotulo: 'CEP', largura: 18, valor: (m) => m.addressZipcode },
    ],
  },
  {
    id: 'igreja', rotulo: 'Dados eclesiásticos', campos: [
      { id: 'titulo', rotulo: 'Título eclesiástico', largura: 30, valor: (m) => (ehPJ(m) || ehPF(m) ? '' : m.ecclesiasticalTitle || m.ecclesiasticalTitleRef?.name) },
      { id: 'situacao', rotulo: 'Situação', largura: 28, valor: (m) => m.membershipStatus },
      { id: 'membroDesde', rotulo: 'Membro desde', largura: 22, valor: (m) => dataFicha(m.membershipDate) },
      { id: 'igreja', rotulo: 'Igreja', largura: 44, valor: (m) => m.churchName },
      { id: 'regional', rotulo: 'Regional', largura: 40, valor: (m) => m.regionalName },
      { id: 'batismoSituacao', rotulo: 'Situação do batismo', largura: 28, valor: (m) => BATISMO[m.baptismStatus || ''] ?? m.baptismStatus },
      { id: 'batismoData', rotulo: 'Data do batismo', largura: 22, valor: (m) => dataFicha(m.baptismDate) },
      { id: 'funcoes', rotulo: 'Funções', largura: 40, valor: (m) => juntar((m.churchFunctions ?? []).map((f) => f.function?.name), ', ') },
    ],
  },
  {
    id: 'familia', rotulo: 'Família', campos: [
      { id: 'conjuge', rotulo: 'Cônjuge', largura: 90, valor: (m) => m.spouseName },
      { id: 'pai', rotulo: 'Pai', largura: 44, valor: (m) => m.fatherName },
      { id: 'mae', rotulo: 'Mãe', largura: 44, valor: (m) => m.motherName },
    ],
  },
  {
    id: 'eleitoral', rotulo: 'Título de eleitor', campos: [
      { id: 'eleitorNumero', rotulo: 'Número', largura: 40, valor: (m) => m.voterRegistration },
      { id: 'eleitorZona', rotulo: 'Zona', largura: 22, valor: (m) => m.voterZone },
      { id: 'eleitorSecao', rotulo: 'Seção', largura: 22, valor: (m) => m.voterSection },
    ],
  },
  {
    id: 'profissional', rotulo: 'Dados profissionais', campos: [
      { id: 'profissao', rotulo: 'Profissão', largura: 44, valor: (m) => m.occupation },
      { id: 'empresa', rotulo: 'Empresa', largura: 44, valor: (m) => m.company },
    ],
  },
  {
    id: 'emergencia', rotulo: 'Contato de emergência', campos: [
      { id: 'emergenciaNome', rotulo: 'Nome', largura: 60, valor: (m) => m.emergencyContactName },
      { id: 'emergenciaTelefone', rotulo: 'Telefone', largura: 28, valor: (m) => telefone(m.emergencyContactPhone) },
    ],
  },
  {
    // Anotação interna da secretaria: só sai se a pessoa marcar.
    id: 'observacoes', rotulo: 'Observações', desmarcado: true, campos: [
      { id: 'observacoes', rotulo: 'Observações', largura: 100, valor: (m) => m.notes },
    ],
  },
];

export const CAMPOS_PADRAO_FICHA = GRUPOS_FICHA.filter((g) => !g.desmarcado).flatMap((g) => g.campos.map((c) => c.id));

// ─── Histórico do membro (opcional na ficha) ────────────────────────────────

type Igreja = { name: string } | null;

/** Histórico de um membro, como vem de POST /api/members/historico. */
export type HistoricoFicha = {
  eventos: Array<{
    action?: Texto; serviceName?: Texto; notes?: Texto; createdAt?: Texto; memberCity?: Texto;
    church?: Igreja; destinationChurch?: Igreja; card?: { church?: Igreja } | null;
  }>;
  titulos: Array<{ previousTitle?: Texto; newTitle: string; serviceName?: Texto; createdAt?: Texto }>;
  funcoes: Array<{
    department?: Texto; startDate?: Texto; endDate?: Texto; isActive?: boolean; isCampoWide?: boolean; notes?: Texto;
    church?: Igreja; function?: { name: string | null } | null;
  }>;
  outrasIgrejas: Array<{
    churchName: string; ecclesiasticalTitle?: Texto; conversionDate?: Texto; baptismDate?: Texto;
    consecrationDate?: Texto; consecrationTitle?: Texto; pastorName?: Texto; functions?: Texto; notes?: Texto;
  }>;
  familia: Array<{
    relationshipType: string; relatedName?: Texto; relatedBirthDate?: Texto;
    relatedMember?: { fullName: string; rol?: number | null; birthDate?: Texto } | null;
  }>;
};

type EventoFicha = HistoricoFicha['eventos'][number];
type Tabela = { colunas: Array<[rotulo: string, largura: number]>; linhas: string[][] };
export type SecaoHistorico = { id: string; rotulo: string; tabela: (h: HistoricoFicha) => Tabela };

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Em qual quadro o registro entra. Todo registro cai em exatamente um. */
export function classificarEvento(e: EventoFicha): 'vida' | 'transferencia' | 'outras' {
  const texto = semAcento(`${e.action ?? ''} ${e.serviceName ?? ''}`);
  if (/batism|convers|consagra/.test(texto)) return 'vida';
  if (e.destinationChurch || /transfer|troca de congrega|mudanca/.test(texto)) return 'transferencia';
  return 'outras';
}

const igrejaDoEvento = (e: EventoFicha) => e.card?.church?.name || e.church?.name || '';

/** Observação sem o carimbo da migração ("Campo: x | Igreja: 99"). */
function detalheDoEvento(e: EventoFicha): string {
  const igreja = semAcento(igrejaDoEvento(e));
  const partes = (e.notes || '').split('|').map((p) => p.trim()).filter((p) => {
    if (!p || /^campo:/i.test(p)) return false;
    const legado = /^igreja:\s*(.*)$/i.exec(p);
    return !legado || (!/^\d*$/.test(legado[1]) && semAcento(legado[1]) !== igreja);
  });
  const servico = e.action && e.serviceName && semAcento(e.action) !== semAcento(e.serviceName) ? e.serviceName : '';
  return juntar([servico, ...partes], ' · ');
}

// As datas vêm em ISO, então comparar o texto já ordena; sem data vai por último.
const porData = <T,>(linhas: T[], data: (l: T) => Texto) => [...linhas].sort((a, b) => (data(a) || '9999').localeCompare(data(b) || '9999'));

const tabelaDeEventos = (tipo: ReturnType<typeof classificarEvento>) => (h: HistoricoFicha): Tabela => ({
  colunas: [['Data', 13], ['Ocorrência', 30], [tipo === 'transferencia' ? 'Igreja de origem' : 'Igreja', 25], [tipo === 'transferencia' ? 'Destino / detalhes' : 'Detalhes', 32]],
  linhas: porData(h.eventos.filter((e) => classificarEvento(e) === tipo), (e) => e.createdAt).map((e) => [
    dataRegistro(e.createdAt),
    e.action || e.serviceName || '',
    igrejaDoEvento(e),
    juntar([e.destinationChurch?.name ? `Para: ${e.destinationChurch.name}` : '', detalheDoEvento(e)], ' · '),
  ]),
});

const PARENTESCO: Record<string, string> = { FILHO: 'Filho(a)', CONJUGE: 'Cônjuge', PAI_MAE: 'Pai/Mãe', IRMAO: 'Irmão/Irmã' };

export const SECOES_HISTORICO: SecaoHistorico[] = [
  { id: 'vida', rotulo: 'Conversão, batismo e consagrações', tabela: tabelaDeEventos('vida') },
  {
    id: 'titulos', rotulo: 'Títulos eclesiásticos', tabela: (h) => ({
      colunas: [['Data', 13], ['Título anterior', 27], ['Novo título', 27], ['Serviço', 33]],
      linhas: porData(h.titulos, (t) => t.createdAt).map((t) => [dataRegistro(t.createdAt), t.previousTitle || '', t.newTitle, t.serviceName || '']),
    }),
  },
  {
    id: 'funcoes', rotulo: 'Funções exercidas', tabela: (h) => ({
      colunas: [['Início', 13], ['Fim', 13], ['Função', 30], ['Igreja', 24], ['Detalhes', 20]],
      linhas: porData(h.funcoes, (f) => f.startDate).map((f) => [
        dataFicha(f.startDate), f.endDate ? dataFicha(f.endDate) : f.isActive ? 'Atual' : '',
        `${f.function?.name || ''}${f.isCampoWide ? ' (campo)' : ''}`, f.church?.name || '', juntar([f.department, f.notes], ' · '),
      ]),
    }),
  },
  { id: 'transferencias', rotulo: 'Transferências e congregações', tabela: tabelaDeEventos('transferencia') },
  {
    id: 'outrasIgrejas', rotulo: 'Histórico em outras igrejas', tabela: (h) => ({
      colunas: [['Igreja', 22], ['Título', 14], ['Conversão', 12], ['Batismo', 12], ['Consagração', 16], ['Funções, pastor e observações', 24]],
      linhas: h.outrasIgrejas.map((i) => [
        i.churchName, i.ecclesiasticalTitle || '', dataFicha(i.conversionDate), dataFicha(i.baptismDate),
        juntar([dataFicha(i.consecrationDate), i.consecrationTitle], ' · '),
        juntar([i.functions, i.pastorName ? `Pastor: ${i.pastorName}` : '', i.notes], ' · '),
      ]),
    }),
  },
  { id: 'outras', rotulo: 'Admissões, desligamentos e outras ocorrências', tabela: tabelaDeEventos('outras') },
  {
    id: 'familia', rotulo: 'Núcleo familiar', tabela: (h) => ({
      colunas: [['Parentesco', 20], ['Nome', 48], ['ROL', 14], ['Nascimento', 18]],
      linhas: h.familia.map((f) => [
        PARENTESCO[f.relationshipType] || f.relationshipType, f.relatedMember?.fullName || f.relatedName || '',
        f.relatedMember?.rol != null ? String(f.relatedMember.rol) : '', dataFicha(f.relatedMember?.birthDate || f.relatedBirthDate),
      ]),
    }),
  },
];

export type OpcoesFicha = {
  campos: ReadonlySet<string>;
  foto: boolean;
  ocultarVazios: boolean;
  /** Posição da igreja e do título na caixa ao lado da foto. */
  titulo?: 'topo' | 'meio';
  impressoPor?: string;
  /** Histórico por id do membro; quem não está no mapa sai sem histórico. */
  historico?: { porMembro: Readonly<Record<string, HistoricoFicha>>; secoes: ReadonlySet<string> };
};

// ─── Tamanho da foto ────────────────────────────────────────────────────────

/** Largura da foto em mm; a altura acompanha, então a foto nunca distorce. */
export const FOTO_PADRAO_MM = 32;
export const FOTO_MIN_MM = 22;
/** Acima disso a foto toma o lugar do título e do nome. */
export const FOTO_MAX_MM = 60;
export const FOTO_RAZAO = 42 / 32;
/** Altura útil da A4 com margem de 12 mm, menos uma folga de 2 mm. */
const ALTURA_UTIL_MM = 271;

/**
 * Aplica a largura da foto em cada ficha do documento e devolve a que coube em
 * cada uma. Foto maior empurra os quadros para baixo; se isso jogaria o fim da
 * ficha para outra página, a foto daquela ficha cresce só até onde cabe. Com
 * histórico a ficha já ocupa várias páginas, e vale só o limite máximo.
 */
export function ajustarFotos(doc: Document, larguraMm: number): number[] {
  const fichas = [...doc.querySelectorAll<HTMLElement>('.ficha')];
  const aplicar = (f: HTMLElement, mm: number) => f.style.setProperty('--foto', `${mm}mm`);
  fichas.forEach((f) => aplicar(f, larguraMm));
  if (larguraMm <= FOTO_PADRAO_MM) return fichas.map(() => larguraMm);
  // Mede todas antes de mexer: intercalar recalcularia a página a cada ficha.
  const larguras = fichas.map((f) => {
    if (f.querySelector('h3')) return larguraMm;
    const sobra = (f.getBoundingClientRect().height * 25.4) / 96 - ALTURA_UTIL_MM;
    return sobra > 0 ? Math.max(FOTO_PADRAO_MM, larguraMm - sobra / FOTO_RAZAO) : larguraMm;
  });
  fichas.forEach((f, i) => { if (larguras[i] !== larguraMm) aplicar(f, larguras[i]); });
  return larguras;
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function htmlDoHistorico(dados: HistoricoFicha, secoes: ReadonlySet<string>, ocultarVazios: boolean): string {
  const quadros = SECOES_HISTORICO.filter((s) => secoes.has(s.id)).map((s) => {
    const { colunas, linhas } = s.tabela(dados);
    if (!linhas.length) return ocultarVazios ? '' : `<section><h2>${esc(s.rotulo)}</h2><p class="nada">Nenhum registro</p></section>`;
    return `<section class="hist"><table><colgroup>${colunas.map(([, l]) => `<col style="width:${l}%">`).join('')}</colgroup>
      <thead><tr><th class="tit" colspan="${colunas.length}">${esc(s.rotulo)}</th></tr><tr>${colunas.map(([r]) => `<th>${esc(r)}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map((l) => `<tr>${l.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
  }).join('');
  return quadros ? `<h3>Histórico do membro</h3>${quadros}` : '';
}

function htmlDaFicha(m: MembroFicha, o: OpcoesFicha, rodape: string): string {
  const grupos = GRUPOS_FICHA.map((g) => {
    const campos = g.campos
      .filter((c) => o.campos.has(c.id))
      .map((c) => ({ ...c, texto: String(c.valor(m) ?? '').trim() }))
      .filter((c) => c.texto || !o.ocultarVazios);
    if (!campos.length) return '';
    return `<section><h2>${esc(g.rotulo)}</h2><div class="campos">${campos.map((c) =>
      `<div class="campo" style="flex-basis:${c.largura}%"><span>${esc(c.rotulo)}</span><b>${esc(c.texto) || '&nbsp;'}</b></div>`).join('')}</div></section>`;
  }).join('');
  const url = o.foto ? fotoDisponivel(m.photoUrl) : null;
  // "Sem foto" fica atrás da imagem: se ela falhar, o aviso aparece sozinho.
  const foto = o.foto ? `<div class="foto"><i>Sem foto</i>${url ? `<img src="${esc(url)}" alt="">` : ''}</div>` : '';
  return `<article class="ficha">
    <header>${foto}<div class="topo">
      <div class="cabeca${o.titulo === 'topo' ? ' no-topo' : ''}">
        <p class="igreja">${esc(m.churchName)}</p>
        <h1>${ehPJ(m) || ehPF(m) ? 'Ficha de Cadastro' : 'Ficha de Membro'}</h1>
      </div>
      <div class="ident">
        ${m.rol != null ? `<div class="campo" style="flex:0 0 26mm"><span>ROL nº</span><b>${esc(m.rol)}</b></div>` : ''}
        <div class="campo"><span>Nome completo</span><b>${esc(m.fullName)}</b></div>
      </div>
    </div></header>
    ${grupos}
    ${o.historico?.porMembro[m.id] ? htmlDoHistorico(o.historico.porMembro[m.id], o.historico.secoes, o.ocultarVazios) : ''}
    <footer>${esc(rodape)}</footer>
  </article>`;
}

export function htmlFichas(membros: MembroFicha[], o: OpcoesFicha): string {
  const quando = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
  const rodape = `Impresso em ${quando}${o.impressoPor ? ` por ${o.impressoPor}` : ''}`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha de Membro</title><style>
    @page{size:A4 portrait;margin:12mm}
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:Arial,Helvetica,sans-serif;color:#1e293b;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .ficha{break-after:page}.ficha:last-child{break-after:auto}
    .ficha{--linha:.25mm solid #475569}
    header{display:flex;align-items:stretch;border:.5mm solid #1e293b}
    .foto{position:relative;flex:none;width:var(--foto,${FOTO_PADRAO_MM}mm);height:calc(var(--foto,${FOTO_PADRAO_MM}mm)*${FOTO_RAZAO});border-right:.5mm solid #1e293b;overflow:hidden;background:#f8fafc}
    .foto i{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:8pt;font-style:normal;color:#64748b}
    .foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .topo{min-width:0;flex:1;display:flex;flex-direction:column}
    .cabeca{flex:1;display:flex;flex-direction:column;justify-content:center;gap:1.5mm;padding:2.5mm 3mm;text-align:center}.cabeca.no-topo{justify-content:flex-start}
    .igreja{font-size:10pt;font-weight:700}
    h1{font-size:15pt;text-transform:uppercase;letter-spacing:.06em}
    .ident{display:flex;border-top:var(--linha)}
    .ident .campo{border-top:0}
    .ident b{font-size:12pt}
    section{margin-top:3mm;border:.5mm solid #1e293b;break-inside:avoid}
    h2{font-size:8.5pt;text-transform:uppercase;letter-spacing:.06em;background:#e2e8f0;padding:1.1mm 2mm}
    .campos{display:flex;flex-wrap:wrap;overflow:hidden}
    .campo{flex:1 1 20%;min-width:0;min-height:9.5mm;border-top:var(--linha);border-left:var(--linha);margin-left:-.25mm;padding:.8mm 2mm 1mm}
    .campo span{display:block;font-size:6.5pt;color:#475569;text-transform:uppercase;letter-spacing:.03em}
    .campo b{display:block;font-size:10pt;font-weight:600;line-height:1.25;overflow-wrap:anywhere;white-space:pre-line}
    h3{font-size:12pt;text-transform:uppercase;letter-spacing:.06em;text-align:center;margin-top:6mm;break-after:avoid}
    .nada{border-top:var(--linha);padding:1.5mm 2mm;font-size:9pt;color:#64748b}
    .hist{break-inside:auto;border:0}
    table{width:100%;border-collapse:collapse;table-layout:fixed;border:.5mm solid #1e293b}
    thead{display:table-header-group}tr{break-inside:avoid}
    th,td{border:var(--linha);padding:1mm 1.5mm;text-align:left;vertical-align:top;overflow-wrap:anywhere}
    th{font-size:6.5pt;color:#475569;text-transform:uppercase;letter-spacing:.03em}
    th.tit{font-size:8.5pt;color:#1e293b;letter-spacing:.06em;background:#e2e8f0}
    td{font-size:8.5pt;line-height:1.3}
    footer{margin-top:3mm;font-size:7pt;color:#64748b;text-align:right}
    @media screen{body{padding:12mm}}
  </style></head><body>${membros.map((m) => htmlDaFicha(m, o, rodape)).join('')}</body></html>`;
}

/** Espera as fotos (no máximo 30 s) e abre a impressão do navegador. */
export async function imprimirFichas(membros: MembroFicha[], o: OpcoesFicha, fotoLarguraMm = FOTO_PADRAO_MM): Promise<void> {
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  quadro.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px;border:0;';
  document.body.appendChild(quadro);
  const janela = quadro.contentWindow;
  if (!janela) { quadro.remove(); throw new Error('O navegador não abriu a impressão.'); }
  janela.document.open();
  janela.document.write(htmlFichas(membros, o));
  janela.document.close();
  const fotos = Promise.all([...janela.document.images].map((img) => (img.complete ? null : new Promise<void>((pronto) => {
    img.onload = () => pronto();
    img.onerror = () => pronto();
  }))));
  await Promise.race([fotos, new Promise((fim) => setTimeout(fim, 30000))]);
  if (o.foto) ajustarFotos(janela.document, fotoLarguraMm);
  janela.addEventListener('afterprint', () => setTimeout(() => quadro.remove(), 500), { once: true });
  janela.focus();
  janela.print();
}
