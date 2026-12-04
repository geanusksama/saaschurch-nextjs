/**
 * App Igreja v3 — "Já sou membro": prova de vínculo por código no WhatsApp.
 *
 * Funções puras (sem banco) usadas pela rota /api/appv3/membro/[acao], mais os
 * helpers de OTP que o portal do membro (/api/membro/send-otp) também usa.
 */
import crypto from 'crypto'
import { signToken, verifyTokenDetalhado, hashCode } from '@/lib/membroJwt'

export const OTP_VALIDADE_SEGUNDOS = 10 * 60

export function gerarCodigoOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

/** Código do app: 6 dígitos de fonte criptográfica (o do site segue em gerarCodigoOtp). */
export function gerarCodigoApp(): string {
  return String(crypto.randomInt(100000, 1000000))
}

/** Primeira instância ativa e conectada (Z-API; o espelho 'meta' não tem token Z-API). */
export async function escolherInstanciaWhatsApp() {
  const { supabaseAdmin } = await import('@/lib/supabase-admin')
  const { data } = await supabaseAdmin
    .from('whatsapp_instances')
    .select('id, provider, instance_id, token, client_token')
    .eq('is_active', true)
    .eq('status', 'connected')
    .neq('provider', 'meta') // o espelho do número oficial não tem token Z-API
    .order('created_at', { ascending: true })
    .limit(1)
    .single()
  return data
}

/** Só os 4 últimos dígitos: "•••• 1234". */
export function mascararTelefone(t: string): string {
  const d = (t || '').replace(/\D/g, '')
  return d.length < 4 ? '••••' : `•••• ${d.slice(-4)}`
}

/** Só membro ATIVO e não excluído libera o app sozinho. */
export function membroAtivo(m: { deletedAt: Date | null; membershipStatus: string | null }): boolean {
  return !m.deletedAt && (m.membershipStatus ?? '').trim().toUpperCase().startsWith('ATIV')
}

export function mensagemCodigo(code: string): string {
  return `🔐 App AD Campinas\n\nSeu código de acesso é:\n\n*${code}*\n\nVálido por 10 minutos. Não compartilhe este código.`
}

export function criarTokenOtp(authUid: string, memberId: string, code: string): string {
  return signToken({ auth_uid: authUid, member_id: memberId, code_hash: hashCode(code) }, OTP_VALIDADE_SEGUNDOS)
}

export type ResultadoCodigo =
  | { ok: true; memberId: string }
  | { ok: false; erro: 'CODIGO_INVALIDO' | 'CODIGO_EXPIRADO' }

/** O token precisa ser assinado, vigente, da mesma conta, e o código bater com o hash. */
export function codigoConfere(token: string, codigo: string, authUid: string): ResultadoCodigo {
  const r = verifyTokenDetalhado<{ auth_uid?: string; member_id?: string; code_hash?: string }>(token)
  if (!r.ok) return { ok: false, erro: r.motivo === 'expirado' ? 'CODIGO_EXPIRADO' : 'CODIGO_INVALIDO' }
  const { auth_uid, member_id, code_hash } = r.payload
  if (!auth_uid || !member_id || !code_hash || auth_uid !== authUid) return { ok: false, erro: 'CODIGO_INVALIDO' }
  const digitos = String(codigo ?? '').replace(/\D/g, '')
  if (digitos.length !== 6) return { ok: false, erro: 'CODIGO_INVALIDO' }
  const a = Buffer.from(hashCode(digitos), 'ascii')
  const b = Buffer.from(code_hash, 'ascii')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, erro: 'CODIGO_INVALIDO' }
  return { ok: true, memberId: member_id }
}

/**
 * Valor de `auth_uid` no token da entrada sem conta. O `confirmar` antigo compara
 * com o uuid do usuário logado, então nunca aceita este token (e vice-versa).
 */
export const ENTRADA_SEM_CONTA = 'entrada-membro'

/** E-mail interno da conta de auth de quem entrou só pelo código (nunca recebe e-mail: TLD .invalid). */
export function emailInterno(memberId: string): string {
  return `membro-${memberId}@membros.invalid`
}

/** E-mail interno de conta criada pela entrada sem conta (nunca é usuário do sistema). */
export function emailEhInterno(email: string | null | undefined): boolean {
  return String(email ?? '').trim().toLowerCase().endsWith('@membros.invalid')
}

/** DDD + número, sem o 55 e o 0 do início; null se não tiver 10 ou 11 dígitos. */
function dddENumero(t: string | null | undefined): { ddd: string; final8: string } | null {
  let d = String(t ?? '').replace(/\D/g, '')
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2)
  d = d.replace(/^0+/, '')
  if (d.length !== 10 && d.length !== 11) return null
  return { ddd: d.slice(0, 2), final8: d.slice(-8) }
}

/** O telefone digitado bate com algum do cadastro: mesmo DDD e mesmos 8 últimos dígitos (com ou sem o 9). */
export function telefoneConfere(digitado: string, cadastrados: (string | null)[]): boolean {
  const a = dddENumero(digitado)
  if (!a) return false
  return cadastrados.some((c) => {
    const b = dddENumero(c)
    return !!b && b.ddd === a.ddd && b.final8 === a.final8
  })
}
