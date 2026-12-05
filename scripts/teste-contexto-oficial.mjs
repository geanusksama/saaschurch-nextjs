/**
 * Instrução do agente no número oficial (Meta): agradecer e indicar a secretaria.
 * Uso: npx tsx scripts/teste-contexto-oficial.mjs
 */
import assert from 'node:assert/strict'
import { config as loadEnv } from 'dotenv'
loadEnv({ path: '.env' })
loadEnv({ path: '.env.local', override: true })
const { textoNumeroOficial, formatarTelefoneBr, carregarNumeroOficial } = await import('../src/lib/contextoNumeroOficial.ts')

const t = textoNumeroOficial('5519982277174')
assert.match(t, /\(19\) 98227-7174/)
assert.match(t, /secretaria/i)
assert.match(t, /não conduza cadastro/i)
const sem = textoNumeroOficial(null)
assert.match(sem, /secretaria/i)
assert.doesNotMatch(sem, /\(\d\d\)/)
assert.equal(formatarTelefoneBr('5519982277174'), '(19) 98227-7174')
assert.equal(formatarTelefoneBr('551932327174'), '(19) 3232-7174')
assert.equal(formatarTelefoneBr('abc'), '')
// leitura real (banco de Campinas pela VPS): instância oficial → secretaria = instância Z-API com recepção
const { supabaseAdmin } = await import('../src/lib/supabase-admin.ts')
const { data: of } = await supabaseAdmin.from('whatsapp_instances').select('id').eq('provider', 'meta').limit(1).maybeSingle()
if (of) {
  const r = await carregarNumeroOficial(of.id)
  assert.equal(r.oficial, true)
  assert.ok(r.telefoneSecretaria && r.telefoneSecretaria.length >= 10)
}
const { data: z } = await supabaseAdmin.from('whatsapp_instances').select('id').neq('provider', 'meta').limit(1).maybeSingle()
if (z) assert.equal((await carregarNumeroOficial(z.id)).oficial, false)
assert.equal((await carregarNumeroOficial(null)).oficial, false)
console.log('teste-contexto-oficial: ok')
