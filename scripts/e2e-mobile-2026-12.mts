/**
 * E2E das novidades de 10/12/2026 no painel Mobile, contra o banco do .env
 * (referência/produção). Só cria registros desativados/não publicados (o app
 * não mostra) e apaga tudo no fim, mesmo se algo falhar:
 *  - midias: SHORT do YouTube sem capa ganha a miniatura; Instagram sem capa é recusado;
 *  - convites: cartão com fundo, cores, fonte, entrelinha com vírgula, data fixa; validações;
 *  - galeria: foto + link, despublicada;
 *  - pao-autores: lista inicial de ministros; filtro por ROL; conta não aprovada é recusada.
 *
 *   npx tsx scripts/e2e-mobile-2026-12.mts [campoId]
 */
import { prisma } from '../src/lib/prisma';
import { atualizar, criar, excluir, listar } from '../src/lib/mobile/recursosServidor';

const campo = process.argv[2] ?? (await prisma.campo.findFirst({ where: { name: 'Campinas' }, select: { id: true } }))?.id;
if (!campo) throw new Error('campo não encontrado');
const ctx = { campoId: campo, igreja: null };
let falhas = 0;
const criados: [string, string][] = [];
const ok = (cond: unknown, msg: string) => { console.log(cond ? 'OK   ' : 'FALHA', msg); if (!cond) falhas++; };
const recusa = async (fn: () => Promise<unknown>, trecho: string, msg: string) => {
  try { await fn(); ok(false, `${msg} (gravou, devia recusar)`); } catch (e) { ok(String((e as Error).message).includes(trecho), `${msg} → "${(e as Error).message}"`); }
};

try {
  // ── mídias ────────────────────────────────────────────────────────────────
  const s = await criar('midias', { tipo: 'SHORT', titulo: 'E2E short — apagar', url: 'https://youtube.com/shorts/t57hJqKuWyg', publicado: false }, ctx);
  criados.push(['midias', String(s.id)]);
  ok(s.imagemUrl === 'https://i.ytimg.com/vi/t57hJqKuWyg/hqdefault.jpg', 'short do YouTube sem capa recebe a miniatura');
  await recusa(() => criar('midias', { tipo: 'SHORT', titulo: 'E2E insta', url: 'https://www.instagram.com/reel/abc/', publicado: false }, ctx), 'capa', 'short do Instagram sem capa é recusado');

  // ── cartões convite ──────────────────────────────────────────────────────
  const c = await criar('convites', {
    rotulo: 'E2E', titulo: 'Culto\nE2E', diaSemana: '0', dataFixa: '2027-01-10', hora: '19:30', cor: '#ff0000',
    fundoUrl: 'https://supabase.adcampinas.com.br/storage/v1/object/public/appv3-publico/conteudo/convites/01_domingo-celebracao.png',
    corFundo: '#0b0b0b', corTexto: '#ffffff', corSuave: '#bdbdc2', fonteTitulo: 'Anton', tituloTamanho: 120, tituloPeso: '400', tituloLinha: '0,9', ativo: false,
  }, ctx);
  criados.push(['convites', String(c.id)]);
  ok(Number(c.tituloLinha) === 0.9 && c.fonteTitulo === 'Anton' && c.titulo === 'Culto\nE2E' && c.ativo === false, 'convite grava fonte, entrelinha "0,9" e título com quebra de linha');
  await recusa(() => atualizar('convites', String(c.id), { hora: '25:00' }, ctx), 'HH:MM', 'hora inválida é recusada');
  await recusa(() => atualizar('convites', String(c.id), { tituloLinha: '3' }, ctx), 'Entrelinha', 'entrelinha fora da faixa é recusada');
  await recusa(() => atualizar('convites', String(c.id), { fonteTitulo: 'Comic Sans' }, ctx), 'inválido', 'fonte fora da lista é recusada');
  const c2 = await atualizar('convites', String(c.id), { corTexto: '#123456' }, ctx) as Record<string, unknown>;
  ok(c2.corTexto === '#123456', 'edição de cor grava');

  // ── galeria ──────────────────────────────────────────────────────────────
  const g = await criar('galeria', { imagemUrl: 'https://i.ytimg.com/vi/t57hJqKuWyg/hqdefault.jpg', link: 'https://www.instagram.com/p/x/', legenda: 'E2E', publicado: false }, ctx);
  criados.push(['galeria', String(g.id)]);
  ok(g.publicado === false && g.link === 'https://www.instagram.com/p/x/', 'galeria grava foto, link e fica despublicada');

  // ── autores do pão diário ────────────────────────────────────────────────
  const lista = await listar('pao-autores', ctx, new URLSearchParams({ buscarPerfil: '' })) as { linhas: { id: string; titulo: string | null }[] };
  ok(Array.isArray(lista.linhas), `lista inicial de ministros com conta no app: ${lista.linhas.length}`);
  ok(lista.linhas.every((p) => /PASTOR|EVANGELISTA|MISSION/i.test(p.titulo ?? '')), 'lista inicial só tem pastores/ministros');
  const cpf = await listar('pao-autores', ctx, new URLSearchParams({ buscarPerfil: '12345678901' })) as { linhas: unknown[] };
  ok(cpf.linhas.length === 0, 'número longo (CPF) não quebra a busca');
  const naoAprovado = await prisma.appV3Perfil.findFirst({ where: { campoId: campo, NOT: { acesso: 'APROVADO' } }, select: { id: true } });
  if (naoAprovado) await recusa(() => criar('pao-autores', { perfilId: naoAprovado.id, ativo: false }, ctx), 'aprovada', 'conta não aprovada não vira autor');
  else console.log('—     sem conta não aprovada no campo para testar a recusa');
} catch (e) {
  falhas++;
  console.log('FALHA', (e as Error).message);
} finally {
  for (const [rec, id] of criados.reverse()) {
    try { await excluir(rec, id, ctx); } catch (e) { falhas++; console.log('FALHA ao apagar', rec, id, (e as Error).message); }
  }
  const sobrou = await prisma.appV3ConviteModelo.count({ where: { campoId: campo, rotulo: 'E2E' } })
    + await prisma.appV3Midia.count({ where: { campoId: campo, titulo: { startsWith: 'E2E' } } })
    + await prisma.appV3Galeria.count({ where: { campoId: campo, legenda: 'E2E' } });
  ok(sobrou === 0, 'nada do teste ficou no banco');
  await prisma.$disconnect();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo');
process.exitCode = falhas ? 1 : 0;
