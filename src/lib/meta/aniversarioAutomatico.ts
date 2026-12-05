/**
 * Parabéns automático pelo número oficial (spec 2026-12-05 §3.4 e §9.1).
 * Uma vez por dia, a partir da hora configurada (horário de São Paulo), monta a lista dos
 * aniversariantes ATIVO com celular válido, fora da lista de exclusão (SAIR), e cria um
 * disparo na fila oficial (meta_whatsapp_disparos) — o cron meta-envio envia, respeitando
 * limite diário, qualidade e "nunca reenviar". O registro diário (campo, membro, data) com
 * chave única garante que ninguém entra duas vezes no mesmo dia, mesmo com o cron repetindo.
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
  ligarDisparo(campoId: string, data: string, membroIds: string[], disparoId: string): Promise<void>
  envio: Pick<DepsEnvio, 'repo' | 'modelos' | 'conexoes' | 'novoId'>
}

export type ResultadoAniversario = { enfileirados: number; pulados: number; motivo?: 'desligado' | 'antes_da_hora' | 'sem_conexao' | 'modelo_nao_aprovado' | 'ninguem_hoje'; disparoId?: string }

/** Hora (0-23) atual em São Paulo. */
export function horaEmSaoPaulo(agora: Date): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora))
}

function variaveisDoModelo(v: unknown): VariavelModelo[] {
  return Array.isArray(v) ? (v as VariavelModelo[]).filter((x) => x && typeof x.posicao === 'number' && typeof x.tipo === 'string') : []
}

export async function prepararAniversariosDoDia(deps: DepsAniversario, campoId: string, agora: Date): Promise<ResultadoAniversario> {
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
  const publico = montarPublico({ membros, interessados: [] }, excluidos)
  const pulados = membros.length - publico.contatos.length
  if (!publico.contatos.length) return { enfileirados: 0, pulados, motivo: 'ninguem_hoje' }

  const novos = new Set(await deps.reservarDoDia(campoId, data, publico.contatos.map((c) => c.refId)))
  const contatos = publico.contatos.filter((c) => novos.has(c.refId))
  if (!contatos.length) return { enfileirados: 0, pulados, motivo: 'ninguem_hoje' }

  const variaveis = variaveisDoModelo(modelo.variaveis)
  const id = deps.envio.novoId()
  const envios: NovoEnvio[] = contatos.map((c) => {
    const par = montarParametros(variaveis, c, cfg.valores)
    const parametros: Parametros = { body: par.body.map(sanearParametro) }
    if (par.header) parametros.header = par.header.map(sanearParametro)
    return { disparoId: id, campoId, origem: c.origem, refId: c.refId, nome: c.nome, telefone: c.telefone, parametros }
  })
  await deps.envio.repo.criarDisparoComEnvios({
    id, campoId, modeloId: modelo.id, modeloNome: modelo.nome, idioma: modelo.idioma, categoria: modelo.categoria,
    nome: `Parabéns automático ${data.slice(8, 10)}/${data.slice(5, 7)}`,
    filtros: { membros: { igrejaIds: cfg.igrejaIds, situacoes: ['ATIVO'], titulos: [], mesAniversario: null }, interessados: null },
    valores: cfg.valores, status: 'enviando', agendadoPara: null, total: envios.length, criadoPor: null,
  }, envios)
  await deps.ligarDisparo(campoId, data, contatos.map((c) => c.refId), id)
  return { enfileirados: envios.length, pulados, disparoId: id }
}
