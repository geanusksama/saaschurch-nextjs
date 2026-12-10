/**
 * E2E do caminho completo da EBD, no banco do .env (referência = Campinas):
 *   1. o aluno se matricula pelo APP (insert com as regras de acesso/RLS do app, como a pessoa logada)
 *      e o app abre a solicitação "Matrícula na EBD";
 *   2. o pedido aparece no Diário da EBD do sistema;
 *   3. a secretaria aprova → matrícula ATIVA, aviso ao aluno no app, solicitação fechada;
 *   4. o professor marca falta num domingo e avisa os ausentes → aviso "Sentimos sua falta";
 *   5. limpa a marcação.
 * Usa a conta indicada (e-mail) como aluno de teste e apaga, no fim, TUDO o que criou.
 *
 *   npx tsx scripts/e2e-ebd-diario.mts <email-da-conta-de-teste> [nome-da-turma]
 */
import pg from 'pg';
import { prisma } from '../src/lib/prisma';
import { acaoDiario, lerDiario } from '../src/lib/mobile/ebdDiario';

const email = process.argv[2];
const nomeTurma = process.argv[3] ?? 'Adultos';
if (!email) throw new Error('informe o e-mail da conta de teste');
const perfil = await prisma.appV3Perfil.findFirst({ where: { email, acesso: 'APROVADO', excluidoEm: null }, select: { id: true, authUserId: true, campoId: true, nome: true } });
if (!perfil) throw new Error('conta de teste não encontrada/aprovada');
const turma = await prisma.appV3EbdTurma.findFirst({ where: { campoId: perfil.campoId, nome: nomeTurma, ativo: true }, select: { id: true, nome: true } });
if (!turma) throw new Error(`turma ${nomeTurma} não encontrada`);
const ja = await prisma.appV3EbdMatricula.findFirst({ where: { turmaId: turma.id, perfilId: perfil.id } });
if (ja) throw new Error('a conta de teste já tem matrícula nesta turma; escolha outra turma');

const ctx = { campoId: perfil.campoId, igreja: null };
const inicio = new Date();
let falhas = 0;
const ok = (c: unknown, m: string) => { console.log(c ? 'OK   ' : 'FALHA', m); if (!c) falhas++; };
let matriculaId: string | null = null;
const solicitacoes: string[] = [];
const dataTeste = '2026-12-06'; // domingo do 4º trimestre que já passou

const cli = new pg.Client({ connectionString: process.env.DIRECT_URL });
await cli.connect();
try {
  // 1. Matrícula pelo app: mesmas regras de acesso (RLS) da pessoa logada.
  await cli.query('begin');
  await cli.query('set local role authenticated');
  await cli.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: perfil.authUserId, role: 'authenticated' })]);
  const m = await cli.query(`insert into public.appv3_ebd_matriculas (turma_id) values ($1) returning id, status`, [turma.id]);
  const s = await cli.query(`insert into public.appv3_solicitacoes (tipo, descricao, dados, status) values ('Matrícula na EBD', $1, $2, 'EM_ANALISE') returning id`,
    [`Turma ${turma.nome}`, JSON.stringify({ turma_id: turma.id, turma: turma.nome })]);
  await cli.query('commit');
  matriculaId = m.rows[0].id; solicitacoes.push(s.rows[0].id);
  ok(m.rows[0].status === 'SOLICITADA', `app: ${perfil.nome} pediu matrícula em ${turma.nome} (status SOLICITADA, regras do app aceitaram)`);

  // 2. Pedido aparece no Diário do sistema.
  const d1 = await lerDiario(ctx, new URLSearchParams({ turma: turma.id, trimestre: '4º trimestre 2026' }));
  ok(d1.pendentes.some((p) => p.matriculaId === matriculaId), 'sistema: pedido aparece em "Pedidos de matrícula"');
  ok(!d1.alunos.some((a) => a.perfilId === perfil.id), 'sistema: ainda não está na lista de alunos da turma');

  // 3. Aprovar.
  await acaoDiario(ctx, { acao: 'matricula', matriculaId, status: 'ATIVA' }, null);
  const mat = await prisma.appV3EbdMatricula.findUnique({ where: { id: matriculaId! } });
  ok(mat?.status === 'ATIVA', 'sistema: aprovar deixa a matrícula ATIVA');
  const sol = await prisma.appV3Solicitacao.findUnique({ where: { id: solicitacoes[0] } });
  ok(sol?.status === 'CONCLUIDA', 'sistema: solicitação "Matrícula na EBD" da secretaria fechada como CONCLUIDA');
  const avisosAprov = await prisma.appV3Notificacao.findMany({ where: { perfilId: perfil.id, criadoEm: { gte: inicio } }, select: { titulo: true } });
  ok(avisosAprov.length === 1, `app: aluno recebe UM aviso da aprovação no sino ("${avisosAprov.map((a) => a.titulo).join('", "')}")`);
  const d2 = await lerDiario(ctx, new URLSearchParams({ turma: turma.id, trimestre: '4º trimestre 2026' }));
  ok(d2.alunos.some((a) => a.perfilId === perfil.id) && !d2.pendentes.some((p) => p.matriculaId === matriculaId), 'sistema: agora é aluno da turma e saiu dos pedidos');
  const recusa = await acaoDiario(ctx, { acao: 'matricula', matriculaId, status: 'CANCELADA' }, null).then(() => null, (e: Error) => e.message);
  ok(!!recusa && (await prisma.appV3EbdMatricula.findUnique({ where: { id: matriculaId! } }))?.status === 'ATIVA', `sistema: pedido já decidido não muda numa tela desatualizada ("${recusa}")`);
  const futuro = await acaoDiario(ctx, { acao: 'marcar', turmaId: turma.id, perfilId: perfil.id, data: '2099-01-04', presente: true }, null).then(() => null, (e: Error) => e.message);
  ok(!!futuro, `sistema: domingo que ainda não chegou é recusado ("${futuro}")`);
  ok(d2.datas.length === 13 && d2.datas.some((x) => x.data === dataTeste), 'sistema: diário mostra os 13 domingos do trimestre com a lição');

  // 4. Falta + avisar ausentes.
  await acaoDiario(ctx, { acao: 'marcar', turmaId: turma.id, perfilId: perfil.id, data: dataTeste, presente: false }, null);
  const r = await acaoDiario(ctx, { acao: 'avisar', turmaId: turma.id, data: dataTeste }, null) as { avisados: number };
  ok(r.avisados === 1, 'sistema: "Avisar no app" avisou 1 ausente');
  const avisoFalta = await prisma.appV3Notificacao.findFirst({ where: { perfilId: perfil.id, criadoEm: { gte: inicio }, titulo: 'Sentimos sua falta na EBD' } });
  ok(avisoFalta?.corpo?.includes('06/12') && avisoFalta.corpo.includes(turma.nome), `app: aviso de falta → "${avisoFalta?.corpo}"`);
  const r2 = await acaoDiario(ctx, { acao: 'avisar', turmaId: turma.id, data: dataTeste }, null) as { avisados: number };
  ok(r2.avisados === 0, 'sistema: avisar de novo não manda aviso repetido');
  await acaoDiario(ctx, { acao: 'marcar', turmaId: turma.id, perfilId: perfil.id, data: dataTeste, presente: true }, null);
  const d3 = await lerDiario(ctx, new URLSearchParams({ turma: turma.id, trimestre: '4º trimestre 2026' }));
  ok(d3.presencas.some((p) => p.perfilId === perfil.id && p.data === dataTeste && p.presente), 'sistema: trocar falta por presença grava');
  await acaoDiario(ctx, { acao: 'marcar', turmaId: turma.id, perfilId: perfil.id, data: dataTeste, presente: false }, null);
  const r3 = await acaoDiario(ctx, { acao: 'avisar', turmaId: turma.id, data: dataTeste }, null) as { avisados: number };
  ok(r3.avisados === 0, 'sistema: falta avisada → presença → falta de novo não repete o aviso');
  const limpar = await acaoDiario(ctx, { acao: 'marcar', turmaId: turma.id, perfilId: perfil.id, data: dataTeste, presente: null }, null).then(() => null, (e: Error) => e.message);
  ok(!!limpar && (await prisma.appV3EbdPresenca.count({ where: { turmaId: turma.id, perfilId: perfil.id } })) === 1, `sistema: falta já avisada não é apagada ("${limpar}")`);
  const totalFalta = await prisma.appV3Notificacao.count({ where: { perfilId: perfil.id, criadoEm: { gte: inicio }, titulo: 'Sentimos sua falta na EBD' } });
  ok(totalFalta === 1, `app: no total, UM aviso de falta (${totalFalta})`);
} catch (e) {
  falhas++;
  console.log('FALHA', (e as Error).message);
  await cli.query('rollback').catch(() => {});
} finally {
  // Limpeza: só o que este teste criou.
  await prisma.appV3EbdPresenca.deleteMany({ where: { turmaId: turma.id, perfilId: perfil.id } });
  if (matriculaId) await prisma.appV3EbdMatricula.deleteMany({ where: { id: matriculaId } });
  if (solicitacoes.length) await prisma.appV3Solicitacao.deleteMany({ where: { id: { in: solicitacoes } } });
  // avisos ao aluno de teste criados durante o teste (aprovação, solicitação concluída, falta)
  await prisma.appV3Notificacao.deleteMany({ where: { perfilId: perfil.id, criadoEm: { gte: inicio } } });
  const sobra = await prisma.appV3EbdMatricula.count({ where: { turmaId: turma.id, perfilId: perfil.id } })
    + await prisma.appV3Notificacao.count({ where: { perfilId: perfil.id, criadoEm: { gte: inicio } } });
  ok(sobra === 0, 'limpeza: nada do teste ficou no banco');
  await cli.end();
  await prisma.$disconnect();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo');
process.exitCode = falhas ? 1 : 0;
