/**
 * Teste do perfil do WhatsApp e do checklist "Pronto para enviar" (Graph falsa, sem rede).
 * Uso: npx tsx scripts/teste-perfil-comercial.mjs
 */
import assert from 'node:assert/strict'
const m = await import('../src/lib/meta/perfilComercial.ts')
const { validarPerfil, lerEdicaoPerfil, normalizarPerfilDaMeta, lerPerfil, gravarPerfil, trocarFoto, lerProntidao, montarChecklist, nomeAprovado, criarSubidaBinaria, validarFoto } = m

// ── validação (limites da doc) ──
assert.deepEqual(validarPerfil({ about: 'Igreja Assembleia de Deus' }), [])
assert.equal(validarPerfil({ about: '   ' }).length, 1)
assert.equal(validarPerfil({ about: 'a'.repeat(139) }).length, 0)
assert.equal(validarPerfil({ about: 'a'.repeat(140) }).length, 1)
assert.equal(validarPerfil({ description: 'a'.repeat(513) }).length, 1)
assert.equal(validarPerfil({ address: 'a'.repeat(257) }).length, 1)
assert.equal(validarPerfil({ email: 'secretaria@igreja.org.br' }).length, 0)
assert.equal(validarPerfil({ email: 'sem-arroba' }).length, 1)
assert.equal(validarPerfil({ email: '' }).length, 0)
assert.equal(validarPerfil({ websites: ['https://a.org', 'https://b.org'] }).length, 0)
assert.equal(validarPerfil({ websites: ['https://a.org', 'https://b.org', 'https://c.org'] }).length, 1)
assert.equal(validarPerfil({ websites: ['www.igreja.org'] }).length, 1)
assert.equal(validarPerfil({ vertical: 'NONPROFIT' }).length, 0)
assert.equal(validarPerfil({ vertical: '' }).length, 0)
assert.equal(validarPerfil({ vertical: 'IGREJA' }).length, 1)

const ed = lerEdicaoPerfil({ about: '  Olá  ', websites: [' https://a.org ', ''], lixo: 1 })
assert.deepEqual(ed, { edicao: { about: 'Olá', websites: ['https://a.org'] } })
assert.ok('erros' in lerEdicaoPerfil({}))
assert.ok('erros' in lerEdicaoPerfil({ about: 3 }))
assert.ok('erros' in lerEdicaoPerfil(null))

const n = normalizarPerfilDaMeta({ data: [{ about: 'A', email: 'e@x.com', websites: ['https://a.org'], vertical: 'NONPROFIT', profile_picture_url: 'https://f/x.jpg', messaging_product: 'whatsapp' }] })
assert.deepEqual(n, { about: 'A', description: '', address: '', email: 'e@x.com', websites: ['https://a.org'], vertical: 'NONPROFIT', fotoUrl: 'https://f/x.jpg' })
assert.equal(normalizarPerfilDaMeta({ data: [] }).fotoUrl, null)

assert.equal(validarFoto({ tipo: 'image/png', tamanho: 1000 }), null)
assert.ok(validarFoto({ tipo: 'image/gif', tamanho: 1000 }))
assert.ok(validarFoto({ tipo: 'image/jpeg', tamanho: 6 * 1024 * 1024 }))

// ── Graph falsa ──
function erroGraph(msg, codigo) { const e = new Error(msg); e.name = 'ErroGraph'; e.codigo = codigo; return e }
function montar({ conexao = { wabaId: 'W1', phoneNumberId: 'P1', tokenCifrado: 'cif', status: 'conectado' }, get, post, subir } = {}) {
  const chamadas = []
  const erros = []
  const deps = {
    conexoes: {
      buscarConexaoDoCampo: async () => conexao,
      marcarErro: async (c, msg) => { erros.push(msg) },
    },
    graph: {
      get: async (caminho, params, token) => { chamadas.push(['GET', caminho, params, token]); return get(caminho, params) },
      post: async (caminho, corpo, token) => { chamadas.push(['POST', caminho, corpo, token]); return post(caminho, corpo) },
      delete: async () => ({}),
    },
    chave: 'k',
    cifra: { decifrar: (c) => (c === 'cif' ? 'TOKEN' : (() => { throw new Error('x') })()) },
    appId: 'APP',
    subirBinario: subir ?? (async () => 'HANDLE'),
  }
  return { deps, chamadas, erros }
}

{
  const { deps, chamadas } = montar({ get: () => ({ data: [{ about: 'Sobre' }] }) })
  const p = await lerPerfil(deps, 'c1')
  assert.equal(p.about, 'Sobre')
  assert.equal(chamadas[0][1], 'P1/whatsapp_business_profile')
  assert.match(chamadas[0][2].fields, /profile_picture_url/)
  assert.equal(chamadas[0][3], 'TOKEN')
}
{
  // token que não decifra (chave de outro ambiente): recusa sem gravar "erro" na conexão
  const { deps, erros, chamadas } = montar({ conexao: { wabaId: 'W1', phoneNumberId: 'P1', tokenCifrado: 'outro', status: 'conectado' }, get: () => ({}) })
  await assert.rejects(lerPerfil(deps, 'c1'), (e) => e.status === 401)
  await assert.rejects(lerProntidao(deps, 'c1'), (e) => e.status === 401)
  assert.equal(erros.length, 0)
  assert.equal(chamadas.length, 0)
}
{
  const { deps } = montar({ conexao: null })
  await assert.rejects(lerPerfil(deps, 'c1'), (e) => e.status === 409)
}
{
  const { deps, erros } = montar({ get: () => { throw erroGraph('expirado', 190) } })
  await assert.rejects(lerPerfil(deps, 'c1'), (e) => e.status === 401)
  assert.equal(erros.length, 1)
}
{
  const { deps, chamadas } = montar({ post: () => ({ success: true }) })
  await gravarPerfil(deps, 'c1', { about: 'Novo', vertical: 'NONPROFIT' })
  assert.deepEqual(chamadas[0][2], { messaging_product: 'whatsapp', about: 'Novo', vertical: 'NONPROFIT' })
}
{
  const { deps, chamadas } = montar({ post: () => ({ success: true }) })
  await assert.rejects(gravarPerfil(deps, 'c1', { about: '' }), (e) => e.status === 400)
  assert.equal(chamadas.length, 0, 'inválido não chega à Meta')
}
{
  const { deps } = montar({ post: () => { throw erroGraph('Param invalid', 100) } })
  await assert.rejects(gravarPerfil(deps, 'c1', { about: 'x' }), (e) => e.status === 502 && /Param invalid/.test(e.message))
}
{
  // foto: sessão → bytes → handle no perfil
  let subido = null
  const { deps, chamadas } = montar({
    post: (caminho) => (caminho === 'APP/uploads' ? { id: 'upload:SESSAO' } : { success: true }),
    subir: async (sessao, token, bytes) => { subido = { sessao, token, n: bytes.byteLength }; return 'H123' },
  })
  await trocarFoto(deps, 'c1', { nome: 'logo.png', tipo: 'image/png', bytes: new Uint8Array(10) })
  assert.deepEqual(chamadas[0][2], { file_name: 'logo.png', file_length: 10, file_type: 'image/png' })
  assert.deepEqual(subido, { sessao: 'upload:SESSAO', token: 'TOKEN', n: 10 })
  assert.deepEqual(chamadas[1][2], { messaging_product: 'whatsapp', profile_picture_handle: 'H123' })
}
{
  const { deps, chamadas } = montar({ post: () => ({}) })
  await assert.rejects(trocarFoto(deps, 'c1', { nome: 'a.gif', tipo: 'image/gif', bytes: new Uint8Array(3) }), (e) => e.status === 400)
  assert.equal(chamadas.length, 0)
}

// subida binária com fetch falso: cabeçalhos da doc
{
  let visto = null
  const subir = criarSubidaBinaria({ versao: 'v27.0', fetch: async (url, init) => { visto = { url, init }; return new Response(JSON.stringify({ h: 'HH' }), { status: 200 }) } })
  assert.equal(await subir('upload:S', 'TK', new Uint8Array(2)), 'HH')
  assert.equal(visto.url, 'https://graph.facebook.com/v27.0/upload:S')
  assert.equal(visto.init.headers.Authorization, 'OAuth TK')
  assert.equal(visto.init.headers.file_offset, '0')
  const subirErro = criarSubidaBinaria({ versao: 'v27.0', fetch: async () => new Response(JSON.stringify({ error: { message: 'ruim', code: 100 } }), { status: 400 }) })
  await assert.rejects(subirErro('upload:S', 'TK', new Uint8Array(2)), (e) => e.name === 'ErroGraph')
}

// ── prontidão ──
{
  const { deps } = montar({ get: (c) => (c === 'P1' ? { verified_name: 'ZionByte Mensagens', name_status: 'PENDING_REVIEW' } : { id: 'W1', primary_funding_id: '123' }) })
  assert.deepEqual(await lerProntidao(deps, 'c1'), { conectado: true, nomeExibicao: 'ZionByte Mensagens', nomeStatus: 'PENDING_REVIEW', pagamento: 'cadastrado' })
}
{
  const { deps } = montar({ get: (c) => (c === 'P1' ? { verified_name: 'X', name_status: 'APPROVED' } : { id: 'W1' }) })
  assert.equal((await lerProntidao(deps, 'c1')).pagamento, 'nao_informado')
}
{
  const { deps } = montar({ get: () => { throw erroGraph('campo desconhecido', 100) } })
  assert.deepEqual(await lerProntidao(deps, 'c1'), { conectado: true, nomeExibicao: null, nomeStatus: null, pagamento: 'indisponivel' })
}
{
  const { deps } = montar({ get: () => { throw erroGraph('expirado', 190) } })
  await assert.rejects(lerProntidao(deps, 'c1'), (e) => e.status === 401)
}
{
  const { deps } = montar({ conexao: { wabaId: 'W', phoneNumberId: 'P', tokenCifrado: '', status: 'desconectado' } })
  assert.deepEqual(await lerProntidao(deps, 'c1'), { conectado: false })
}

assert.equal(nomeAprovado('APPROVED'), true)
assert.equal(nomeAprovado('AVAILABLE_WITHOUT_REVIEW'), true)
assert.equal(nomeAprovado('PENDING_REVIEW'), false)
assert.equal(nomeAprovado(null), false)

// ── checklist ──
{
  const itens = montarChecklist({ conectado: true, prontidao: { conectado: true, nomeExibicao: 'Z', nomeStatus: 'APPROVED', pagamento: 'cadastrado' }, verModelos: true, aprovados: 2, aniversarioAprovado: true })
  assert.deepEqual(itens.map((i) => i.id), ['conectado', 'nome', 'pagamento', 'modelo', 'aniversario'])
  assert.ok(itens.every((i) => i.feito === true))
}
{
  const itens = montarChecklist({ conectado: true, prontidao: { conectado: true, nomeExibicao: 'Z', nomeStatus: 'PENDING_REVIEW', pagamento: 'nao_informado' }, verModelos: true, aprovados: 0, aniversarioAprovado: false })
  const porId = Object.fromEntries(itens.map((i) => [i.id, i]))
  assert.equal(porId.nome.feito, false)
  assert.match(porId.nome.ajuda, /em análise/)
  assert.equal(porId.pagamento.feito, null, 'sem primary_funding_id não afirma que falta: item manual')
  assert.ok(porId.pagamento.link)
  assert.equal(porId.modelo.aba, 'modelos')
  assert.equal(porId.aniversario.feito, false)
}
{
  const itens = montarChecklist({ conectado: false, prontidao: { conectado: false }, verModelos: false, aprovados: 0, aniversarioAprovado: false })
  assert.deepEqual(itens.map((i) => i.id), ['conectado', 'nome', 'pagamento'])
  assert.ok(itens.every((i) => i.feito === false))
}
{
  const itens = montarChecklist({ conectado: true, prontidao: null, verModelos: false, aprovados: 0, aniversarioAprovado: false })
  assert.equal(itens.find((i) => i.id === 'nome').feito, null)
}

console.log('teste-perfil-comercial: OK')
