/**
 * Teste de diasDeAniversario / hojeEmSaoPaulo (filtro de aniversariantes).
 * Uso: npx tsx scripts/teste-aniversario.mjs
 */
import assert from 'node:assert/strict'
const { diasDeAniversario, hojeEmSaoPaulo, periodoAniversarioValido } = await import('../src/lib/aniversario.ts')

const d = (a, m, dia) => new Date(Date.UTC(a, m - 1, dia))
const semana = diasDeAniversario('semana', d(2026, 12, 28))
assert.equal(semana.length, 7)
assert.deepEqual(semana[0], { mes: 12, dia: 28 })
assert.deepEqual(semana[3], { mes: 12, dia: 31 })
assert.deepEqual(semana[4], { mes: 1, dia: 1 })
assert.deepEqual(semana[6], { mes: 1, dia: 3 })
assert.deepEqual(diasDeAniversario('hoje', d(2027, 2, 28)), [{ mes: 2, dia: 28 }, { mes: 2, dia: 29 }])
assert.deepEqual(diasDeAniversario('hoje', d(2028, 2, 28)), [{ mes: 2, dia: 28 }])
assert.equal(diasDeAniversario('mes', d(2026, 12, 5)).length, 31)
assert.equal(diasDeAniversario('mes', d(2027, 2, 10)).length, 29) // 28 dias + 29/02 de quem nasceu em bissexto
// 23:30 de 05/12 em São Paulo = 02:30 UTC de 06/12 → ainda dia 05
const sp = hojeEmSaoPaulo(new Date('2026-12-06T02:30:00Z'))
assert.equal(sp.getUTCDate(), 5)
assert.equal(sp.getUTCMonth(), 11)
assert.equal(periodoAniversarioValido('semana'), true)
assert.equal(periodoAniversarioValido('ano'), false)
console.log('teste-aniversario: ok')
