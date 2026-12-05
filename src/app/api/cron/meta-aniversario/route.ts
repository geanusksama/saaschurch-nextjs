import { NextRequest, NextResponse } from 'next/server'
import { ErroConfigMeta } from '@/lib/meta/configMeta'
import { montarDependenciasEnvio } from '@/lib/meta/depsEnvio'
import { prepararAniversariosDoDia } from '@/lib/meta/aniversarioAutomatico'
import * as aniversarioRepo from '@/lib/meta/aniversarioRepo'

/**
 * GET /api/cron/meta-aniversario
 *
 * Parabéns automático pelo número oficial (a cada 15 min). Para cada campo com a configuração
 * ligada, a partir da hora escolhida, cria UM disparo por dia com os aniversariantes ATIVO;
 * quem envia é o cron meta-envio. Repetir no mesmo dia não manda de novo (chave única).
 * Proteção: CRON_SECRET (`Authorization: Bearer` ou `x-cron-secret`).
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')
  const cronHeader = req.headers.get('x-cron-secret')
  const autorizado = !!secret && (authHeader === `Bearer ${secret}` || cronHeader === secret)
  if (!autorizado) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const campos = await aniversarioRepo.camposComAniversarioAtivo()
    if (!campos.length) return NextResponse.json({ ok: true, campos: 0 })
    let envio: Awaited<ReturnType<typeof montarDependenciasEnvio>>
    try {
      envio = await montarDependenciasEnvio()
    } catch (e) {
      if (e instanceof ErroConfigMeta) return NextResponse.json({ ok: false, motivo: 'configuração ausente' })
      throw e
    }
    const deps = { ...aniversarioRepo, envio }
    const agora = new Date()
    const resultados = []
    for (const campoId of campos) {
      try {
        const r = await prepararAniversariosDoDia(deps, campoId, agora)
        resultados.push({ enfileirados: r.enfileirados, motivo: r.motivo ?? null })
      } catch (e) {
        console.warn('[cron/meta-aniversario] campo falhou:', (e as Error)?.name)
        resultados.push({ enfileirados: 0, motivo: 'erro' })
      }
    }
    return NextResponse.json({ ok: true, campos: campos.length, enfileirados: resultados.reduce((n, r) => n + r.enfileirados, 0), resultados })
  } catch (e) {
    if ((e as { code?: string })?.code === 'P2021' || /meta_aniversario/.test(String((e as Error)?.message))) {
      console.warn('[cron/meta-aniversario] tabela ausente')
      return NextResponse.json({ ok: false, motivo: 'tabela ausente' })
    }
    console.error('[cron/meta-aniversario] falhou:', (e as Error)?.name)
    return NextResponse.json({ ok: false, error: 'falha no parabéns automático' }, { status: 500 })
  }
}
