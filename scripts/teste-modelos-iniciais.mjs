/**
 * Os modelos do kit inicial passam nas regras da Meta (validarRascunho) e têm nomes únicos.
 * Uso: npx tsx scripts/teste-modelos-iniciais.mjs
 */
import assert from 'node:assert/strict'
const { MODELOS_INICIAIS } = await import('../src/lib/meta/modelosIniciais.ts')
const { validarRascunho } = await import('../src/lib/meta/modelos.ts')

assert.equal(MODELOS_INICIAIS.length, 5)
const nomes = MODELOS_INICIAIS.map((m) => m.rascunho.nome)
assert.equal(new Set(nomes).size, nomes.length)
for (const m of MODELOS_INICIAIS) assert.deepEqual(validarRascunho(m.rascunho), [], m.rascunho.nome)
assert.equal(MODELOS_INICIAIS.find((m) => m.rascunho.nome === 'aniversario')?.rascunho.categoria, 'MARKETING')
assert.equal(MODELOS_INICIAIS.find((m) => m.rascunho.nome === 'lembrete_compromisso')?.rascunho.categoria, 'UTILITY')
console.log('teste-modelos-iniciais: ok')
