import { decifrar } from './cifra'
import { criarGraph } from './graph'
import { lerConfigMeta } from './configMeta'
import * as conexoes from './conexaoRepo'
import { criarSubidaBinaria, type DepsPerfil } from './perfilComercial'

/** Dependências reais do perfil do WhatsApp (banco, Graph da versão configurada, chave de cifra). */
export async function montarDependenciasPerfil(): Promise<DepsPerfil> {
  const config = await lerConfigMeta()
  return {
    conexoes,
    graph: criarGraph({ versao: config.graphVersion }),
    chave: config.chaveCifra,
    cifra: { decifrar },
    appId: config.appId,
    subirBinario: criarSubidaBinaria({ versao: config.graphVersion }),
  }
}
