import { NextRequest, NextResponse } from 'next/server';
import { withAuth, type AuthUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { caixaAberto, podeIgreja } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JANELA_DIAS = 3;
const MAX_ITENS = 1000;
/** Marca no lançamento criado a partir do extrato (é por ela que o "desfazer" sabe que pode excluir). */
const OBS_EXTRATO = 'Lançado a partir do extrato bancário';

const PERMISSAO: Record<string, string> = {
  conciliar: 'extrato_bancario.conciliacao.conciliar',
  conciliar_sugestoes: 'extrato_bancario.conciliacao.conciliar',
  conciliar_pares: 'extrato_bancario.conciliacao.conciliar',
  lancar: 'extrato_bancario.conciliacao.lancar',
  remover: 'extrato_bancario.conciliacao.remover',
  restaurar: 'extrato_bancario.conciliacao.remover',
  desfazer: 'extrato_bancario.conciliacao.desfazer',
};

const erro = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

/**
 * POST { churchId, acao, ... }
 *  conciliar            { itemId, livroCaixaId }   liga o movimento a um lançamento existente
 *  conciliar_sugestoes  { itemIds }                aceita as sugestões automáticas
 *  conciliar_pares      { pares: [{itemId, livroCaixaId}] }  concilia os pares escolhidos na prévia da importação
 *  lancar               { itemIds, planoReceita?, planoDespesa?, formaPg?, departamentoId? }
 *                                                  cria o lançamento no livro caixa
 *  remover / restaurar  { itemIds }                tira (ou devolve) o movimento da conciliação
 *  desfazer             { itemIds }                volta para pendente (lançamento criado aqui é excluído)
 */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const b = await req.json().catch(() => ({}));
    const acao = String(b.acao || '');
    if (!PERMISSAO[acao]) return erro('Ação inválida.');
    const negado = await exigirPermissao(user, PERMISSAO[acao]);
    if (negado) return negado;
    const churchId = typeof b.churchId === 'string' ? b.churchId : '';
    if (!UUID.test(churchId)) return erro('Informe a igreja.');
    if (!(await podeIgreja(user, churchId))) return erro('Você não tem acesso a este caixa.', 403);
    const nome = user.fullName || user.email || 'Usuário';
    const ids: string[] = Array.isArray(b.itemIds) ? b.itemIds.filter((i: unknown) => typeof i === 'string' && UUID.test(i)).slice(0, MAX_ITENS) : [];

    if (acao === 'conciliar') return conciliar(churchId, String(b.itemId || ''), String(b.livroCaixaId || ''), user, nome);
    if (acao === 'conciliar_pares') return conciliarPares(churchId, b.pares, user, nome);
    if (!ids.length) return erro('Selecione ao menos um movimento.');

    if (acao === 'conciliar_sugestoes') {
      // Cada movimento pega o lançamento mais próximo; cada lançamento vai para
      // um movimento só (o mais próximo dele). O que sobrar continua pendente.
      const n = await prisma.$executeRawUnsafe(
        `with cand as (
           select x.id as xid, l.id as lid,
                  row_number() over (partition by x.id order by abs(l.data_lancamento - x.data), (l.banco_id is not distinct from x.banco_id) desc, l.created_at) as rx,
                  row_number() over (partition by l.id order by abs(l.data_lancamento - x.data), x.created_at) as rl
             from extrato_itens x
             join livro_caixa l on l.church_id = x.church_id and l.deleted_at is null and l.valor = x.valor
                  and l.tipo = case when x.tipo = 'C' then 'RECEITA' else 'DESPESA' end
                  and l.data_lancamento between x.data - ${JANELA_DIAS} and x.data + ${JANELA_DIAS}
                  and (l.banco_id is null or l.banco_id is not distinct from x.banco_id)
            where x.church_id = $1::uuid and x.id = any($2::uuid[]) and x.situacao = 'PENDENTE'
              and not exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id)
         )
         update extrato_itens x set situacao = 'CONCILIADO', livro_caixa_id = c.lid, tratado_por = $3::uuid, tratado_por_nome = $4, tratado_em = now()
           from cand c where c.xid = x.id and c.rx = 1 and c.rl = 1`,
        churchId, ids, user.id, nome);
      return NextResponse.json({ ok: true, conciliados: n, semPar: ids.length - n });
    }

    if (acao === 'remover' || acao === 'restaurar') {
      const n = await prisma.$executeRawUnsafe(
        `update extrato_itens set situacao = $4, tratado_por = $5::uuid, tratado_por_nome = $6, tratado_em = now()
          where church_id = $1::uuid and id = any($2::uuid[]) and situacao = $3`,
        churchId, ids, acao === 'remover' ? 'PENDENTE' : 'REMOVIDO', acao === 'remover' ? 'REMOVIDO' : 'PENDENTE', user.id, nome);
      return NextResponse.json({ ok: true, alterados: n });
    }

    if (acao === 'desfazer') return desfazer(churchId, ids, user, nome);
    return lancar(churchId, ids, b, user, nome);
  });
}

/**
 * Pares vindos da prévia da importação. Mesmas travas do conciliar manual
 * (sentido, valor, lançamento livre), numa consulta só: o par que não passa
 * fica pendente e entra na contagem de recusados.
 */
async function conciliarPares(churchId: string, lista: unknown, user: AuthUser, nome: string) {
  const vistosLc = new Set<string>();
  const pares = (Array.isArray(lista) ? lista : []).slice(0, MAX_ITENS)
    .map((p) => p as { itemId?: unknown; livroCaixaId?: unknown })
    .map((p) => ({ x: String(p.itemId ?? ''), l: String(p.livroCaixaId ?? '') }))
    .filter((p) => UUID.test(p.x) && UUID.test(p.l) && !vistosLc.has(p.l) && vistosLc.add(p.l));
  if (!pares.length) return erro('Nenhum par para conciliar.');
  const n = await prisma.$executeRawUnsafe(
    `update extrato_itens x set situacao = 'CONCILIADO', livro_caixa_id = p.lid, tratado_por = $4::uuid, tratado_por_nome = $5, tratado_em = now()
       from unnest($2::uuid[], $3::uuid[]) as p(xid, lid)
       join livro_caixa l on l.id = p.lid and l.church_id = $1::uuid and l.deleted_at is null
      where x.id = p.xid and x.church_id = $1::uuid and x.situacao = 'PENDENTE'
        and l.valor = x.valor and l.tipo = case when x.tipo = 'C' then 'RECEITA' else 'DESPESA' end
        and not exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id)`,
    churchId, pares.map((p) => p.x), pares.map((p) => p.l), user.id, nome);
  return NextResponse.json({ ok: true, conciliados: n, recusados: pares.length - n });
}

async function conciliar(churchId: string, itemId: string, lcId: string, user: AuthUser, nome: string) {
  if (!UUID.test(itemId) || !UUID.test(lcId)) return erro('Escolha o movimento e o lançamento.');
  const [par] = await prisma.$queryRawUnsafe<Array<{ ok_tipo: boolean; ok_valor: boolean; ocupado: boolean }>>(
    `select (l.tipo = case when x.tipo = 'C' then 'RECEITA' else 'DESPESA' end) as ok_tipo, (l.valor = x.valor) as ok_valor,
            exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id) as ocupado
       from extrato_itens x join livro_caixa l on l.id = $3::uuid and l.church_id = x.church_id and l.deleted_at is null
      where x.id = $2::uuid and x.church_id = $1::uuid and x.situacao = 'PENDENTE'`, churchId, itemId, lcId);
  if (!par) return erro('Movimento ou lançamento não encontrado (ou o movimento não está mais pendente).', 404);
  if (!par.ok_tipo) return erro('Crédito do banco só concilia com receita, e débito com despesa.');
  if (!par.ok_valor) return erro('O valor do lançamento é diferente do valor do banco.');
  if (par.ocupado) return erro('Este lançamento já está conciliado com outro movimento.', 409);
  await prisma.$executeRawUnsafe(
    `update extrato_itens set situacao = 'CONCILIADO', livro_caixa_id = $3::uuid, tratado_por = $4::uuid, tratado_por_nome = $5, tratado_em = now()
      where id = $2::uuid and church_id = $1::uuid and situacao = 'PENDENTE'`, churchId, itemId, lcId, user.id, nome);
  return NextResponse.json({ ok: true });
}

async function lancar(churchId: string, ids: string[], b: Record<string, unknown>, user: AuthUser, nome: string) {
  const itens = await prisma.$queryRawUnsafe<Array<{ tipo: string; data: Date }>>(
    `select tipo, data from extrato_itens where church_id = $1::uuid and id = any($2::uuid[]) and situacao = 'PENDENTE'`, churchId, ids);
  if (!itens.length) return erro('Nenhum dos movimentos está pendente.', 409);
  const temC = itens.some((i) => i.tipo === 'C'), temD = itens.some((i) => i.tipo === 'D');
  const planoReceita = typeof b.planoReceita === 'string' ? b.planoReceita.trim() : '';
  const planoDespesa = typeof b.planoDespesa === 'string' ? b.planoDespesa.trim() : '';
  if (temC && !planoReceita) return erro('Escolha o plano de contas das entradas.');
  if (temD && !planoDespesa) return erro('Escolha o plano de contas das saídas.');
  // O plano tem que existir com o tipo certo (o livro caixa guarda o nome).
  const planos = await prisma.$queryRawUnsafe<Array<{ nome: string; tipo: string }>>(
    `select nome, tipo from plano_de_contas where ativo and nome = any($1::text[])`, [planoReceita, planoDespesa].filter(Boolean));
  if (temC && !planos.some((p) => p.nome === planoReceita && p.tipo === 'RECEITA')) return erro('Plano de entradas inválido.');
  if (temD && !planos.some((p) => p.nome === planoDespesa && p.tipo === 'DESPESA')) return erro('Plano de saídas inválido.');
  const formaPg = typeof b.formaPg === 'string' && b.formaPg.trim() ? b.formaPg.trim().slice(0, 100) : null;
  const departamentoId = typeof b.departamentoId === 'string' && UUID.test(b.departamentoId) ? b.departamentoId : null;

  // Caixa fechado não recebe lançamento — mesma trava da tela de lançamento.
  const dias = [...new Set(itens.map((i) => i.data.toISOString().slice(0, 10)))];
  for (const d of dias) {
    if (!(await caixaAberto(churchId, d))) return erro(`O caixa está fechado para ${d.split('-').reverse().join('/')}. Reabra o mês antes de lançar.`, 409);
  }

  const n = await prisma.$executeRawUnsafe(
    `with alvo as (
       select gen_random_uuid() as novo, x.* from extrato_itens x
        where x.church_id = $1::uuid and x.id = any($2::uuid[]) and x.situacao = 'PENDENTE'
     ),
     ins as (
       insert into livro_caixa (id, church_id, data_lancamento, tipo, valor, plano_de_conta, categoria, forma_pg, num_doc, referencia, favorecido,
                                obs, banco_id, departamento_id, operador, operador_id, created_by)
       select a.novo, a.church_id, a.data, case when a.tipo = 'C' then 'RECEITA' else 'DESPESA' end, a.valor,
              case when a.tipo = 'C' then $3 else $4 end, case when a.tipo = 'C' then $3 else $4 end, $5, a.documento,
              left(a.historico, 250), left(a.historico, 255), $6, a.banco_id, $7::uuid, $8, $9::uuid, $9::uuid
         from alvo a
       returning id
     )
     update extrato_itens x set situacao = 'LANCADO', livro_caixa_id = a.novo, tratado_por = $9::uuid, tratado_por_nome = $8, tratado_em = now()
       from alvo a where a.id = x.id`,
    churchId, ids, planoReceita || null, planoDespesa || null, formaPg, OBS_EXTRATO, departamentoId, nome, user.id);
  return NextResponse.json({ ok: true, lancados: n });
}

async function desfazer(churchId: string, ids: string[], user: AuthUser, nome: string) {
  const itens = await prisma.$queryRawUnsafe<Array<{ id: string; situacao: string; lc: string | null; data_lc: Date | null; obs: string | null }>>(
    `select x.id::text, x.situacao, x.livro_caixa_id::text as lc, l.data_lancamento as data_lc, l.obs
       from extrato_itens x left join livro_caixa l on l.id = x.livro_caixa_id
      where x.church_id = $1::uuid and x.id = any($2::uuid[]) and x.situacao in ('CONCILIADO', 'LANCADO')`, churchId, ids);
  if (!itens.length) return erro('Nenhum dos movimentos está conciliado ou lançado.', 409);
  // LANCADO só é gravado pelo "lançar" daqui: a situação já prova que o
  // lançamento nasceu do extrato (o obs é editável e não serve de prova).
  const criadosAqui = itens.filter((i) => i.situacao === 'LANCADO' && i.lc);
  for (const d of [...new Set(criadosAqui.map((i) => i.data_lc!.toISOString().slice(0, 10)))]) {
    if (!(await caixaAberto(churchId, d))) return erro(`O caixa está fechado para ${d.split('-').reverse().join('/')}. Reabra o mês antes de desfazer.`, 409);
  }
  await prisma.$transaction([
    prisma.$executeRawUnsafe(
      `update extrato_itens set situacao = 'PENDENTE', livro_caixa_id = null, tratado_por = $3::uuid, tratado_por_nome = $4, tratado_em = now()
        where church_id = $1::uuid and id = any($2::uuid[])`, churchId, itens.map((i) => i.id), user.id, nome),
    // Exclusão lógica, igual à da tela do livro caixa.
    prisma.$executeRawUnsafe(
      `update livro_caixa set deleted_at = now(), deletado_por = $3 where church_id = $1::uuid and id = any($2::uuid[]) and deleted_at is null`,
      churchId, criadosAqui.map((i) => i.lc), nome),
  ]);
  return NextResponse.json({ ok: true, desfeitos: itens.length, lancamentosExcluidos: criadosAqui.length });
}
