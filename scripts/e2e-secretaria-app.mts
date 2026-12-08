/**
 * E2E da Secretaria do app (Painel Mobile) — "Atender solicitação" e cartões
 * de pendências. Banco do .env (Campinas, produção).
 *
 * Grava só o que cria: um perfil de teste SEM membro e SEM aparelho (o alerta
 * do atendimento vai só para ele) e as solicitações dele. Tudo sai no fim,
 * mesmo com falha. O plano do endereço é só leitura (planejar não grava).
 *
 *   npx tsx scripts/e2e-secretaria-app.mts
 */
import { randomUUID } from 'node:crypto';
import { prisma } from '../src/lib/prisma';
import { RECURSOS, TIPOS_SEM_APROVACAO } from '../src/lib/mobile/definicoes';
import { listar } from '../src/lib/mobile/recursosServidor';
import { executar, partesEndereco, planejar, respostaPadrao } from '../src/lib/mobile/solicitacaoExecucao';

let falhas = 0;
const ok = (m: string) => console.log('OK   ', m);
const falha = (m: string) => { falhas++; console.log('FALHA', m); };
const igual = (nome: string, a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b) ? ok(nome) : falha(`${nome}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

// 1) endereço digitado no app → colunas
igual('"Rua, nº, bairro"', partesEndereco('RUA A, 85, CENTRO'), { addressStreet: 'RUA A', addressNumber: '85', addressNeighborhood: 'CENTRO' });
igual('"Rua, nº"', partesEndereco('RUA A, 85'), { addressStreet: 'RUA A', addressNumber: '85' });
igual('"Rua nº, bairro" (caso do #SEC-13)', partesEndereco('RUA GUIDOTTI 85, JD PARAISO'), { addressStreet: 'RUA GUIDOTTI', addressNumber: '85', addressNeighborhood: 'JD PARAISO' });
igual('"Rua nº" sem bairro', partesEndereco('Rua 7 de Setembro 100'), { addressStreet: 'Rua 7 de Setembro', addressNumber: '100' });
igual('"S/N" colado na rua', partesEndereco('Rua das Flores s/n, Centro'), { addressStreet: 'Rua das Flores', addressNumber: 's/n', addressNeighborhood: 'Centro' });
igual('"BR 101" não vira rua "BR" nº 101', partesEndereco('BR 101'), null);
igual('sem número continua manual', partesEndereco('Rua das Flores, Centro'), null);

const campo = (await prisma.campo.findFirst({ where: { name: 'Campinas' }, select: { id: true } }))!.id;
const ctx = { campoId: campo, igreja: null };
const perfilId = randomUUID();
try {
  // 2) cartões do painel x lista aberta pelo cartão: mesmo número
  for (const chave of ['solicitacoes', 'contribuicoes', 'pedidos'] as const) {
    const p = RECURSOS[chave].pendentes!;
    const modelo = { solicitacoes: prisma.appV3Solicitacao, contribuicoes: prisma.appV3Contribuicao, pedidos: prisma.appV3Pedido }[chave] as unknown as { count: (a: unknown) => Promise<number> };
    const extra = chave === 'solicitacoes' ? { tipo: { notIn: TIPOS_SEM_APROVACAO } } : {};
    const cartao = await modelo.count({ where: { campoId: campo, ...extra, [p.col]: { in: p.valores } } });
    const lista = (await listar(chave, ctx, new URLSearchParams('pendentes=1'))) as { total: number };
    lista.total === cartao ? ok(`${chave}: cartão ${cartao} = lista ${lista.total}`) : falha(`${chave}: cartão ${cartao} ≠ lista ${lista.total}`);
    const comFiltro = (await listar(chave, ctx, new URLSearchParams(`pendentes=1&f_${p.col}=${p.valores[0]}`))) as { total: number };
    comFiltro.total <= lista.total ? ok(`${chave}: filtro de status escolhido prevalece (${comFiltro.total})`) : falha(`${chave}: filtro não prevaleceu`);
  }

  // 3) perfil de teste (sem membro, sem aparelho)
  const igreja = (await prisma.church.findFirst({ where: { regional: { campoId: campo }, deletedAt: null }, select: { id: true } }))!.id;
  await prisma.appV3Perfil.create({ data: { id: perfilId, authUserId: randomUUID(), campoId: campo, churchId: igreja, nome: 'E2E Secretaria (apagar)', acesso: 'APROVADO' } });

  // 4) plano do endereço do #SEC-13 com o membro dele (só leitura)
  const sec13 = await prisma.appV3Solicitacao.findFirst({ where: { protocolo: BigInt(13) } });
  if (sec13?.memberId) {
    const plano = await planejar({ ...sec13, status: 'EM_ANALISE' });
    plano?.executavel && plano.mudancas.some((m) => m.rotulo === 'Endereço' && m.para === 'RUA GUIDOTTI, 85, JD PARAISO')
      ? ok(`#SEC-13 agora é atendível: ${JSON.stringify(plano.mudancas)}`)
      : falha(`#SEC-13 plano: ${JSON.stringify(plano)}`);
  }

  // 5) atender pedido manual (atendimento pastoral): conclui, resposta padrão, alerta
  const manual = await prisma.appV3Solicitacao.create({ data: { perfilId, campoId: campo, churchId: igreja, tipo: 'Atendimento pastoral', descricao: 'E2E' } });
  const pm = await planejar(manual);
  pm && !pm.executavel ? ok('pedido manual: nada a gravar, só orientação') : falha(`pedido manual plano: ${JSON.stringify(pm)}`);
  await executar(manual, null, null);
  const m2 = await prisma.appV3Solicitacao.findUnique({ where: { id: manual.id } });
  igual('pedido manual concluído', m2?.status, 'CONCLUIDA');
  igual('resposta padrão gravada', m2?.resposta, respostaPadrao(pm!));
  const alerta = await prisma.$queryRaw<{ titulo: string; corpo: string }[]>`select titulo, corpo from appv3_notificacoes where perfil_id = ${perfilId}::uuid`;
  alerta.length === 1 && alerta[0].titulo === 'Solicitação concluída' && alerta[0].corpo.includes('Pedido atendido pela secretaria.')
    ? ok(`alerta para a pessoa: "${alerta[0].titulo}" — ${alerta[0].corpo}`)
    : falha(`alerta: ${JSON.stringify(alerta)}`);

  // 6) atender de novo é recusado; resposta escrita substitui a padrão
  try { await executar(m2!, null, null); falha('segundo atendimento devia recusar'); } catch (e) { ok(`segundo atendimento recusado: "${(e as Error).message}"`); }
  const outro = await prisma.appV3Solicitacao.create({ data: { perfilId, campoId: campo, churchId: igreja, tipo: 'Carta de recomendação', descricao: 'E2E' } });
  await executar(outro, 'Carta pronta, retire na secretaria.', null);
  igual('resposta escrita vai no lugar da padrão', (await prisma.appV3Solicitacao.findUnique({ where: { id: outro.id } }))?.resposta, 'Carta pronta, retire na secretaria.');
} catch (e) {
  falha(`erro inesperado: ${(e as Error).stack}`);
} finally {
  await prisma.$executeRaw`delete from appv3_notificacoes where perfil_id = ${perfilId}::uuid`;
  await prisma.appV3Perfil.deleteMany({ where: { id: perfilId } }); // solicitações saem em cascata
  const sobra = await prisma.appV3Solicitacao.count({ where: { perfilId } });
  sobra === 0 ? ok('limpeza: nada do teste ficou no banco') : falha(`limpeza: ${sobra} solicitação(ões) ficaram`);
  await prisma.$disconnect();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
