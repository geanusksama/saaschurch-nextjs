import { NextResponse } from 'next/server'
import { cifrar, decifrar } from './cifra'
import { criarGraph } from './graph'
import { trocarCodigo, registrarNumero, assinarWebhookDaConta, cancelarAssinaturaWebhook, lerStatusNumero, gerarPin } from './conexaoMeta'
import { lerConfigMeta, ErroConfigMeta } from './configMeta'
import { ErroServico, MSG_TOKEN_ILEGIVEL, type Dependencias } from './servicoConexao'
import * as repo from './conexaoRepo'
import { sincronizarInstanciaDoCampo } from './instanciaOficial'

/**
 * Fora de produção (ex.: next dev ligado ao banco de uma igreja), a chave de cifra local não é a
 * da VPS: não decifrar o token é esperado e NÃO pode marcar a conexão real como "erro"
 * (aconteceu em 05/12/2026 com Campinas). Em produção o comportamento é o de sempre.
 */
const repoDaConexao: Dependencias['repo'] = process.env.NODE_ENV === 'production'
  ? repo
  : { ...repo, marcarErro: async (campoId, msg) => { if (msg !== MSG_TOKEN_ILEGIVEL) await repo.marcarErro(campoId, msg) } }

export async function montarDependencias(): Promise<Dependencias> {
  const config = await lerConfigMeta()
  return {
    repo: repoDaConexao,
    graph: criarGraph({ versao: config.graphVersion }),
    config,
    sincronizarInstancia: sincronizarInstanciaDoCampo,
    cifra: { cifrar, decifrar },
    meta: { trocarCodigo, registrarNumero, assinarWebhookDaConta, cancelarAssinaturaWebhook, lerStatusNumero, gerarPin },
  }
}

export const SEM_CACHE = { 'Cache-Control': 'no-store' }
export const MSG_SEM_CAMPO = 'Selecione um campo antes de conectar o WhatsApp oficial.'

export function json(corpo: unknown, status = 200) {
  return NextResponse.json(corpo, { status, headers: SEM_CACHE })
}

export function respostaDeErro(e: unknown) {
  if (e instanceof ErroConfigMeta) {
    console.warn('[meta/whatsapp] configuração indisponível:', e.name)
    return json({ error: 'Conexão do WhatsApp oficial indisponível no momento.' }, 503)
  }
  if (e instanceof ErroServico) return json({ error: e.message }, e.status)
  console.error('[meta/whatsapp] erro inesperado:', (e as Error)?.name)
  return json({ error: 'Erro interno ao processar a conexão do WhatsApp oficial.' }, 500)
}
