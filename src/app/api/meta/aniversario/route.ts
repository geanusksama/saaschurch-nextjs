import { NextRequest } from 'next/server'
import { withAuth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { exigirPermissao } from '@/lib/permissoes/servidor'
import { json, MSG_SEM_CAMPO, respostaDeErro } from '@/lib/meta/depsConexao'
import * as aniversarioRepo from '@/lib/meta/aniversarioRepo'
import * as modelosRepo from '@/lib/meta/modelosRepo'
import * as conexoes from '@/lib/meta/conexaoRepo'
import { diasDeAniversario, hojeEmSaoPaulo } from '@/lib/aniversario'
import { normalizarTelefoneBR } from '@/lib/meta/envio'
import { fecharAutomaticos, inicioDoDiaSaoPaulo, type ConfigAniversario } from '@/lib/meta/aniversarioAutomatico'
import { montarDependenciasEnvio } from '@/lib/meta/depsEnvio'
import { isRestrictedToOwnChurch } from '@/lib/helpers'

/**
 * Comunicação → Gestão → Disparos → Aniversariantes (parabéns automático pelo número oficial).
 * GET: configuração, modelos aprovados, igrejas do campo, quem recebe hoje e quantos no mês.
 * PUT: grava a configuração (só modelo aprovado do campo, igrejas do campo, hora 0-23).
 *      Ligar e desligar têm chaves próprias; desligar cancela o envio automático em aberto.
 * DELETE: cancela o envio automático em aberto (o de hoje) sem mexer na configuração.
 * Envio pago do campo inteiro: só quem pode criar disparo oficial (admin), nunca usuário restrito à igreja.
 */
export const dynamic = 'force-dynamic'

const PERM_VER = 'pastoral_visits.pastoral_hub.aniversariantes'
const PERM_CONFIGURAR = 'pastoral_visits.pastoral_aniversariantes.configurar'
const PERM_LIGAR = 'pastoral_visits.pastoral_aniversariantes.ligar'
const PERM_DESLIGAR = 'pastoral_visits.pastoral_aniversariantes.desligar'
const MSG_IGREJA = 'O parabéns automático é configurado pela administração do campo.'

async function cancelarAbertos(campoId: string): Promise<number> {
  return fecharAutomaticos({ ...aniversarioRepo, envio: await montarDependenciasEnvio() }, campoId, null)
}

async function igrejasDoCampo(campoId: string): Promise<Array<{ id: string; nome: string }>> {
  return prisma.$queryRaw<Array<{ id: string; nome: string }>>`
    SELECT ch.id::text AS id, ch.name AS nome FROM churches ch JOIN regionais r ON r.id = ch.regional_id
    WHERE r.campo_id = ${campoId}::uuid AND ch.deleted_at IS NULL ORDER BY ch.name`
}

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, PERM_VER)
    if (negado) return negado
    if (isRestrictedToOwnChurch(user)) return json({ error: MSG_IGREJA }, 403)
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    try {
      const campoId = user.campoId
      const conexao = await conexoes.buscarConexaoDoCampo(campoId)
      const conectado = !!conexao && conexao.status !== 'desconectado'
      const cfg: ConfigAniversario = (await aniversarioRepo.lerConfig(campoId)) ?? { campoId, ativo: false, modeloId: null, hora: 9, igrejaIds: [], valores: {} }
      const modelos = conectado
        ? (await modelosRepo.listar(campoId)).filter((m) => m.status === 'APPROVED').map((m) => ({ id: m.id, nome: m.nome, categoria: m.categoria, variaveis: m.variaveis }))
        : []
      const hoje = hojeEmSaoPaulo()
      const codigos = diasDeAniversario('hoje', hoje).map((d) => d.mes * 100 + d.dia)
      const lista = await aniversarioRepo.aniversariantes(campoId, codigos, cfg.igrejaIds)
      const pessoas = lista.map((m) => ({ id: m.id, nome: m.preferredName?.trim() || m.fullName, igreja: m.igrejaNome, celular: [m.mobile, m.phone].map((t) => normalizarTelefoneBR(t)).find(Boolean) ?? null }))
      const iso = hoje.toISOString().slice(0, 10)
      const fimMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
      const noMes = await aniversarioRepo.enviadosNoMes(campoId, `${iso.slice(0, 8)}01`, fimMes)
      const disparoHoje = await aniversarioRepo.disparoAutomaticoDesde(campoId, inicioDoDiaSaoPaulo(new Date()))
      return json({ config: cfg, conectado, modelos, igrejas: await igrejasDoCampo(campoId), hoje: { data: iso, pessoas }, enviadosNoMes: noMes, disparoHoje })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}

export async function PUT(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, PERM_CONFIGURAR)
    if (negado) return negado
    if (isRestrictedToOwnChurch(user)) return json({ error: MSG_IGREJA }, 403)
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    let b: Record<string, unknown>
    try {
      b = (await req.json()) as Record<string, unknown>
    } catch {
      return json({ error: 'Corpo da requisição inválido.' }, 400)
    }
    try {
      const campoId = user.campoId
      const erros: string[] = []
      const ativo = b.ativo === true
      const antes = (await aniversarioRepo.lerConfig(campoId))?.ativo === true
      if (ativo && !antes) { const n = await exigirPermissao(user, PERM_LIGAR); if (n) return n }
      if (!ativo && antes) { const n = await exigirPermissao(user, PERM_DESLIGAR); if (n) return n }
      const hora = Number(b.hora)
      if (!Number.isInteger(hora) || hora < 0 || hora > 23) erros.push('Escolha uma hora de 0 a 23.')
      const modeloId = typeof b.modeloId === 'string' && b.modeloId ? b.modeloId : null
      const v = (b.valores && typeof b.valores === 'object' ? b.valores : {}) as Record<string, unknown>
      const livre = typeof v.livre === 'string' ? v.livre.trim().slice(0, 200) : ''
      const igrejaIds = Array.isArray(b.igrejaIds) ? [...new Set(b.igrejaIds.filter((x): x is string => typeof x === 'string'))] : []
      const doCampo = new Set((await igrejasDoCampo(campoId)).map((i) => i.id))
      if (igrejaIds.some((id) => !doCampo.has(id))) erros.push('Há igreja que não é deste campo.')
      if (modeloId) {
        const m = await modelosRepo.buscar(campoId, modeloId)
        if (!m || m.campoId !== campoId) erros.push('Modelo não encontrado.')
        else if (m.status !== 'APPROVED') erros.push('Escolha um modelo já aprovado pela Meta.')
        else if (Array.isArray(m.variaveis) && (m.variaveis as Array<{ tipo?: string; posicao?: number }>).some((x) => x?.tipo === 'livre' && x.posicao !== 0) && !livre) {
          erros.push('Preencha o texto que vai no lugar da variável livre do modelo (ex.: nome da igreja).')
        }
      }
      if (ativo && !modeloId) erros.push('Escolha o modelo antes de ligar.')
      if (ativo) {
        const c = await conexoes.buscarConexaoDoCampo(campoId)
        if (!c || c.status === 'desconectado') erros.push('Conecte o número oficial antes de ligar.')
      }
      if (erros.length) return json({ error: erros.join(' '), erros }, 400)
      const cfg: ConfigAniversario = { campoId, ativo, modeloId, hora, igrejaIds, valores: livre ? { livre } : {} }
      await aniversarioRepo.gravarConfig(cfg, user.id)
      // desligou: o envio de hoje que ainda está na fila para também
      const cancelados = !ativo && antes ? await cancelarAbertos(campoId) : 0
      return json({ config: cfg, cancelados })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}

export async function DELETE(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, PERM_DESLIGAR)
    if (negado) return negado
    if (isRestrictedToOwnChurch(user)) return json({ error: MSG_IGREJA }, 403)
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    try {
      return json({ cancelados: await cancelarAbertos(user.campoId) })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}
