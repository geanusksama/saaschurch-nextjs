/**
 * Conferência das funções puras do "Já sou membro" (sem banco, sem rede).
 * Rodar: npx tsx scripts/conferir-vinculo-membro.mts → "OK 11/11".
 */
import assert from 'node:assert/strict'
import {
  telefoneConfere, codigoConfere, criarTokenOtp, ENTRADA_SEM_CONTA, emailInterno, emailEhInterno,
} from '../src/lib/mobile/vinculoMembro'

const casos: [string, () => void][] = [
  ['telefone com 55 e máscara', () => assert.equal(telefoneConfere('(19) 99123-4567', ['5519991234567']), true)],
  ['telefone sem o 9 no cadastro', () => assert.equal(telefoneConfere('19991234567', ['1991234567']), true)],
  ['DDD diferente', () => assert.equal(telefoneConfere('11991234567', ['19991234567']), false)],
  ['digitado vazio', () => assert.equal(telefoneConfere('', ['19991234567']), false)],
  ['cadastro sem telefone', () => assert.equal(telefoneConfere('19991234567', [null, '']), false)],
  ['token da entrada sem conta confere', () =>
    assert.deepEqual(codigoConfere(criarTokenOtp(ENTRADA_SEM_CONTA, 'm1', '123456'), '123456', ENTRADA_SEM_CONTA), { ok: true, memberId: 'm1' })],
  ['token da entrada sem conta não vale para uma conta', () =>
    assert.deepEqual(
      codigoConfere(criarTokenOtp(ENTRADA_SEM_CONTA, 'm1', '123456'), '123456', '7c9e6679-7425-40de-944b-e07fc1f90ae7'),
      { ok: false, erro: 'CODIGO_INVALIDO' },
    )],
  ['e-mail interno', () => assert.equal(emailInterno('abc'), 'membro-abc@membros.invalid')],
  ['conta interna nunca é usuário do sistema', () => assert.equal(emailEhInterno(emailInterno('abc')), true)],
  ['e-mail interno sem caixa', () => assert.equal(emailEhInterno(' Membro-X@MEMBROS.INVALID '), true)],
  ['e-mail real não é interno', () => assert.equal(emailEhInterno('pastor@igreja.com.br'), false)],
]

let passou = 0
for (const [nome, fn] of casos) {
  try { fn(); passou++ } catch (e) { console.error(`FALHOU: ${nome}\n  ${(e as Error).message}`) }
}
console.log(`${passou === casos.length ? 'OK' : 'FALHA'} ${passou}/${casos.length}`)
if (passou !== casos.length) process.exit(1)
