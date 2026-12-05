import { NextRequest } from 'next/server'
import { withAuth } from '@/lib/auth'
import { exigirPermissao } from '@/lib/permissoes/servidor'
import * as conexaoRepo from '@/lib/meta/conexaoRepo'
import { lerProntidao } from '@/lib/meta/perfilComercial'
import { montarDependenciasPerfil } from '@/lib/meta/depsPerfil'
import { json, MSG_SEM_CAMPO, respostaDeErro } from '@/lib/meta/depsConexao'

export const dynamic = 'force-dynamic'

/** Situação do nome de exibição e da forma de pagamento (checklist da Visão geral). Só leitura. */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'whatsapp_oficial.view')
    if (negado) return negado
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    try {
      const c = await conexaoRepo.buscarConexaoDoCampo(user.campoId)
      if (!c || c.status === 'desconectado') return json({ conectado: false })
      return json(await lerProntidao(await montarDependenciasPerfil(), user.campoId))
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}
