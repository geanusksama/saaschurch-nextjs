import { NextRequest } from 'next/server'
import { withAuth } from '@/lib/auth'
import { exigirPermissao } from '@/lib/permissoes/servidor'
import { LIMITES_PERFIL, lerPerfil, trocarFoto, validarFoto } from '@/lib/meta/perfilComercial'
import { montarDependenciasPerfil } from '@/lib/meta/depsPerfil'
import { json, MSG_SEM_CAMPO, respostaDeErro } from '@/lib/meta/depsConexao'

export const dynamic = 'force-dynamic'

/** Troca a foto do perfil do WhatsApp (multipart, campo "foto"). */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'whatsapp_oficial.perfil.editar')
    if (negado) return negado
    if (!user.campoId) return json({ error: MSG_SEM_CAMPO }, 400)
    const tamanhoDeclarado = Number(req.headers.get('content-length') ?? 0)
    if (tamanhoDeclarado > LIMITES_PERFIL.fotoBytes + 64 * 1024) return json({ error: 'A foto pode ter no máximo 5 MB.' }, 413)
    let arquivo: File | null = null
    try {
      const f = (await req.formData()).get('foto')
      arquivo = f instanceof File ? f : null
    } catch {
      return json({ error: 'Envie a foto no campo "foto".' }, 400)
    }
    if (!arquivo) return json({ error: 'Envie a foto no campo "foto".' }, 400)
    const erro = validarFoto({ tipo: arquivo.type, tamanho: arquivo.size })
    if (erro) return json({ error: erro }, 400)
    try {
      const deps = await montarDependenciasPerfil()
      await trocarFoto(deps, user.campoId, {
        nome: arquivo.name,
        tipo: arquivo.type,
        bytes: new Uint8Array(await arquivo.arrayBuffer()),
      })
      return json({ ok: true, perfil: await lerPerfil(deps, user.campoId) })
    } catch (e) {
      return respostaDeErro(e)
    }
  })
}
