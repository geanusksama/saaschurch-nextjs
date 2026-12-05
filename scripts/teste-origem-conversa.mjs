/**
 * Teste de origemDaConversa (de que número veio cada conversa da Caixa).
 * Uso: npx tsx scripts/teste-origem-conversa.mjs
 */
import assert from 'node:assert/strict'
const { origemDaConversa } = await import('../src/lib/whatsapp/origemConversa.ts')

assert.equal(origemDaConversa({ instance_id: 'a' }, [{ id: 'a', provider: 'meta' }]), 'oficial')
assert.equal(origemDaConversa({ instance_id: 'b' }, [{ id: 'b', provider: null }]), 'zapi')
assert.equal(origemDaConversa({ instance_id: 'c' }, [{ id: 'c' }]), 'zapi')
assert.equal(origemDaConversa({ instance_id: 'x' }, []), 'desconhecida')
assert.equal(origemDaConversa({ instance_id: null }, [{ id: 'a', provider: 'meta' }]), 'desconhecida')
assert.equal(origemDaConversa({ instance_id: 'a', instance: { provider: 'meta' } }, []), 'oficial')
console.log('teste-origem-conversa: ok')
