/**
 * App Igreja v3 — sessão do Supabase para o membro que entrou pelo código do WhatsApp.
 *
 * Usa só o Auth do Supabase: a conta (a existente do perfil, ou uma nova com
 * e-mail interno) recebe um magic link gerado pela API admin — que NÃO envia
 * e-mail — e o próprio servidor troca o `hashed_token` por uma sessão.
 * Tokens nunca vão para log.
 */
import { createClient } from '@supabase/supabase-js'
import { prisma } from '@/lib/prisma'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { emailEhInterno, emailInterno } from '@/lib/mobile/vinculoMembro'

/** Marca de confiança da conta criada aqui. `app_metadata` o usuário não consegue escrever. */
export const ORIGEM_CONTA_MEMBRO = 'appv3-membro'

/** Erro com status e código para a rota devolver como { error, mensagem }. */
export class ErroEntrada extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem)
    this.name = 'ErroEntrada'
  }
}

export type SessaoMembro = {
  access_token: string
  refresh_token: string
  expires_at: number | undefined
  authUserId: string
}

const MSG_SEM_EMAIL_CONTA = 'Não foi possível entrar na sua conta do app. Procure a secretaria da sua igreja.'
export const MSG_USAR_SENHA = 'Você é usuário do sistema. Entre com e-mail e senha.'

/**
 * E-mail da conta de auth do perfil. Conta apagada/banida (getUserById falha) ou
 * sem e-mail: 409 SEM_EMAIL_CONTA (a pessoa procura a secretaria), nunca 500.
 */
async function emailDaConta(authUserId: string): Promise<string> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(authUserId)
  if (error) console.error('[appv3/membro] getUserById falhou', error.code ?? error.status ?? '')
  if (error || !data.user?.email) throw new ErroEntrada(409, 'SEM_EMAIL_CONTA', MSG_SEM_EMAIL_CONTA)
  return data.user.email
}

/**
 * Usuário do sistema: e-mail (sem caixa) de uma linha de `users` com deleted_at nulo.
 * Conta interna (@membros.invalid) nunca é.
 */
async function ehUsuarioSistema(email: string): Promise<boolean> {
  if (emailEhInterno(email)) return false
  const u = await prisma.user.findFirst({
    where: { email: { equals: email.trim(), mode: 'insensitive' }, deletedAt: null },
    select: { id: true },
  })
  return !!u
}

/**
 * Decisão do dono (04/12): usuário do sistema não entra pelo código do WhatsApp,
 * só com e-mail e senha (o código daria a sessão do painel). Devolve o e-mail da conta.
 */
export async function exigirContaSemSenha(authUserId: string): Promise<string> {
  const email = await emailDaConta(authUserId)
  if (await ehUsuarioSistema(email)) throw new ErroEntrada(409, 'USAR_SENHA', MSG_USAR_SENHA)
  return email
}

function jaRegistrado(e: { code?: string; message?: string; status?: number }): boolean {
  return e.code === 'email_exists' || e.code === 'user_already_exists' || /already\s+(been\s+)?registered/i.test(e.message ?? '')
}

export async function sessaoParaMembro(
  memberId: string,
  perfilExistente: { authUserId: string } | null,
): Promise<SessaoMembro> {
  let email: string
  if (perfilExistente) {
    // Membro que já tem conta: entra nessa mesma conta, pelo e-mail dela
    // (antes de qualquer sessão: usuário do sistema recebe 409 USAR_SENHA).
    email = await exigirContaSemSenha(perfilExistente.authUserId)
  } else {
    email = emailInterno(memberId)
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { origem: ORIGEM_CONTA_MEMBRO },
      app_metadata: { origem: ORIGEM_CONTA_MEMBRO, member_id: memberId },
    })
    // "Já registrado": outra confirmação simultânea criou primeiro. Segue com a mesma conta.
    if (error && !jaRegistrado(error)) throw new Error(`createUser falhou: ${error.code ?? error.status ?? ''} ${error.message}`)
  }

  const { data: link, error: eLink } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email })
  if (eLink || !link?.properties?.hashed_token) {
    throw new Error(`generateLink falhou: ${eLink?.code ?? eLink?.status ?? ''} ${eLink?.message ?? 'sem hashed_token'}`)
  }
  // Conta com e-mail ainda não confirmado: o GoTrue devolve um link de 'signup' em vez de 'magiclink'.
  const tipo = link.properties.verification_type === 'signup' ? 'signup' : 'magiclink'

  // Mesma URL de runtime do supabaseAdmin (SUPABASE_URL), com a chave anon; não guarda sessão.
  const anon = createClient(process.env.SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error } = await anon.auth.verifyOtp({ type: tipo, token_hash: link.properties.hashed_token })
  if (error || !data.session || !data.user) {
    throw new Error(`verifyOtp falhou: ${error?.code ?? error?.status ?? ''} ${error?.message ?? 'sem sessão'}`)
  }

  // Conta nova: o e-mail interno só vale se fomos nós que a criamos. Alguém que se cadastrasse
  // antes com "membro-<id>@membros.invalid" e senha não pode receber o perfil do membro.
  if (!perfilExistente) {
    const meta = data.user.app_metadata as { origem?: string; member_id?: string } | undefined
    if (meta?.origem !== ORIGEM_CONTA_MEMBRO || meta?.member_id !== memberId) {
      await anon.auth.signOut().catch(() => {})
      throw new ErroEntrada(409, 'CONTA_INVALIDA', 'Não foi possível entrar. Procure a secretaria da sua igreja.')
    }
  }

  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: data.session.expires_at,
    authUserId: data.user.id,
  }
}
