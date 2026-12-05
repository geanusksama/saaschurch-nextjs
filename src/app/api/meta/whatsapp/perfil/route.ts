import { NextRequest } from 'next/server'
import { withAuth } from '@/lib/auth'
import { exigirPermissao } from '@/lib/permissoes/servidor'
import * as conexaoRepo from '@/lib/meta/conexaoRepo'
import { gravarPerfil, lerEdicaoPerfil, lerPerfil } from '@/lib/meta/perfilComercial'
import { montarDependenciasPerfil } from '@/lib/meta/depsPerfil'
import { json, MSG_SEM_CAMPO, respostaDeErro } from '@/lib/meta/depsConexao'

export const dynamic = 'force-dynamic'

/** Perfil do WhatsApp do número oficial do campo, lido direto da Meta. */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'whatsapp_oficial.perfil.view')
    if (negado) return negado
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    try {
      const c = await conexaoRepo.buscarConexaoDoCampo(user.campoId)
      if (!c || c.status === 'desconectado') return json({ conectado: false })
      return json({ conectado: true, perfil: await lerPerfil(await montarDependenciasPerfil(), user.campoId) })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}

/** Grava na Meta só os campos enviados e devolve o perfil relido. */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'whatsapp_oficial.perfil.editar')
    if (negado) return negado
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    let corpo: unknown
    try {
      corpo = await req.json()
    } catch {
      return json({ error: 'Corpo da requisição inválido.' }, 400)
    }
    const l = lerEdicaoPerfil(corpo)
    if ('erros' in l) return json({ error: l.erros.join(' '), erros: l.erros }, 400)
    try {
      const deps = await montarDependenciasPerfil()
      await gravarPerfil(deps, user.campoId, l.edicao)
      return json({ ok: true, perfil: await lerPerfil(deps, user.campoId) })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}
