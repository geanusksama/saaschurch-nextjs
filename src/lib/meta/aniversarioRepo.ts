/** Banco do parabéns automático (tabelas meta_aniversario_config / meta_aniversario_envio). */
import { Prisma } from '@prisma/client'
import { prisma } from '../prisma'
import type { ConfigAniversario } from './aniversarioAutomatico'
import type { LinhaMembro } from './servicoEnvio'

type LinhaConfig = { campo_id: string; ativo: boolean; modelo_id: string | null; hora: number; igreja_ids: string[]; valores: unknown }

function paraConfig(l: LinhaConfig): ConfigAniversario {
  const v = (l.valores && typeof l.valores === 'object' ? l.valores : {}) as Record<string, unknown>
  return {
    campoId: l.campo_id, ativo: l.ativo, modeloId: l.modelo_id, hora: Number(l.hora), igrejaIds: l.igreja_ids ?? [],
    valores: { ...(typeof v.data === 'string' ? { data: v.data } : {}), ...(typeof v.livre === 'string' ? { livre: v.livre } : {}) },
  }
}

export async function lerConfig(campoId: string): Promise<ConfigAniversario | null> {
  const r = await prisma.$queryRaw<LinhaConfig[]>`
    SELECT campo_id::text, ativo, modelo_id::text, hora, igreja_ids::text[] AS igreja_ids, valores
    FROM meta_aniversario_config WHERE campo_id = ${campoId}::uuid`
  return r[0] ? paraConfig(r[0]) : null
}

export async function gravarConfig(c: ConfigAniversario, userId: string | null): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO meta_aniversario_config (campo_id, ativo, modelo_id, hora, igreja_ids, valores, atualizado_por, atualizado_em)
    VALUES (${c.campoId}::uuid, ${c.ativo}, ${c.modeloId}::uuid, ${c.hora}, ${c.igrejaIds}::uuid[], ${JSON.stringify(c.valores)}::jsonb, ${userId}::uuid, now())
    ON CONFLICT (campo_id) DO UPDATE SET ativo = EXCLUDED.ativo, modelo_id = EXCLUDED.modelo_id, hora = EXCLUDED.hora,
      igreja_ids = EXCLUDED.igreja_ids, valores = EXCLUDED.valores, atualizado_por = EXCLUDED.atualizado_por, atualizado_em = now()`
}

export async function camposComAniversarioAtivo(): Promise<string[]> {
  const r = await prisma.$queryRaw<Array<{ campo_id: string }>>`SELECT campo_id::text FROM meta_aniversario_config WHERE ativo AND modelo_id IS NOT NULL`
  return r.map((x) => x.campo_id)
}

/** Membros ATIVO do campo com aniversário em `codigos` (MMDD), com algum telefone. Igrejas vazias = todas. */
export async function aniversariantes(campoId: string, codigos: number[], igrejaIds: string[]): Promise<LinhaMembro[]> {
  if (!codigos.length) return []
  const igrejas = igrejaIds.length ? Prisma.sql`AND m.church_id = ANY(${igrejaIds}::uuid[])` : Prisma.empty
  return prisma.$queryRaw<LinhaMembro[]>`
    SELECT m.id::text AS "id", m.full_name AS "fullName", m.preferred_name AS "preferredName",
           m.mobile AS "mobile", m.phone AS "phone", ch.name AS "igrejaNome"
    FROM members m
    JOIN churches ch ON ch.id = m.church_id
    JOIN regionais r ON r.id = ch.regional_id
    WHERE r.campo_id = ${campoId}::uuid AND m.deleted_at IS NULL AND ch.deleted_at IS NULL
      AND m.membership_status = 'ATIVO' AND m.birth_date IS NOT NULL
      AND (m.mobile IS NOT NULL OR m.phone IS NOT NULL)
      AND (EXTRACT(MONTH FROM m.birth_date)::int * 100 + EXTRACT(DAY FROM m.birth_date)::int) = ANY(${codigos}::int[])
      ${igrejas}
    ORDER BY m.full_name, m.id
    LIMIT 5000`
}

export async function reservarDoDia(campoId: string, data: string, membroIds: string[]): Promise<string[]> {
  if (!membroIds.length) return []
  const r = await prisma.$queryRaw<Array<{ membro_id: string }>>`
    INSERT INTO meta_aniversario_envio (campo_id, membro_id, data)
    SELECT ${campoId}::uuid, x, ${data}::date FROM unnest(${membroIds}::uuid[]) AS x
    ON CONFLICT DO NOTHING
    RETURNING membro_id::text`
  return r.map((x) => x.membro_id)
}

export async function ligarDisparo(campoId: string, data: string, membroIds: string[], disparoId: string): Promise<void> {
  if (!membroIds.length) return
  await prisma.$executeRaw`
    UPDATE meta_aniversario_envio SET disparo_id = ${disparoId}::uuid
    WHERE campo_id = ${campoId}::uuid AND data = ${data}::date AND membro_id = ANY(${membroIds}::uuid[])`
}

/** Quantos já entraram no parabéns automático em cada dia do mês (para a tela). */
export async function enviadosNoMes(campoId: string, de: string, ate: string): Promise<number> {
  const r = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT count(*) AS n FROM meta_aniversario_envio WHERE campo_id = ${campoId}::uuid AND data BETWEEN ${de}::date AND ${ate}::date`
  return Number(r[0]?.n ?? 0)
}

export async function liberarReservas(campoId: string, data: string, membroIds: string[]): Promise<void> {
  if (!membroIds.length) return
  await prisma.$executeRaw`
    DELETE FROM meta_aniversario_envio
    WHERE campo_id = ${campoId}::uuid AND data = ${data}::date AND disparo_id IS NULL AND membro_id = ANY(${membroIds}::uuid[])`
}

/** Telefones que já receberam mensagem oficial desde `desde`: fila oficial e campanhas pela instância oficial do campo. */
export async function telefonesComEnvioOficialDesde(campoId: string, desde: Date): Promise<string[]> {
  const r = await prisma.$queryRaw<Array<{ telefone: string }>>`
    SELECT e.telefone FROM meta_whatsapp_envios e
    WHERE e.campo_id = ${campoId}::uuid AND e.enviado_em >= ${desde}
    UNION
    SELECT cr.phone FROM whatsapp_campaign_recipients cr
    JOIN whatsapp_instances wi ON wi.id = cr.instance_id
    WHERE wi.provider = 'meta' AND wi.campo_id = ${campoId}::uuid AND cr.sent_at >= ${desde} AND cr.phone IS NOT NULL`
  return r.map((x) => x.telefone)
}

/** Disparos automáticos de parabéns ainda abertos (antes de `antesDe`, ou todos). */
export async function automaticosAbertos(campoId: string, antesDe: Date | null): Promise<string[]> {
  const corte = antesDe ? Prisma.sql`AND criado_em < ${antesDe}` : Prisma.empty
  const r = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id::text FROM meta_whatsapp_disparos
    WHERE campo_id = ${campoId}::uuid AND nome LIKE 'Parabéns automático%'
      AND status IN ('enviando', 'aguardando_limite', 'agendado', 'pausado') ${corte}`
  return r.map((x) => x.id)
}

/** Disparo automático de hoje (para a tela): situação e contadores. */
export async function disparoAutomaticoDesde(campoId: string, desde: Date): Promise<{ id: string; status: string; total: number; enviados: number; entregues: number; falhos: number; motivo: string | null } | null> {
  const r = await prisma.$queryRaw<Array<{ id: string; status: string; total: number; enviados: number; entregues: number; falhos: number; motivo: string | null }>>`
    SELECT id::text, status, total, enviados, entregues, falhos, motivo FROM meta_whatsapp_disparos
    WHERE campo_id = ${campoId}::uuid AND nome LIKE 'Parabéns automático%' AND criado_em >= ${desde}
    ORDER BY criado_em DESC LIMIT 1`
  return r[0] ?? null
}
