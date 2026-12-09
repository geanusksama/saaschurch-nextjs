/**
 * Datas comemorativas: temas que enfeitam a home pública e o sistema numa
 * época do ano (Configurações → Datas comemorativas). Configuração geral do
 * servidor, sem campo. Todo tema enfeita a logo do sistema
 * (src/components/app-ui/DecoracaoLogo.tsx); `home: true` também muda a home
 * pública (hoje só o Natal). Para um tema novo, acrescente aqui e desenhe o
 * enfeite dele; a tela de configuração lista sozinha.
 */
export const TEMAS_COMEMORATIVOS = [
  { id: 'ano_novo', nome: 'Ano Novo', quando: '1º de janeiro', descricao: 'Na logo do sistema: estrelinha dourada no canto e confete dourado caindo.' },
  { id: 'pascoa', nome: 'Páscoa', quando: 'março/abril', descricao: 'Na logo do sistema: cruz dourada no canto e brilhos dourados caindo.' },
  { id: 'dia_das_maes', nome: 'Dia das Mães', quando: '2º domingo de maio', descricao: 'Na logo do sistema: florzinha no canto e pétalas rosas caindo.' },
  { id: 'dia_dos_namorados', nome: 'Dia dos Namorados', quando: '12 de junho', descricao: 'Na logo do sistema: coração no canto e coraçõezinhos caindo.' },
  { id: 'dia_do_pastor', nome: 'Dia do Pastor', quando: '2º domingo de junho', descricao: 'Na logo do sistema: cajado dourado no canto e brilhos dourados caindo.' },
  { id: 'dia_dos_pais', nome: 'Dia dos Pais', quando: '2º domingo de agosto', descricao: 'Na logo do sistema: gravata no canto e estrelinhas azuis caindo.' },
  { id: 'dia_das_criancas', nome: 'Dia das Crianças', quando: '12 de outubro', descricao: 'Na logo do sistema: balão no canto e confete colorido caindo.' },
  { id: 'dia_da_biblia', nome: 'Dia da Bíblia', quando: '2º domingo de dezembro', descricao: 'Na logo do sistema: bíblia dourada no canto e brilhos dourados caindo.' },
  {
    id: 'natal', nome: 'Natal', quando: 'dezembro', home: true,
    descricao: 'Na home, a cena do nascimento em relances (estrela de Belém, anjos, pastores e o menino Jesus na manjedoura), com as referências bíblicas. Na logo do sistema: neve no canto e flocos caindo.',
  },
] as const;

export type TemaComemorativoId = (typeof TEMAS_COMEMORATIVOS)[number]['id'];
export type EstadoTemas = Record<TemaComemorativoId, boolean>;

/** Chave na tabela `settings` (campo_id e church_id nulos = geral). */
export const CHAVE_DATAS_COMEMORATIVAS = 'datas_comemorativas';

export const TEMAS_DESLIGADOS: EstadoTemas = Object.fromEntries(TEMAS_COMEMORATIVOS.map((t) => [t.id, false])) as EstadoTemas;

/**
 * Lê o que veio do banco ou da tela; só aceita temas conhecidos e `true`
 * explícito. Só um tema fica ligado por vez: havendo mais de um, vale o
 * primeiro da lista.
 */
export function lerEstadoTemas(bruto: unknown): EstadoTemas {
  let obj: unknown = bruto;
  if (typeof bruto === 'string') {
    try { obj = JSON.parse(bruto); } catch { obj = null; }
  }
  const o = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
  const ligado = TEMAS_COMEMORATIVOS.find((t) => o[t.id] === true)?.id;
  return Object.fromEntries(TEMAS_COMEMORATIVOS.map((t) => [t.id, t.id === ligado])) as EstadoTemas;
}

/** Estado com só `id` ligado (ou nenhum, se `ligar` for falso). */
export function soEsteTema(id: TemaComemorativoId, ligar: boolean): EstadoTemas {
  return Object.fromEntries(TEMAS_COMEMORATIVOS.map((t) => [t.id, ligar && t.id === id])) as EstadoTemas;
}

/** O tema ligado (só um por vez), que enfeita a logo. */
export function temaDaLogo(estado: EstadoTemas): TemaComemorativoId | null {
  return TEMAS_COMEMORATIVOS.find((t) => estado[t.id])?.id ?? null;
}
