/**
 * E2E do banco do parabéns automático: leitura dos aniversariantes de hoje e a reserva diária
 * (segunda reserva do mesmo dia não devolve ninguém). Grava só linhas com campo E2E e apaga no fim.
 * Uso: npx tsx scripts/e2e-aniversario-repo.mjs
 */
import { config as loadEnv } from 'dotenv'
loadEnv({ path: '.env' })
loadEnv({ path: '.env.local', override: true })
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const { prisma } = await import('../src/lib/prisma.ts')
const repo = await import('../src/lib/meta/aniversarioRepo.ts')
const { diasDeAniversario, hojeEmSaoPaulo } = await import('../src/lib/aniversario.ts')

const campoE2E = randomUUID()
try {
  const campo = await prisma.campo.findFirst({ select: { id: true } })
  const codigos = diasDeAniversario('hoje', hojeEmSaoPaulo()).map((d) => d.mes * 100 + d.dia)
  const lista = await repo.aniversariantes(campo.id, codigos, [])
  console.log(`  aniversariantes ATIVO hoje no campo: ${lista.length}`)
  assert.ok(Array.isArray(lista))
  const ids = [randomUUID(), randomUUID()]
  const r1 = await repo.reservarDoDia(campoE2E, '2026-12-05', ids)
  assert.equal(r1.length, 2)
  const r2 = await repo.reservarDoDia(campoE2E, '2026-12-05', ids)
  assert.equal(r2.length, 0)
  const r3 = await repo.reservarDoDia(campoE2E, '2026-12-06', ids)
  assert.equal(r3.length, 2)
  await repo.gravarConfig({ campoId: campoE2E, ativo: false, modeloId: null, hora: 9, igrejaIds: [], valores: { livre: 'X' } }, null)
  const cfg = await repo.lerConfig(campoE2E)
  assert.equal(cfg.hora, 9)
  assert.equal(cfg.valores.livre, 'X')
  assert.ok(!(await repo.camposComAniversarioAtivo()).includes(campoE2E))
  console.log('e2e-aniversario-repo: ok')
} finally {
  await prisma.$executeRaw`DELETE FROM meta_aniversario_envio WHERE campo_id = ${campoE2E}::uuid`
  await prisma.$executeRaw`DELETE FROM meta_aniversario_config WHERE campo_id = ${campoE2E}::uuid`
  await prisma.$disconnect()
}
