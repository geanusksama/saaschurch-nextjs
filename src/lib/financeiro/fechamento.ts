import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { limitesDoMes, resumoPeriodo } from '@/lib/financeiro/saldos';

/**
 * Retrato do mês (financeiro_fechamentos). Um fechamento só no sistema: o
 * "Fechar" da tela Abertura e Fechamento de Caixa grava o retrato e o status
 * CLOSED; o "Abrir" estorna o retrato.
 */
export async function registrarFechamento(churchId: string, ano: number, mes: number, userId: string | null, nome: string, observacao: string | null, travarCaixa = true) {
  const { de, ate } = limitesDoMes(ano, mes);
  const r = await resumoPeriodo(churchId, de, ate);
  const contas = JSON.stringify(r.contas.map((c) => ({ bancoId: c.bancoId, conta: c.conta, saldo: c.saldo })));
  const insere = prisma.$executeRawUnsafe(
    `insert into financeiro_fechamentos (church_id, ano, mes, saldo_anterior, receitas, despesas, saldo_final, saldos_contas, situacao, observacao, fechado_por, fechado_por_nome, fechado_em, estornado_por, estornado_por_nome, estornado_em)
     values ($1::uuid, $2::int, $3::int, $4, $5, $6, $7, $8::jsonb, 'FECHADO', $9, $10::uuid, $11, now(), null, null, null)
     on conflict (church_id, ano, mes) do update set saldo_anterior = excluded.saldo_anterior, receitas = excluded.receitas, despesas = excluded.despesas,
       saldo_final = excluded.saldo_final, saldos_contas = excluded.saldos_contas, situacao = 'FECHADO', observacao = excluded.observacao,
       fechado_por = excluded.fechado_por, fechado_por_nome = excluded.fechado_por_nome, fechado_em = now(),
       estornado_por = null, estornado_por_nome = null, estornado_em = null, updated_at = now()`,
    churchId, ano, mes, r.saldoAnterior, r.receitas, r.despesas, r.saldoFinal, contas, observacao, userId, nome);
  if (!travarCaixa) { await insere; return r; }
  await prisma.$transaction([
    insere,
    prisma.$executeRawUnsafe(
      `insert into church_cashbook_status (id, church_id, reference_year, reference_month, status, allow_until, notes, updated_by, created_at, updated_at)
       values ($1::uuid, $2::uuid, $3::int, $4::int, 'CLOSED', null, $5, $6::uuid, now(), now())
       on conflict (church_id, reference_year, reference_month) do update set status = 'CLOSED', allow_until = null, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now()`,
      randomUUID(), churchId, ano, mes, `Fechamento do mês por ${nome}`, userId),
  ]);
  return r;
}

/**
 * Marca como estornados os retratos FECHADO das igrejas/meses informados.
 * Mesma regra de /finance/fechamentos: só estorna se não houver mês seguinte
 * ainda FECHADO fora da seleção (senão quebra a corrente saldo final → anterior).
 */
export async function estornarFechamentos(churchIds: string[], ano: number, meses: number[], userId: string | null, nome: string) {
  if (!churchIds.length || !meses.length) return 0;
  return prisma.$executeRawUnsafe(
    `update financeiro_fechamentos f set situacao = 'ESTORNADO', estornado_por = $4::uuid, estornado_por_nome = $5, estornado_em = now(), updated_at = now()
      where f.church_id = any($1::uuid[]) and f.ano = $2::int and f.mes = any($3::int[]) and f.situacao = 'FECHADO'
        and not exists (select 1 from financeiro_fechamentos p where p.church_id = f.church_id and p.situacao = 'FECHADO'
          and (p.ano > f.ano or (p.ano = f.ano and p.mes > f.mes)) and not (p.ano = $2::int and p.mes = any($3::int[])))`,
    churchIds, ano, meses, userId, nome);
}

/** Roda `fn` em lotes de `n` ao mesmo tempo (fechar 100 igrejas de uma vez sem afogar o banco). */
export async function emLotes<T>(itens: T[], n: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < itens.length; i += n) await Promise.all(itens.slice(i, i + n).map(fn));
}
