/**
 * Perfil do WhatsApp (perfil comercial do número oficial) e prontidão para enviar.
 * Dependências injetadas (conexão, Graph, cifra, envio binário) para testar sem banco nem rede.
 * Nunca devolve token.
 *
 * O que a documentação da Meta confirma (lido em 05/12/2026):
 *
 * Perfil comercial — https://developers.facebook.com/docs/whatsapp/cloud-api/reference/business-profiles
 *  - GET  /{phone-number-id}/whatsapp_business_profile?fields=...  → { data: [ { ... } ] }
 *  - POST /{phone-number-id}/whatsapp_business_profile  → { success: true };
 *    corpo exige messaging_product: "whatsapp".
 *  - about: 1 a 139 caracteres, não pode ficar vazio.
 *  - address: até 256. description: até 512. email: até 128, formato de e-mail.
 *  - websites: até 2 endereços, 256 caracteres cada, com http:// ou https://.
 *  - vertical: uma das 21 categorias abaixo, ou texto vazio.
 *  - profile_picture_url só vem no GET; para trocar a foto se manda profile_picture_handle,
 *    obtido no envio do arquivo pela Resumable Upload API.
 *  - A doc não informa tamanho, dimensões nem tipo da foto.
 *
 * Envio retomável — https://developers.facebook.com/docs/graph-api/guides/upload
 *  - POST /{app-id}/uploads com file_name, file_length, file_type → { id: "upload:<sessão>" }
 *  - POST /upload:<sessão> com cabeçalhos "Authorization: OAuth <token>" e "file_offset: 0",
 *    corpo = bytes do arquivo → { h: "<handle>" }
 *  - Tipos aceitos pela API de envio: application/pdf, image/jpeg, image/jpg, image/png, video/mp4.
 *    Para a foto aceitamos só JPEG e PNG. O teto de 5 MB é nosso (a doc não dá teto).
 *
 * Número — https://developers.facebook.com/documentation/business-messaging/whatsapp/display-names
 * e referência do número (PhoneNumberInfo):
 *  - GET /{phone-number-id}?fields=verified_name,name_status
 *  - name_status: APPROVED, AVAILABLE_WITHOUT_REVIEW, DECLINED, EXPIRED, PENDING_REVIEW, NONE.
 *    verified_name sozinho não diz se o nome foi aprovado.
 *
 * Pagamento — https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account
 *  - Campo primary_funding_id da WABA: "Primary funding ID for the WhatsApp Business Account
 *    paid service". A frase "ausente ⇒ sem forma de pagamento" a Meta escreve para o modelo novo
 *    de "Messaging account", não para a WABA comum. Por isso, sem o campo o checklist NÃO afirma
 *    que falta pagamento: pede para conferir em Pagamentos da Meta (item manual).
 */
import type { Graph, FetchLike } from './graph.ts'
import { ErroServico, MSG_TOKEN_ILEGIVEL, MSG_TOKEN_RECUSADO, MSG_TIMEOUT } from './servicoConexao.ts'

export const MSG_SEM_CONEXAO_PERFIL = 'Conecte o número do WhatsApp Oficial antes de editar o perfil.'

export const LIMITES_PERFIL = {
  about: 139,
  address: 256,
  description: 512,
  email: 128,
  websites: 2,
  website: 256,
  /** Teto nosso para a foto (a doc da Meta não informa). */
  fotoBytes: 5 * 1024 * 1024,
} as const

export const TIPOS_FOTO = ['image/jpeg', 'image/png'] as const

/** Categorias aceitas pela Meta (campo vertical), com o rótulo da tela. */
export const VERTICAIS: Array<{ valor: string; rotulo: string }> = [
  { valor: '', rotulo: 'Sem categoria' },
  { valor: 'NONPROFIT', rotulo: 'Organização sem fins lucrativos' },
  { valor: 'EDU', rotulo: 'Educação' },
  { valor: 'EVENT_PLAN', rotulo: 'Eventos' },
  { valor: 'PROF_SERVICES', rotulo: 'Serviços profissionais' },
  { valor: 'HEALTH', rotulo: 'Saúde' },
  { valor: 'ENTERTAIN', rotulo: 'Entretenimento' },
  { valor: 'GOVT', rotulo: 'Governo' },
  { valor: 'FINANCE', rotulo: 'Finanças' },
  { valor: 'RETAIL', rotulo: 'Varejo' },
  { valor: 'GROCERY', rotulo: 'Mercado' },
  { valor: 'RESTAURANT', rotulo: 'Restaurante' },
  { valor: 'HOTEL', rotulo: 'Hotel' },
  { valor: 'TRAVEL', rotulo: 'Viagens' },
  { valor: 'APPAREL', rotulo: 'Vestuário' },
  { valor: 'BEAUTY', rotulo: 'Beleza' },
  { valor: 'AUTO', rotulo: 'Automotivo' },
  { valor: 'ALCOHOL', rotulo: 'Bebidas alcoólicas' },
  { valor: 'OTC_DRUGS', rotulo: 'Medicamentos sem receita' },
  { valor: 'ONLINE_GAMBLING', rotulo: 'Apostas on-line' },
  { valor: 'PHYSICAL_GAMBLING', rotulo: 'Apostas presenciais' },
  { valor: 'OTHER', rotulo: 'Outra' },
]
const VALORES_VERTICAL = new Set(VERTICAIS.map((v) => v.valor))

export type PerfilComercial = {
  about: string
  description: string
  address: string
  email: string
  websites: string[]
  vertical: string
  fotoUrl: string | null
}

export type EdicaoPerfil = Partial<Omit<PerfilComercial, 'fotoUrl'>>

const CAMPOS_GET = 'about,address,description,email,profile_picture_url,websites,vertical'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function normalizarPerfilDaMeta(r: unknown): PerfilComercial {
  const bruto = r as { data?: unknown[] } | null
  const x = (Array.isArray(bruto?.data) ? bruto?.data[0] : bruto) as Record<string, unknown> | null | undefined
  const sites = Array.isArray(x?.websites) ? (x?.websites as unknown[]).filter((s): s is string => typeof s === 'string') : []
  return {
    about: str(x?.about),
    description: str(x?.description),
    address: str(x?.address),
    email: str(x?.email),
    websites: sites,
    vertical: str(x?.vertical),
    fotoUrl: str(x?.profile_picture_url) || null,
  }
}

function siteValido(s: string): boolean {
  if (!/^https?:\/\//i.test(s)) return false
  try {
    new URL(s)
    return true
  } catch {
    return false
  }
}

/** Confere só os campos presentes, pelos limites da doc da Meta. */
export function validarPerfil(p: EdicaoPerfil): string[] {
  const erros: string[] = []
  if (p.about !== undefined) {
    if (!p.about.trim()) erros.push('O "Sobre" não pode ficar vazio.')
    else if (p.about.length > LIMITES_PERFIL.about) erros.push(`O "Sobre" aceita até ${LIMITES_PERFIL.about} caracteres.`)
  }
  if (p.description !== undefined && p.description.length > LIMITES_PERFIL.description) {
    erros.push(`A descrição aceita até ${LIMITES_PERFIL.description} caracteres.`)
  }
  if (p.address !== undefined && p.address.length > LIMITES_PERFIL.address) {
    erros.push(`O endereço aceita até ${LIMITES_PERFIL.address} caracteres.`)
  }
  if (p.email !== undefined && p.email !== '') {
    if (p.email.length > LIMITES_PERFIL.email) erros.push(`O e-mail aceita até ${LIMITES_PERFIL.email} caracteres.`)
    else if (!EMAIL.test(p.email)) erros.push('Informe um e-mail válido.')
  }
  if (p.websites !== undefined) {
    if (p.websites.length > LIMITES_PERFIL.websites) erros.push(`Informe no máximo ${LIMITES_PERFIL.websites} sites.`)
    for (const s of p.websites) {
      if (s.length > LIMITES_PERFIL.website) erros.push(`Cada site aceita até ${LIMITES_PERFIL.website} caracteres.`)
      else if (!siteValido(s)) erros.push(`Site inválido: ${s}. Comece com http:// ou https://.`)
    }
  }
  if (p.vertical !== undefined && !VALORES_VERTICAL.has(p.vertical)) erros.push('Categoria inválida.')
  return erros
}

/** Corpo vindo da tela → edição limpa (só campos conhecidos, textos aparados). */
export function lerEdicaoPerfil(corpo: unknown): { erros: string[] } | { edicao: EdicaoPerfil } {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erros: ['Corpo da requisição inválido.'] }
  const c = corpo as Record<string, unknown>
  const e: EdicaoPerfil = {}
  for (const k of ['about', 'description', 'address', 'email', 'vertical'] as const) {
    if (c[k] === undefined) continue
    if (typeof c[k] !== 'string') return { erros: [`Campo ${k} inválido.`] }
    e[k] = (c[k] as string).trim()
  }
  if (c.websites !== undefined) {
    if (!Array.isArray(c.websites) || c.websites.some((s) => typeof s !== 'string')) return { erros: ['Campo websites inválido.'] }
    e.websites = (c.websites as string[]).map((s) => s.trim()).filter(Boolean)
  }
  if (!Object.keys(e).length) return { erros: ['Nada para salvar.'] }
  const erros = validarPerfil(e)
  return erros.length ? { erros } : { edicao: e }
}

export function montarCorpoPerfil(e: EdicaoPerfil): Record<string, unknown> {
  return { messaging_product: 'whatsapp', ...e }
}

export type ConexaoPerfil = { wabaId: string; phoneNumberId: string; tokenCifrado: string; status: string }

export type DepsPerfil = {
  conexoes: {
    buscarConexaoDoCampo(campoId: string): Promise<ConexaoPerfil | null>
    marcarErro(campoId: string, msg: string): Promise<void>
  }
  graph: Graph
  chave: string
  cifra: { decifrar(cifrado: string, chaveHex: string): string }
  appId: string
  /** Passo 2 do envio retomável: manda os bytes para a sessão "upload:..." e devolve o handle. */
  subirBinario(sessao: string, token: string, bytes: Uint8Array): Promise<string>
}

async function comConexao(deps: DepsPerfil, campoId: string): Promise<{ c: ConexaoPerfil; token: string }> {
  const c = await deps.conexoes.buscarConexaoDoCampo(campoId)
  if (!c || c.status === 'desconectado') throw new ErroServico(409, MSG_SEM_CONEXAO_PERFIL)
  try {
    return { c, token: deps.cifra.decifrar(c.tokenCifrado, deps.chave) }
  } catch {
    // Não marca a conexão como erro: a chave de outro ambiente (ex.: dev local contra o banco
    // da igreja) também cai aqui, e gravar "erro" travaria o envio do servidor que decifra bem.
    throw new ErroServico(401, MSG_TOKEN_ILEGIVEL)
  }
}

async function traduzir(deps: DepsPerfil, campoId: string, e: unknown): Promise<never> {
  if (e instanceof ErroServico) throw e
  const err = e as { name?: string; message?: string; codigo?: number | null }
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') throw new ErroServico(504, MSG_TIMEOUT)
  if (err?.name === 'ErroGraph') {
    if (err.codigo === 190) {
      await deps.conexoes.marcarErro(campoId, MSG_TOKEN_RECUSADO)
      throw new ErroServico(401, MSG_TOKEN_RECUSADO)
    }
    throw new ErroServico(502, `A Meta recusou: ${err.message ?? 'erro desconhecido'}`)
  }
  throw e
}

export async function lerPerfil(deps: DepsPerfil, campoId: string): Promise<PerfilComercial> {
  const { c, token } = await comConexao(deps, campoId)
  try {
    const r = await deps.graph.get(`${c.phoneNumberId}/whatsapp_business_profile`, { fields: CAMPOS_GET }, token)
    return normalizarPerfilDaMeta(r)
  } catch (e) {
    return traduzir(deps, campoId, e)
  }
}

export async function gravarPerfil(deps: DepsPerfil, campoId: string, p: EdicaoPerfil): Promise<void> {
  const erros = validarPerfil(p)
  if (erros.length) throw new ErroServico(400, erros.join(' '))
  if (!Object.keys(p).length) throw new ErroServico(400, 'Nada para salvar.')
  const { c, token } = await comConexao(deps, campoId)
  try {
    const r = await deps.graph.post(`${c.phoneNumberId}/whatsapp_business_profile`, montarCorpoPerfil(p), token)
    if (r?.success !== true) throw new ErroServico(502, 'A Meta não confirmou a gravação do perfil.')
  } catch (e) {
    return traduzir(deps, campoId, e)
  }
}

export function validarFoto(f: { tipo: string; tamanho: number }): string | null {
  if (!(TIPOS_FOTO as readonly string[]).includes(f.tipo)) return 'A foto precisa ser JPG ou PNG.'
  if (f.tamanho <= 0) return 'Arquivo vazio.'
  if (f.tamanho > LIMITES_PERFIL.fotoBytes) return 'A foto pode ter no máximo 5 MB.'
  return null
}

/** Troca a foto: envio retomável (sessão + bytes) e depois o handle no perfil. */
export async function trocarFoto(
  deps: DepsPerfil,
  campoId: string,
  f: { nome: string; tipo: string; bytes: Uint8Array },
): Promise<void> {
  const erro = validarFoto({ tipo: f.tipo, tamanho: f.bytes.byteLength })
  if (erro) throw new ErroServico(400, erro)
  if (!deps.appId) throw new ErroServico(503, 'Conexão do WhatsApp oficial indisponível no momento.')
  const { c, token } = await comConexao(deps, campoId)
  try {
    const s = await deps.graph.post(
      `${deps.appId}/uploads`,
      { file_name: f.nome || 'foto', file_length: f.bytes.byteLength, file_type: f.tipo },
      token,
    )
    const sessao = typeof s?.id === 'string' ? s.id : ''
    if (!sessao.startsWith('upload:')) throw new ErroServico(502, 'A Meta não abriu o envio da foto.')
    const handle = await deps.subirBinario(sessao, token, f.bytes)
    if (!handle) throw new ErroServico(502, 'A Meta não devolveu o identificador da foto.')
    const r = await deps.graph.post(
      `${c.phoneNumberId}/whatsapp_business_profile`,
      { messaging_product: 'whatsapp', profile_picture_handle: handle },
      token,
    )
    if (r?.success !== true) throw new ErroServico(502, 'A Meta não confirmou a troca da foto.')
  } catch (e) {
    return traduzir(deps, campoId, e)
  }
}

/** Passo 2 do envio retomável com fetch (cabeçalho OAuth e file_offset, como na doc). */
export function criarSubidaBinaria(opts: { versao: string; fetch?: FetchLike }) {
  const executar: FetchLike = opts.fetch ?? ((url, init) => fetch(url, init))
  return async (sessao: string, token: string, bytes: Uint8Array): Promise<string> => {
    const r = await executar(`https://graph.facebook.com/${opts.versao}/${sessao}`, {
      method: 'POST',
      headers: { Authorization: `OAuth ${token}`, file_offset: '0' },
      body: bytes as unknown as BodyInit,
      signal: AbortSignal.timeout(30000),
    })
    type RespostaSubida = { h?: unknown; error?: { message?: unknown; code?: unknown } }
    let j: RespostaSubida | null = null
    try {
      j = (await r.json()) as RespostaSubida
    } catch {
      j = null
    }
    if (j?.error) {
      const e = new Error(String(j.error.message ?? 'Erro da Graph API')) as Error & { codigo: number | null }
      e.name = 'ErroGraph'
      e.codigo = typeof j.error.code === 'number' ? j.error.code : null
      throw e
    }
    if (!r.ok) {
      const e = new Error(`Graph API respondeu ${r.status}`) as Error & { codigo: number | null }
      e.name = 'ErroGraph'
      e.codigo = null
      throw e
    }
    return typeof j?.h === 'string' ? j.h : ''
  }
}

// ── Prontidão (checklist "Pronto para enviar") ──────────────────────────────

export type Pagamento = 'cadastrado' | 'nao_informado' | 'indisponivel'

export type Prontidao =
  | { conectado: false }
  | { conectado: true; nomeExibicao: string | null; nomeStatus: string | null; pagamento: Pagamento }

/** Nome liberado para uso: aprovado, ou disponível sem revisão (doc PhoneNumberInfo). */
export function nomeAprovado(status: string | null | undefined): boolean {
  return status === 'APPROVED' || status === 'AVAILABLE_WITHOUT_REVIEW'
}

/** Leitura de melhor esforço: cada parte que a Meta não responder vira "não informado". */
export async function lerProntidao(deps: DepsPerfil, campoId: string): Promise<Prontidao> {
  const c0 = await deps.conexoes.buscarConexaoDoCampo(campoId)
  if (!c0 || c0.status === 'desconectado') return { conectado: false }
  const { c, token } = await comConexao(deps, campoId)
  const tokenRecusado = async (e: unknown) => {
    if ((e as { codigo?: number | null })?.codigo === 190) await traduzir(deps, campoId, e)
  }
  let nomeExibicao: string | null = null
  let nomeStatus: string | null = null
  try {
    const n = await deps.graph.get(c.phoneNumberId, { fields: 'verified_name,name_status' }, token)
    nomeExibicao = str(n?.verified_name) || null
    nomeStatus = str(n?.name_status) || null
  } catch (e) {
    await tokenRecusado(e)
  }
  let pagamento: Pagamento = 'indisponivel'
  try {
    const w = await deps.graph.get(c.wabaId, { fields: 'primary_funding_id' }, token)
    pagamento = str(w?.primary_funding_id) || typeof w?.primary_funding_id === 'number' ? 'cadastrado' : 'nao_informado'
  } catch (e) {
    await tokenRecusado(e)
  }
  return { conectado: true, nomeExibicao, nomeStatus, pagamento }
}

export const LINK_WHATSAPP_MANAGER = 'https://business.facebook.com/wa/manage/home/'
export const LINK_PAGAMENTOS_META = 'https://business.facebook.com/billing_hub/payment_settings'

export type ItemChecklist = {
  id: string
  /** true = feito; false = pendente; null = a Meta não informou (conferir à mão). */
  feito: boolean | null
  texto: string
  ajuda?: string
  aba?: string
  link?: string
}

export function montarChecklist(e: {
  conectado: boolean
  prontidao: Prontidao | null
  verModelos: boolean
  aprovados: number
  aniversarioAprovado: boolean
}): ItemChecklist[] {
  const p = e.prontidao && e.prontidao.conectado ? e.prontidao : null
  const itens: ItemChecklist[] = [
    {
      id: 'conectado',
      feito: e.conectado,
      texto: 'Número oficial conectado',
      ajuda: e.conectado ? undefined : 'Conecte o número na aba Conexão.',
      aba: 'conexao',
    },
  ]

  let nome: ItemChecklist
  if (!e.conectado) nome = { id: 'nome', feito: false, texto: 'Nome de exibição aprovado', ajuda: 'Conecte o número primeiro.' }
  else if (!p || !p.nomeStatus) {
    nome = { id: 'nome', feito: null, texto: 'Nome de exibição aprovado', ajuda: 'A Meta não informou a situação do nome. Confira no WhatsApp Manager.', link: LINK_WHATSAPP_MANAGER }
  } else if (nomeAprovado(p.nomeStatus)) nome = { id: 'nome', feito: true, texto: 'Nome de exibição aprovado' }
  else if (p.nomeStatus === 'PENDING_REVIEW') {
    nome = { id: 'nome', feito: false, texto: 'Nome de exibição aprovado', ajuda: 'O nome está em análise pela Meta. Não há o que fazer além de aguardar.', link: LINK_WHATSAPP_MANAGER }
  } else if (p.nomeStatus === 'DECLINED') {
    nome = { id: 'nome', feito: false, texto: 'Nome de exibição aprovado', ajuda: 'A Meta recusou o nome. Ajuste o nome de exibição no WhatsApp Manager.', link: LINK_WHATSAPP_MANAGER }
  } else {
    nome = { id: 'nome', feito: false, texto: 'Nome de exibição aprovado', ajuda: 'O nome ainda não foi aprovado. Confira no WhatsApp Manager.', link: LINK_WHATSAPP_MANAGER }
  }
  itens.push(nome)

  let pag: ItemChecklist
  if (!e.conectado) pag = { id: 'pagamento', feito: false, texto: 'Forma de pagamento cadastrada', ajuda: 'Conecte o número primeiro.' }
  else if (p?.pagamento === 'cadastrado') pag = { id: 'pagamento', feito: true, texto: 'Forma de pagamento cadastrada' }
  else {
    pag = {
      id: 'pagamento',
      feito: null,
      texto: 'Forma de pagamento cadastrada',
      ajuda: 'A Meta não informou forma de pagamento nesta conta. Confira (ou cadastre o cartão) em Pagamentos da Meta, na conta do WhatsApp deste campo.',
      link: LINK_PAGAMENTOS_META,
    }
  }
  itens.push(pag)

  if (e.verModelos) {
    itens.push({
      id: 'modelo',
      feito: e.aprovados > 0,
      texto: 'Ao menos um modelo aprovado pela Meta',
      ajuda: e.aprovados > 0 ? undefined : 'Crie um modelo (ou use os modelos prontos) na aba Modelos e aguarde a aprovação.',
      aba: 'modelos',
    })
    itens.push({
      id: 'aniversario',
      feito: e.aniversarioAprovado,
      texto: 'Modelo de aniversário aprovado',
      ajuda: e.aniversarioAprovado ? undefined : 'Envie o modelo "aniversario" (modelos prontos) na aba Modelos e aguarde a aprovação.',
      aba: 'modelos',
    })
  }
  return itens
}
