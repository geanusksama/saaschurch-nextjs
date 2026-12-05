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
import type { ConfigAniversario } from '@/lib/meta/aniversarioAutomatico'

/**
 * Comunicação → Gestão → Disparos → Aniversariantes (parabéns automático pelo número oficial).
 * GET: configuração, modelos aprovados, igrejas do campo, quem recebe hoje e quantos no mês.
 * PUT: grava a configuração (só modelo aprovado do campo, igrejas do campo, hora 0-23).
 */
export const dynamic = 'force-dynamic'

const PERM_VER = 'pastoral_visits.pastoral_hub.aniversariantes'
const PERM_CONFIGURAR = 'pastoral_visits.pastoral_aniversariantes.configurar'

async function igrejasDoCampo(campoId: string): Promise<Array<{ id: string; nome: string }>> {
  return prisma.$queryRaw<Array<{ id: string; nome: string }>>`
    SELECT ch.id::text AS id, ch.name AS nome FROM churches ch JOIN regionais r ON r.id = ch.regional_id
    WHERE r.campo_id = ${campoId}::uuid AND ch.deleted_at IS NULL ORDER BY ch.name`
}

export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, PERM_VER)
    if (negado) return negado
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
      return json({ config: cfg, conectado, modelos, igrejas: await igrejasDoCampo(campoId), hoje: { data: iso, pessoas }, enviadosNoMes: noMes })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}

export async function PUT(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, PERM_CONFIGURAR)
    if (negado) return negado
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
        else if (Array.isArray(m.variaveis) && (m.variaveis as Array<{ tipo?: string }>).some((x) => x?.tipo === 'livre') && !livre) {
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
      return json({ config: cfg })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}
