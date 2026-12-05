/**
 * prepararAniversariosDoDia com dependências falsas (sem banco, sem Meta).
 * Uso: npx tsx scripts/teste-aniversario-automatico.mjs
 */
import assert from 'node:assert/strict'
const { prepararAniversariosDoDia, horaEmSaoPaulo } = await import('../src/lib/meta/aniversarioAutomatico.ts')

const CAMPO = 'c1'
const agora10h = new Date('2026-12-05T13:00:00Z') // 10:00 em São Paulo
const agora8h = new Date('2026-12-05T11:00:00Z') // 08:00
assert.equal(horaEmSaoPaulo(agora10h), 10)

function fake({ jaHoje = [], abertos = [], falharCriar = false, cfg = { campoId: CAMPO, ativo: true, modeloId: 'm1', hora: 9, igrejaIds: [], valores: { livre: 'AD Campinas' } }, modeloStatus = 'APPROVED', excluidos = [] } = {}) {
  const reservados = new Set()
  const abertosConsultados = []
  const cancelados = []
  const disparos = []
  const membros = [
    { id: 'a', fullName: 'Maria Souza', preferredName: null, mobile: '(19) 99999-0001', phone: null, igrejaNome: 'Sede' },
    { id: 'b', fullName: 'João Lima', preferredName: null, mobile: '19999990002', phone: null, igrejaNome: 'Sede' },
    { id: 'c', fullName: 'Sem Celular', preferredName: null, mobile: null, phone: '123', igrejaNome: 'Sede' },
  ]
  return {
    disparos, reservados, cancelados, abertosConsultados,
    deps: {
      lerConfig: async () => cfg,
      aniversariantes: async (_c, codigos) => { assert.deepEqual(codigos, [1205]); return membros },
      reservarDoDia: async (_c, data, ids) => { assert.equal(data, '2026-12-05'); const n = ids.filter((i) => !reservados.has(i)); n.forEach((i) => reservados.add(i)); return n },
      ligarDisparo: async () => {},
      liberarReservas: async (_c, _d, ids) => { ids.forEach((i) => reservados.delete(i)) },
      telefonesComEnvioOficialDesde: async () => jaHoje,
      automaticosAbertos: async (_c, antesDe) => { abertosConsultados.push(antesDe); return abertos },

      envio: {
        novoId: () => `d${disparos.length + 1}`,
        conexoes: { buscarConexaoDoCampo: async () => ({ phoneNumberId: 'p', tokenCifrado: 'x', status: 'conectado' }) },
        modelos: { buscar: async () => ({ id: 'm1', campoId: CAMPO, status: modeloStatus, nome: 'aniversario', idioma: 'pt_BR', categoria: 'MARKETING', variaveis: [{ posicao: 1, tipo: 'nome', exemplo: 'Maria' }, { posicao: 2, tipo: 'livre', exemplo: 'AD' }] }) },
        repo: {
          telefonesExcluidos: async () => new Set(excluidos),
          criarDisparoComEnvios: async (d, envios) => { if (falharCriar) throw new Error('pooler'); disparos.push({ d, envios }) },
          cancelar: async (id) => { cancelados.push(id); return true },
          recalcular: async () => {},
        },
      },
    },
  }
}

// desligado / antes da hora / modelo não aprovado
assert.equal((await prepararAniversariosDoDia(fake({ cfg: { campoId: CAMPO, ativo: false, modeloId: 'm1', hora: 9, igrejaIds: [], valores: {} } }).deps, CAMPO, agora10h)).motivo, 'desligado')
assert.equal((await prepararAniversariosDoDia(fake().deps, CAMPO, agora8h)).motivo, 'antes_da_hora')
assert.equal((await prepararAniversariosDoDia(fake({ modeloStatus: 'PENDING' }).deps, CAMPO, agora10h)).motivo, 'modelo_nao_aprovado')

// enfileira 2 (sem celular fica de fora); parâmetros: primeiro nome + texto livre
const f = fake()
const r1 = await prepararAniversariosDoDia(f.deps, CAMPO, agora10h)
assert.equal(r1.enfileirados, 2)
assert.equal(r1.pulados, 1)
assert.deepEqual(f.disparos[0].envios[0].parametros.body, ['Maria', 'AD Campinas'])
assert.equal(f.disparos[0].d.status, 'enviando')
// cron de novo no mesmo dia: ninguém entra duas vezes
const r2 = await prepararAniversariosDoDia(f.deps, CAMPO, new Date('2026-12-05T20:00:00Z'))
assert.equal(r2.enfileirados, 0)
assert.equal(f.disparos.length, 1)

// telefone que pediu SAIR fica de fora
const g = fake({ excluidos: ['5519999990002'] })
const r3 = await prepararAniversariosDoDia(g.deps, CAMPO, agora10h)
assert.equal(r3.enfileirados, 1)
// já recebeu mensagem oficial hoje (manual) → fica de fora
const h = fake({ jaHoje: ['19999990001'] })
assert.equal((await prepararAniversariosDoDia(h.deps, CAMPO, agora10h)).enfileirados, 1)
// data do modelo vem preenchida com o dia
const vd = fake()
vd.deps.envio.modelos.buscar = async () => ({ id: 'm1', campoId: CAMPO, status: 'APPROVED', nome: 'a', idioma: 'pt_BR', categoria: 'MARKETING', variaveis: [{ posicao: 1, tipo: 'data', exemplo: '01/01' }] })
await prepararAniversariosDoDia(vd.deps, CAMPO, agora10h)
assert.deepEqual(vd.disparos[0].envios[0].parametros.body, ['05/12'])
// disparo de ontem ainda aberto é cancelado (não manda atrasado); corte = 00:00 de hoje em SP (03:00 UTC)
const o = fake({ abertos: ['ontem'] })
await prepararAniversariosDoDia(o.deps, CAMPO, agora10h)
assert.deepEqual(o.cancelados, ['ontem'])
assert.equal(o.abertosConsultados[0].toISOString(), '2026-12-05T03:00:00.000Z')
// falha ao criar o disparo: reservas desfeitas, a próxima rodada tenta de novo
const fz = fake({ falharCriar: true })
await assert.rejects(prepararAniversariosDoDia(fz.deps, CAMPO, agora10h))
assert.equal(fz.reservados.size, 0)
console.log('teste-aniversario-automatico: ok')
