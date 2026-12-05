/**
 * Parabéns automático pelo número oficial (spec 2026-12-05 §3.4 e §9.1).
 * Uma vez por dia, a partir da hora configurada (horário de São Paulo), monta a lista dos
 * aniversariantes ATIVO com celular válido, fora da lista de exclusão (SAIR), e cria um
 * disparo na fila oficial (meta_whatsapp_disparos) — o cron meta-envio envia, respeitando
 * limite diário, qualidade e "nunca reenviar". O registro diário (campo, membro, data) com
 * chave única garante que ninguém entra duas vezes no mesmo dia, mesmo com o cron repetindo.
 * Quem já recebeu qualquer mensagem oficial hoje (outro parabéns, envio manual) fica de fora.
 * Quem não saiu no dia (limite do número) NÃO sai no dia seguinte: ao virar o dia o disparo
 * automático anterior é cancelado (revisão de 05/12/2026).
 * Respostas caem no número oficial e o agente de IA atende (recepção da instância oficial).
 */
import { diasDeAniversario, hojeEmSaoPaulo } from '../aniversario.ts'
import { montarParametros, normalizarTelefoneBR } from './envio.ts'
import { montarPublico, sanearParametro, type DepsEnvio, type LinhaMembro, type NovoEnvio, type Parametros } from './servicoEnvio.ts'
import type { VariavelModelo } from './modelos.ts'

export type ConfigAniversario = {
  campoId: string
  ativo: boolean
  modeloId: string | null
  hora: number
  igrejaIds: string[]
  valores: { data?: string; livre?: string }
}

export type DepsAniversario = {
  lerConfig(campoId: string): Promise<ConfigAniversario | null>
  /** Membros ATIVO do campo (das igrejas escolhidas; vazio = todas) com aniversário em `codigos` (MMDD) e algum telefone. */
  aniversariantes(campoId: string, codigos: number[], igrejaIds: string[]): Promise<LinhaMembro[]>
  /** INSERT ... ON CONFLICT DO NOTHING; devolve só os membros que entraram agora. */
  reservarDoDia(campoId: string, data: string, membroIds: string[]): Promise<string[]>
  /** Desfaz reservas sem disparo (a criação do disparo falhou): a próxima rodada tenta de novo. */
  liberarReservas(campoId: string, data: string, membroIds: string[]): Promise<void>
  ligarDisparo(campoId: string, data: string, membroIds: string[], disparoId: string): Promise<void>
  /** Telefones (crus) que já receberam mensagem oficial desde `desde` (fila oficial e campanhas pela instância oficial). */
  telefonesComEnvioOficialDesde(campoId: string, desde: Date): Promise<string[]>
  /** Disparos automáticos de parabéns ainda abertos criados antes de `antesDe` (todos, se null). */
  automaticosAbertos(campoId: string, antesDe: Date | null): Promise<string[]>
  envio: Pick<DepsEnvio, 'repo' | 'modelos' | 'conexoes' | 'novoId'>
}

export const PREFIXO_AUTOMATICO = 'Parabéns automático'

export type ResultadoAniversario = { enfileirados: number; pulados: number; motivo?: 'desligado' | 'antes_da_hora' | 'sem_conexao' | 'modelo_nao_aprovado' | 'ninguem_hoje'; disparoId?: string }

/** Hora (0-23) atual em São Paulo. */
export function horaEmSaoPaulo(agora: Date): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora))
}

function variaveisDoModelo(v: unknown): VariavelModelo[] {
  return Array.isArray(v) ? (v as VariavelModelo[]).filter((x) => x && typeof x.posicao === 'number' && typeof x.tipo === 'string') : []
}

/** Início (UTC) do dia civil de São Paulo que contém `agora` (São Paulo = UTC-3, sem horário de verão). */
export function inicioDoDiaSaoPaulo(agora: Date): Date {
  return new Date(hojeEmSaoPaulo(agora).getTime() + 3 * 3_600_000)
}

/** Cancela os disparos automáticos abertos (pendentes viram "ignorado"). antesDe=null ⇒ todos (ao desligar). */
export async function fecharAutomaticos(deps: DepsAniversario, campoId: string, antesDe: Date | null): Promise<number> {
  let n = 0
  for (const id of await deps.automaticosAbertos(campoId, antesDe)) {
    if (await deps.envio.repo.cancelar(id, ['enviando', 'aguardando_limite', 'agendado', 'pausado'])) {
      await deps.envio.repo.recalcular(id)
      n++
    }
  }
  return n
}

export async function prepararAniversariosDoDia(deps: DepsAniversario, campoId: string, agora: Date): Promise<ResultadoAniversario> {
  // o que não saiu ontem (limite do número) não vira parabéns atrasado
  await fecharAutomaticos(deps, campoId, inicioDoDiaSaoPaulo(agora))
  const cfg = await deps.lerConfig(campoId)
  if (!cfg?.ativo || !cfg.modeloId) return { enfileirados: 0, pulados: 0, motivo: 'desligado' }
  if (horaEmSaoPaulo(agora) < cfg.hora) return { enfileirados: 0, pulados: 0, motivo: 'antes_da_hora' }
  const conexao = await deps.envio.conexoes.buscarConexaoDoCampo(campoId)
  if (!conexao || conexao.status === 'desconectado') return { enfileirados: 0, pulados: 0, motivo: 'sem_conexao' }
  const modelo = await deps.envio.modelos.buscar(campoId, cfg.modeloId)
  if (!modelo || modelo.campoId !== campoId || modelo.status !== 'APPROVED') return { enfileirados: 0, pulados: 0, motivo: 'modelo_nao_aprovado' }

  const hoje = hojeEmSaoPaulo(agora)
  const data = hoje.toISOString().slice(0, 10)
  const codigos = diasDeAniversario('hoje', hoje).map((d) => d.mes * 100 + d.dia)
  const membros = await deps.aniversariantes(campoId, codigos, cfg.igrejaIds)
  const fones = [...new Set(membros.flatMap((m) => [m.mobile, m.phone]).map((t) => normalizarTelefoneBR(t)).filter((t): t is string => !!t))]
  const excluidos = await deps.envio.repo.telefonesExcluidos(campoId, fones)
  // já recebeu mensagem oficial hoje (parabéns manual, outro envio, mesmo celular de outro membro)
  for (const t of await deps.telefonesComEnvioOficialDesde(campoId, inicioDoDiaSaoPaulo(agora))) {
    const n = normalizarTelefoneBR(t)
    if (n) excluidos.add(n)
  }
  const publico = montarPublico({ membros, interessados: [] }, excluidos)
  const pulados = membros.length - publico.contatos.length
  if (!publico.contatos.length) return { enfileirados: 0, pulados, motivo: 'ninguem_hoje' }

  const novos = new Set(await deps.reservarDoDia(campoId, data, publico.contatos.map((c) => c.refId)))
  const contatos = publico.contatos.filter((c) => novos.has(c.refId))
  if (!contatos.length) return { enfileirados: 0, pulados, motivo: 'ninguem_hoje' }

  const variaveis = variaveisDoModelo(modelo.variaveis)
  const id = deps.envio.novoId()
  // variável do tipo data: a data de hoje (a configuração não guarda data)
  const valores = { ...cfg.valores, data: cfg.valores.data || `${data.slice(8, 10)}/${data.slice(5, 7)}` }
  const envios: NovoEnvio[] = contatos.map((c) => {
    const par = montarParametros(variaveis, c, valores)
    const parametros: Parametros = { body: par.body.map(sanearParametro) }
    if (par.header) parametros.header = par.header.map(sanearParametro)
    return { disparoId: id, campoId, origem: c.origem, refId: c.refId, nome: c.nome, telefone: c.telefone, parametros }
  })
  try {
    await deps.envio.repo.criarDisparoComEnvios({
      id, campoId, modeloId: modelo.id, modeloNome: modelo.nome, idioma: modelo.idioma, categoria: modelo.categoria,
      nome: `${PREFIXO_AUTOMATICO} ${data.slice(8, 10)}/${data.slice(5, 7)}`,
      filtros: { membros: { igrejaIds: cfg.igrejaIds, situacoes: ['ATIVO'], titulos: [], mesAniversario: null }, interessados: null },
      valores, status: 'enviando', agendadoPara: null, total: envios.length, criadoPor: null,
    }, envios)
  } catch (e) {
    // sem disparo, a reserva não pode ficar: senão a pessoa perde o parabéns do dia
    await deps.liberarReservas(campoId, data, contatos.map((c) => c.refId))
    throw e
  }
  await deps.ligarDisparo(campoId, data, contatos.map((c) => c.refId), id)
  return { enfileirados: envios.length, pulados, disparoId: id }
}
