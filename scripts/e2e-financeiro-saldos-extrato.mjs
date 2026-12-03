/**
 * E2E de escrita do Financeiro novo (03/12/2026): saldo de implantação,
 * saldo acumulado, fechamento/estorno do mês, importação de extrato (OFX),
 * conciliação, lançamento a partir do extrato e desfazer, perfil de impressão
 * e layout de carteirinha.
 *
 * Chama os route handlers de verdade (mesmo código do servidor), sem precisar
 * do `next dev`: o token é de um usuário [E2E] criado aqui. Cria um campo,
 * regional, igreja e conta [E2E] próprios — nenhum registro real é tocado — e
 * apaga tudo no fim (--keep preserva para inspeção).
 *
 * Uso: npx tsx scripts/e2e-financeiro-saldos-extrato.mjs [--keep]
 */
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env' });
loadEnv({ path: '.env.local', override: true });

import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const { prisma } = await import('../src/lib/prisma.ts');
const { NextRequest } = await import('next/server');
const rotaSaldos = await import('../src/app/api/finance/saldos/route.ts');
const rotaSaldosIniciais = await import('../src/app/api/finance/saldos-iniciais/route.ts');
const rotaFechamentos = await import('../src/app/api/finance/fechamentos/route.ts');
const rotaImportar = await import('../src/app/api/finance/extrato/importar/route.ts');
const rotaItens = await import('../src/app/api/finance/extrato/itens/route.ts');
const rotaAcao = await import('../src/app/api/finance/extrato/acao/route.ts');
const rotaConfig = await import('../src/app/api/finance/config-impressao/route.ts');
const rotaLayout = await import('../src/app/api/credential-models/[id]/layout/route.ts');
const rotaConfigCaixa = await import('../src/app/api/finance/config-caixa/route.ts');
const rotaCashStatus = await import('../src/app/api/finance/cash-status/update/route.ts');
const rotaModelo = await import('../src/app/api/finance/extrato/modelo/route.ts');
const rotaConferirIa = await import('../src/app/api/finance/extrato/conferir-ia/route.ts');

const KEEP = process.argv.includes('--keep');
const SUFIXO = randomUUID().slice(0, 8);
const EMAIL = `e2e-financeiro-${SUFIXO}@example.com`;
const admin = createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let passos = 0, falhas = 0;
function ok(nome, cond, det = '') {
  passos++;
  if (cond) console.log(`  ok   ${nome}`);
  else { falhas++; console.log(`  FALHA ${nome}${det ? ` — ${det}` : ''}`); }
}
const criados = { campoId: null, userId: null, authId: null, modeloId: null };
let token = '';

async function chamar(handler, metodo, caminho, { json, form, params } = {}) {
  const init = { method: metodo, headers: { Authorization: `Bearer ${token}` } };
  if (json) { init.body = JSON.stringify(json); init.headers['Content-Type'] = 'application/json'; }
  if (form) init.body = form;
  const req = new NextRequest(`http://localhost:3000/api${caminho}`, init);
  const res = params ? await handler(req, { params: Promise.resolve(params) }) : await handler(req);
  const corpo = await res.json().catch(() => null);
  return { status: res.status, corpo };
}

async function limpar() {
  if (criados.modeloId) await admin.from('tbcarteirinha').delete().eq('id', criados.modeloId);
  if (criados.campoId) {
    const igrejas = await prisma.church.findMany({ where: { regional: { campoId: criados.campoId } }, select: { id: true } });
    const ids = igrejas.map((i) => i.id);
    await prisma.$executeRawUnsafe(`delete from extrato_itens where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from extrato_importacoes where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from financeiro_fechamentos where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from financeiro_saldos_iniciais where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from church_cashbook_status where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from financeiro_config_igreja where church_id = any($1::uuid[])`, ids);
    await prisma.$executeRawUnsafe(`delete from config_impressao where campo_id = $1::uuid`, criados.campoId);
    await prisma.livroCaixa.deleteMany({ where: { churchId: { in: ids } } });
    await prisma.banco.deleteMany({ where: { campoId: criados.campoId } });
  }
  if (criados.userId) {
    await prisma.auditLog.deleteMany({ where: { userId: criados.userId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: criados.userId } }).catch((e) => console.log('  (limpeza user)', e.message));
  }
  if (criados.authId) await admin.auth.admin.deleteUser(criados.authId).catch(() => undefined);
  if (criados.campoId) {
    await prisma.church.deleteMany({ where: { regional: { campoId: criados.campoId } } });
    await prisma.regional.deleteMany({ where: { campoId: criados.campoId } });
    await prisma.campo.delete({ where: { id: criados.campoId } }).catch((e) => console.log('  (limpeza campo)', e.message));
  }
}

async function main() {
  console.log('E2E Financeiro — saldos, fechamento, extrato, impressão');
  const campo = await prisma.campo.create({ data: { name: `[E2E] Campo Fin ${SUFIXO}`, code: `E2E-F-${SUFIXO}` } });
  criados.campoId = campo.id;
  const regional = await prisma.regional.create({ data: { campoId: campo.id, name: '[E2E] Regional Fin', code: `E2E-RF-${SUFIXO}` } });
  const igreja = await prisma.church.create({ data: { regionalId: regional.id, name: `[E2E] Igreja Fin ${SUFIXO}`, code: `E2E-IF-${SUFIXO}` } });
  const banco = await prisma.banco.create({ data: { nome: `[E2E] Conta ${SUFIXO}`, campoId: campo.id, tipoConta: 'CORRENTE' } });

  const auth = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true, password: randomUUID() });
  if (auth.error) throw new Error(`createUser: ${auth.error.message}`);
  criados.authId = auth.data.user.id;
  const usuario = await prisma.user.create({ data: { email: EMAIL, fullName: `[E2E] Tesoureiro ${SUFIXO}`, profileType: 'master', campoId: campo.id } });
  criados.userId = usuario.id;
  const { data: link, error: eLink } = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL });
  if (eLink) throw new Error(eLink.message);
  const anon = createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: sessao, error: eOtp } = await anon.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (eOtp) throw new Error(eOtp.message);
  token = sessao.session.access_token;
  const cid = igreja.id;

  console.log('\n1. Saldo de implantação e saldo acumulado');
  let r = await chamar(rotaSaldosIniciais.POST, 'POST', '/finance/saldos-iniciais', { json: { churchId: cid, bancoId: banco.id, dataSaldo: '2026-10-31', valor: '100,00' } });
  ok('registra saldo de implantação 31/10 = 100', r.status === 200 || r.status === 201, JSON.stringify(r.corpo));

  await prisma.livroCaixa.create({ data: { churchId: cid, dataLancamento: new Date('2026-11-10T12:00:00Z'), valor: 50, tipo: 'RECEITA', favorecido: '[E2E] receita', bancoId: banco.id } });
  await prisma.livroCaixa.create({ data: { churchId: cid, dataLancamento: new Date('2026-11-12T12:00:00Z'), valor: 20, tipo: 'DESPESA', favorecido: '[E2E] despesa', bancoId: banco.id } });
  // Padrão: a igreja começa o mês zerada (sem saldo anterior).
  r = await chamar(rotaConfigCaixa.GET, 'GET', `/finance/config-caixa?churchId=${cid}`);
  ok('padrão: não acumula saldo', r.status === 200 && r.corpo?.acumula === false, JSON.stringify(r.corpo));
  r = await chamar(rotaSaldos.GET, 'GET', `/finance/saldos?churchId=${cid}&de=2026-11-01&ate=2026-11-30`);
  ok('modo zerado: novembro começa em 0', r.status === 200 && Number(r.corpo?.saldoAnterior) === 0, JSON.stringify(r.corpo));
  ok('modo zerado: novembro fecha em 30 (só o movimento: 50 − 20)', Number(r.corpo?.saldoFinal) === 30, String(r.corpo?.saldoFinal));
  r = await chamar(rotaConfigCaixa.PUT, 'PUT', '/finance/config-caixa', { json: { churchId: cid, acumula: true } });
  ok('liga o acúmulo de saldo da igreja', r.status === 200, JSON.stringify(r.corpo));
  r = await chamar(rotaSaldos.GET, 'GET', `/finance/saldos?churchId=${cid}&de=2026-11-01&ate=2026-11-30`);
  ok('novembro começa com o saldo de outubro (100)', r.status === 200 && Number(r.corpo?.saldoAnterior) === 100, JSON.stringify(r.corpo));
  ok('novembro fecha em 130 (100 + 50 − 20)', Number(r.corpo?.saldoFinal) === 130, String(r.corpo?.saldoFinal));
  r = await chamar(rotaSaldos.GET, 'GET', `/finance/saldos?churchId=${cid}&de=2026-12-01&ate=2026-12-31`);
  ok('dezembro começa com 130', Number(r.corpo?.saldoAnterior) === 130, String(r.corpo?.saldoAnterior));

  console.log('\n2. Fechamento e estorno do mês');
  r = await chamar(rotaFechamentos.POST, 'POST', '/finance/fechamentos', { json: { churchId: cid, ano: 2026, mes: 11, acao: 'fechar', observacao: 'E2E' } });
  ok('fecha novembro', r.status === 200, JSON.stringify(r.corpo));
  r = await chamar(rotaFechamentos.GET, 'GET', `/finance/fechamentos?churchId=${cid}&ano=2026`);
  const nov = (r.corpo?.meses || []).find((m) => m.mes === 11);
  ok('novembro aparece FECHADO com saldo final 130', nov?.fechamento?.situacao === 'FECHADO' && Number(nov?.fechamento?.saldoFinal) === 130, JSON.stringify(nov));
  const status = await prisma.$queryRawUnsafe(`select status from church_cashbook_status where church_id = $1::uuid and reference_year = 2026 and reference_month = 11`, cid);
  ok('livro caixa de novembro ficou CLOSED', status[0]?.status === 'CLOSED', JSON.stringify(status));
  r = await chamar(rotaSaldosIniciais.POST, 'POST', '/finance/saldos-iniciais', { json: { churchId: cid, bancoId: banco.id, dataSaldo: '2026-11-15', valor: '999' } });
  ok('recusa saldo de implantação dentro de mês fechado', r.status >= 400 && r.status < 500, `${r.status} ${JSON.stringify(r.corpo)}`);
  r = await chamar(rotaFechamentos.POST, 'POST', '/finance/fechamentos', { json: { churchId: cid, ano: 2026, mes: 11, acao: 'estornar' } });
  ok('estorna novembro', r.status === 200, JSON.stringify(r.corpo));

  console.log('\n2b. Fechar/Abrir pela Abertura e Fechamento de Caixa (tela única)');
  r = await chamar(rotaCashStatus.POST, 'POST', '/finance/cash-status/update', { json: { year: 2026, months: [11], churchIds: [cid], action: 'close', notes: 'E2E' } });
  ok('fecha novembro pela tela de caixa', r.status === 200, JSON.stringify(r.corpo));
  const [fFech] = await prisma.$queryRawUnsafe(`select situacao, saldo_final::float as saldo from financeiro_fechamentos where church_id = $1::uuid and ano = 2026 and mes = 11`, cid);
  ok('Fechar guardou o retrato do mês (FECHADO, 130)', fFech?.situacao === 'FECHADO' && Number(fFech?.saldo) === 130, JSON.stringify(fFech));
  r = await chamar(rotaCashStatus.POST, 'POST', '/finance/cash-status/update', { json: { year: 2026, months: [11], churchIds: [cid], action: 'open' } });
  ok('abre novembro pela tela de caixa', r.status === 200, JSON.stringify(r.corpo));
  const [fEst] = await prisma.$queryRawUnsafe(`select situacao from financeiro_fechamentos where church_id = $1::uuid and ano = 2026 and mes = 11`, cid);
  ok('Abrir estornou o retrato', fEst?.situacao === 'ESTORNADO', JSON.stringify(fEst));
  // Abrir em massa segue a regra do estorno: não estorna outubro com novembro ainda fechado fora da seleção.
  r = await chamar(rotaCashStatus.POST, 'POST', '/finance/cash-status/update', { json: { year: 2026, months: [10, 11], churchIds: [cid], action: 'close', notes: 'E2E' } });
  ok('fecha outubro e novembro juntos', r.status === 200 && r.corpo?.retratos === 2, JSON.stringify(r.corpo));
  r = await chamar(rotaCashStatus.POST, 'POST', '/finance/cash-status/update', { json: { year: 2026, months: [10], churchIds: [cid], action: 'open' } });
  const sit = async (m) => (await prisma.$queryRawUnsafe(`select situacao from financeiro_fechamentos where church_id = $1::uuid and ano = 2026 and mes = $2::int`, cid, m))[0]?.situacao;
  ok('abrir só outubro mantém o retrato (novembro ainda fechado)', r.status === 200 && r.corpo?.retratos === 0 && (await sit(10)) === 'FECHADO', JSON.stringify(r.corpo));
  r = await chamar(rotaCashStatus.POST, 'POST', '/finance/cash-status/update', { json: { year: 2026, months: [10, 11], churchIds: [cid], action: 'open' } });
  ok('abrir outubro e novembro juntos estorna os dois', r.corpo?.retratos === 2 && (await sit(10)) === 'ESTORNADO' && (await sit(11)) === 'ESTORNADO', JSON.stringify(r.corpo));

  console.log('\n3. Extrato bancário (OFX)');
  await prisma.livroCaixa.create({ data: { churchId: cid, dataLancamento: new Date('2026-12-01T12:00:00Z'), valor: 50, tipo: 'RECEITA', favorecido: '[E2E] oferta dez', bancoId: banco.id } });
  const ofx = `OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST><DTSTART>20261201<DTEND>20261202
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261201120000<TRNAMT>50.00<FITID>E2E-A-${SUFIXO}<MEMO>PIX RECEBIDO</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261202120000<TRNAMT>-15.00<FITID>E2E-B-${SUFIXO}<MEMO>TARIFA</STMTTRN>
</BANKTRANLIST><LEDGERBAL><BALAMT>165.00</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
  const enviar = () => {
    const f = new FormData();
    f.append('arquivo', new File([ofx], 'extrato.ofx', { type: 'application/x-ofx' }));
    f.append('churchId', cid);
    f.append('bancoId', banco.id);
    return chamar(rotaImportar.POST, 'POST', '/finance/extrato/importar', { form: f });
  };
  r = await enviar();
  ok('importa 2 itens', r.status === 200 && r.corpo?.novos === 2 && r.corpo?.formato === 'OFX', JSON.stringify(r.corpo));
  r = await enviar();
  ok('reimportar o mesmo arquivo não duplica (2 duplicados)', r.status === 200 && r.corpo?.novos === 0 && r.corpo?.duplicados === 2, JSON.stringify(r.corpo));
  r = await chamar(rotaItens.GET, 'GET', `/finance/extrato/itens?churchId=${cid}&situacao=PENDENTE`);
  const itens = r.corpo?.itens || [];
  const itemA = itens.find((i) => Number(i.valor) === 50), itemB = itens.find((i) => Number(i.valor) === 15);
  ok('lista os 2 pendentes', itens.length === 2, JSON.stringify(r.corpo).slice(0, 300));
  ok('sugere o lançamento de 50 do livro caixa', !!itemA?.sugestao, JSON.stringify(itemA));

  console.log('\n4. Conciliar, lançar e desfazer');
  r = await chamar(rotaAcao.POST, 'POST', '/finance/extrato/acao', { json: { acao: 'conciliar_sugestoes', churchId: cid, itemIds: [itemA?.id] } });
  ok('concilia pela sugestão', r.status === 200, JSON.stringify(r.corpo));
  const plano = await prisma.$queryRawUnsafe(`select nome from plano_de_contas where ativo and tipo = 'DESPESA' order by nome limit 1`);
  r = await chamar(rotaAcao.POST, 'POST', '/finance/extrato/acao', { json: { acao: 'lancar', churchId: cid, itemIds: [itemB?.id], planoDespesa: plano[0]?.nome, formaPg: 'DÉBITO' } });
  ok('lança a tarifa no livro caixa', r.status === 200, JSON.stringify(r.corpo));
  const lanc = await prisma.$queryRawUnsafe(`select x.situacao, lc.valor::float8 as valor, lc.tipo, lc.deleted_at from extrato_itens x join livro_caixa lc on lc.id = x.livro_caixa_id where x.id = $1::uuid`, itemB?.id);
  ok('item LANCADO ligado a uma DESPESA de 15', lanc[0]?.situacao === 'LANCADO' && lanc[0]?.valor === 15 && lanc[0]?.tipo === 'DESPESA', JSON.stringify(lanc));
  r = await chamar(rotaSaldos.GET, 'GET', `/finance/saldos?churchId=${cid}&de=2026-12-01&ate=2026-12-31`);
  ok('saldo de dezembro = 130 + 50 − 15 = 165 (bate com o extrato)', Number(r.corpo?.saldoFinal) === 165, String(r.corpo?.saldoFinal));
  r = await chamar(rotaAcao.POST, 'POST', '/finance/extrato/acao', { json: { acao: 'desfazer', churchId: cid, itemIds: [itemB?.id] } });
  ok('desfaz o lançamento', r.status === 200, JSON.stringify(r.corpo));
  const desfeito = await prisma.$queryRawUnsafe(`select x.situacao, x.livro_caixa_id, (select count(*)::int from livro_caixa where church_id = $2::uuid and deleted_at is not null) as apagados from extrato_itens x where x.id = $1::uuid`, itemB?.id, cid);
  ok('item volta a PENDENTE e o lançamento fica excluído (soft delete)', desfeito[0]?.situacao === 'PENDENTE' && desfeito[0]?.apagados === 1, JSON.stringify(desfeito));

  console.log('\n4b. Modelo, prévia (sem gravar) e confirmação conferida');
  const resModelo = await rotaModelo.GET(new NextRequest(`http://localhost:3000/api/finance/extrato/modelo?churchId=${cid}&bancoId=${banco.id}`, { headers: { Authorization: `Bearer ${token}` } }));
  const csvModelo = (await resModelo.text()).replace(/^\uFEFF/, '');
  const linhasModelo = csvModelo.trim().split(/\r?\n/);
  ok('baixa o modelo CSV (cabeçalho + lançamentos da igreja + 2 novos)', resModelo.status === 200 && linhasModelo[0] === 'Data;Histórico;Documento;Valor' && linhasModelo.filter((l) => l.includes('EXEMPLO NOVO')).length === 2, csvModelo.slice(0, 300));
  const existentesNoModelo = linhasModelo.length - 3;
  const antesPrevia = (await prisma.$queryRawUnsafe(`select count(*)::int as n from extrato_itens where church_id = $1::uuid`, cid))[0].n;
  const fPrevia = new FormData();
  fPrevia.append('arquivo', new File([csvModelo + '31/02/2026;LINHA COM DATA ERRADA;;10,00\r\n'], 'modelo-extrato.csv', { type: 'text/csv' }));
  fPrevia.append('churchId', cid); fPrevia.append('bancoId', banco.id); fPrevia.append('previa', '1');
  r = await chamar(rotaImportar.POST, 'POST', '/finance/extrato/importar', { form: fPrevia });
  const pv = r.corpo;
  const depoisPrevia = (await prisma.$queryRawUnsafe(`select count(*)::int as n from extrato_itens where church_id = $1::uuid`, cid))[0].n;
  ok('prévia não grava nada', r.status === 200 && antesPrevia === depoisPrevia, `${r.status} ${antesPrevia}→${depoisPrevia} ${JSON.stringify(r.corpo).slice(0, 200)}`);
  const novosPv = (pv?.itens || []).filter((i) => i.historico.includes('EXEMPLO NOVO'));
  const existPv = (pv?.itens || []).filter((i) => !i.historico.includes('EXEMPLO NOVO'));
  ok('prévia: os 2 novos sem par no Livro Caixa', novosPv.length === 2 && novosPv.every((i) => !i.par && !i.parOutraConta && !i.jaImportado), JSON.stringify(novosPv));
  ok(`prévia: os ${existentesNoModelo} do Livro Caixa reconhecidos como já existentes`, existPv.length === existentesNoModelo && existPv.every((i) => i.par || i.parOutraConta), JSON.stringify(existPv.map((i) => ({ h: i.historico, par: !!i.par, outra: !!i.parOutraConta }))));
  ok('prévia aponta a linha com data errada', (pv?.ignoradas || []).some((g) => /Data inválida/.test(g.motivo)), JSON.stringify(pv?.ignoradas));
  r = await chamar(rotaConferirIa.POST, 'POST', '/finance/extrato/conferir-ia', { json: { churchId: cid, itens: (pv?.itens || []).map((i) => ({ indice: i.indice, data: i.data, tipo: i.tipo, valor: i.valor, historico: i.historico, situacao: 'novo' })) } });
  ok('conferência por IA responde (ou diz por que está indisponível)', r.status === 200 && Array.isArray(r.corpo?.alertas) && (r.corpo?.disponivel || !!r.corpo?.motivo), JSON.stringify(r.corpo).slice(0, 200));
  // Confirmação como a tela faz: importa os ajustados, concilia os pares e lança os novos.
  const novoEditado = { ...novosPv[0], historico: `${novosPv[0]?.historico} (ajustado)` };
  const alvoPv = [...existPv.filter((i) => i.par), novoEditado, novosPv[1]].filter(Boolean);
  r = await chamar(rotaImportar.POST, 'POST', '/finance/extrato/importar', { json: { churchId: cid, bancoId: banco.id, arquivoNome: 'modelo-extrato.csv', formato: 'CSV', itens: alvoPv.map((i) => ({ chaveBase: i.chaveBase, data: i.data, valor: i.valor, tipo: i.tipo, historico: i.historico, documento: i.documento })) } });
  const idsPv = r.corpo?.itemIds || [];
  ok('confirma: grava só os conferidos e devolve o id de cada um', r.status === 200 && r.corpo?.novos === alvoPv.length && idsPv.every(Boolean), JSON.stringify(r.corpo));
  const paresPv = alvoPv.map((i, k) => ({ i, id: idsPv[k] })).filter((x) => x.i.par).map((x) => ({ itemId: x.id, livroCaixaId: x.i.par.id }));
  if (paresPv.length) {
    r = await chamar(rotaAcao.POST, 'POST', '/finance/extrato/acao', { json: { acao: 'conciliar_pares', churchId: cid, pares: paresPv } });
    ok(`concilia os ${paresPv.length} par(es) escolhidos na prévia`, r.status === 200 && r.corpo?.conciliados === paresPv.length, JSON.stringify(r.corpo));
  }
  const planoR = await prisma.$queryRawUnsafe(`select nome from plano_de_contas where ativo and tipo = 'RECEITA' order by nome limit 1`);
  const idNovoC = idsPv[alvoPv.indexOf(novoEditado)];
  r = await chamar(rotaAcao.POST, 'POST', '/finance/extrato/acao', { json: { acao: 'lancar', churchId: cid, itemIds: [idNovoC], planoReceita: planoR[0]?.nome } });
  const lancNovo = await prisma.$queryRawUnsafe(`select x.situacao, lc.favorecido from extrato_itens x join livro_caixa lc on lc.id = x.livro_caixa_id where x.id = $1::uuid`, idNovoC);
  ok('lança o novo no Livro Caixa com o histórico ajustado', r.status === 200 && lancNovo[0]?.situacao === 'LANCADO' && /\(ajustado\)/.test(lancNovo[0]?.favorecido || ''), JSON.stringify(lancNovo));
  fPrevia.set('arquivo', new File([csvModelo], 'modelo-extrato.csv', { type: 'text/csv' }));
  r = await chamar(rotaImportar.POST, 'POST', '/finance/extrato/importar', { form: fPrevia });
  const jaPv = (r.corpo?.itens || []).filter((i) => i.jaImportado).length;
  ok('nova prévia do mesmo arquivo mostra TODOS os confirmados como já importados (inclusive o editado)', jaPv === alvoPv.length, `${jaPv} de ${alvoPv.length}`);
  const editadoDeNovo = (r.corpo?.itens || []).find((i) => i.historico === novosPv[0]?.historico);
  ok('a linha editada na prévia não volta como nova ao reimportar o arquivo', editadoDeNovo?.jaImportado === true, JSON.stringify(editadoDeNovo));

  // Pareamento 1:1 guloso: dois créditos iguais (dias 10 e 12) e dois lançamentos (dias 10 e 11).
  // O lançamento do dia 11 é o mais próximo livre do movimento do dia 12: os dois têm par.
  await prisma.livroCaixa.create({ data: { churchId: cid, dataLancamento: new Date('2026-10-10T12:00:00Z'), valor: 333.33, tipo: 'RECEITA', favorecido: '[E2E] par A', bancoId: banco.id } });
  await prisma.livroCaixa.create({ data: { churchId: cid, dataLancamento: new Date('2026-10-11T12:00:00Z'), valor: 333.33, tipo: 'RECEITA', favorecido: '[E2E] par B', bancoId: banco.id } });
  r = await chamar(rotaImportar.POST, 'POST', '/finance/extrato/importar', { json: { churchId: cid, bancoId: banco.id, previa: true, arquivoNome: 'pares.csv', formato: 'CSV', itens: [
    { data: '2026-10-10', valor: 333.33, tipo: 'C', historico: 'PIX PAR A' }, { data: '2026-10-12', valor: 333.33, tipo: 'C', historico: 'PIX PAR B' }] } });
  const pp = r.corpo?.itens || [];
  ok('prévia: cada um dos 2 movimentos iguais ganha um lançamento diferente (nenhum vira "Novo")', pp.length === 2 && pp.every((i) => i.par) && pp[0].par.id !== pp[1].par.id, JSON.stringify(pp.map((i) => i.par)));

  console.log('\n5. Perfil de impressão e layout da carteirinha');
  r = await chamar(rotaConfig.POST, 'POST', '/finance/config-impressao', { json: { tipo: 'RECIBO', nome: 'Térmica 80', papel: 'BOBINA80', papelLarguraMm: 80, papelAlturaMm: null, vias: 2, padrao: true, ativo: true } });
  ok('grava perfil de recibo em bobina 80 mm', r.status === 200 || r.status === 201, JSON.stringify(r.corpo));
  r = await chamar(rotaConfig.GET, 'GET', '/finance/config-impressao?tipo=RECIBO');
  const perfil = (r.corpo?.perfis || [])[0];
  ok('lê o perfil (bobina sem altura, 2 vias, padrão)', perfil?.papelAlturaMm === null && perfil?.vias === 2 && perfil?.padrao === true, JSON.stringify(perfil));
  r = await chamar(rotaConfig.POST, 'POST', '/finance/config-impressao', { json: { tipo: 'CARTEIRINHA', nome: 'Grade errada', papel: 'A4', itemLarguraMm: 85.6, itemAlturaMm: 54, colunas: 5, linhas: 10 } });
  ok('recusa grade que não cabe na folha', r.status === 400, JSON.stringify(r.corpo));
  r = await chamar(rotaConfig.POST, 'POST', '/finance/config-impressao', { json: { tipo: 'CARTEIRINHA', nome: 'PVC', papel: 'A4', itemLarguraMm: 85.6, itemAlturaMm: 54, colunas: 2, linhas: 5, padrao: true, ativo: true } });
  const perfilCart = r.corpo?.id;
  ok('grava perfil de carteirinha', !!perfilCart, JSON.stringify(r.corpo));
  const { data: modelo, error: eMod } = await admin.from('tbcarteirinha').insert({ nome: `[E2E] Modelo ${SUFIXO}`, tipo: `[E2E] Modelo ${SUFIXO}`, largura: 85.6, altura: 54, ativo: true }).select('id').single();
  if (eMod) throw new Error(eMod.message);
  criados.modeloId = modelo.id;
  r = await chamar(rotaLayout.PUT, 'PUT', `/credential-models/${modelo.id}/layout`, {
    params: { id: String(modelo.id) },
    json: { layoutFrente: [{ campo: 'nome', x: 30, y: 14, largura: 50, fontePt: 9, negrito: true }, { campo: 'inexistente', x: 1, y: 1 }], layoutVerso: [], configImpressaoId: perfilCart },
  });
  ok('salva layout (campo desconhecido descartado)', r.status === 200 && r.corpo?.layoutFrente?.length === 1, JSON.stringify(r.corpo));
  const salvo = await prisma.$queryRawUnsafe(`select layout_frente, config_impressao_id::text as perfil from tbcarteirinha where id = $1`, modelo.id);
  ok('layout e perfil gravados no modelo', salvo[0]?.layout_frente?.[0]?.campo === 'nome' && salvo[0]?.perfil === perfilCart, JSON.stringify(salvo));
  r = await chamar(rotaConfig.DELETE, 'DELETE', `/finance/config-impressao?id=${perfilCart}`);
  const solto = await prisma.$queryRawUnsafe(`select config_impressao_id from tbcarteirinha where id = $1`, modelo.id);
  ok('excluir o perfil solta o modelo', r.status === 200 && solto[0]?.config_impressao_id === null, `${r.status} ${JSON.stringify(solto)}`);
}

try {
  await main();
} catch (e) {
  falhas++;
  console.log('  ERRO', e instanceof Error ? e.stack : e);
} finally {
  if (KEEP) console.log(`\n(--keep) dados mantidos: campo ${criados.campoId}`);
  else await limpar().catch((e) => console.log('  (limpeza)', e.message));
  console.log(`\n${passos - falhas}/${passos} ok${falhas ? ` — ${falhas} falha(s)` : ''}`);
  await prisma.$disconnect();
  process.exit(falhas ? 1 : 0);
}
