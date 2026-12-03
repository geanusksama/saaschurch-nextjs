import { prisma } from '@/lib/prisma';
import type { AuthUser } from '@/lib/auth';
import { igrejaNoCampoAtivo } from '@/lib/campoAtivo';
import { isPastMonth, isRestrictedToOwnChurch } from '@/lib/helpers';

/**
 * Saldo acumulado do caixa — o que passa de um mês para o outro.
 *
 * Regra (igual à do sistema anterior das igrejas migradas): o saldo de uma
 * conta numa data é a soma de tudo o que entrou menos tudo o que saiu ANTES
 * daquela data. Quando a igreja registra um saldo de implantação para a conta
 * (financeiro_saldos_iniciais), ele substitui o histórico anterior: saldo =
 * valor da implantação + movimento a partir da data dela.
 *
 * "Conta" é o banco/caixa do lançamento (livro_caixa.banco_id); lançamento sem
 * banco cai na conta "Sem conta" (chave nula), que também aceita implantação.
 */

const ZERO = '00000000-0000-0000-0000-000000000000';
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export type SaldoConta = { bancoId: string | null; conta: string; tipoConta: string | null; saldo: number; implantacao: { data: string; valor: number } | null };

const n2 = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;
export const dataValida = (v: unknown): v is string => typeof v === 'string' && DATA.test(v) && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime());

/** A pessoa pode ver/mexer no caixa desta igreja? Campo ativo + igreja própria para perfis restritos. */
export async function podeIgreja(user: AuthUser, churchId: string): Promise<boolean> {
  if (isRestrictedToOwnChurch(user) && user.churchId && user.churchId !== churchId) return false;
  return igrejaNoCampoAtivo(user, churchId);
}

/**
 * Saldo de cada conta da igreja no início do dia `ate` (movimento com data < ate).
 * Uma consulta só, agrupada no banco.
 */
export async function saldosPorConta(churchId: string, ate: string): Promise<SaldoConta[]> {
  const linhas = await prisma.$queryRawUnsafe<Array<{ banco_id: string | null; conta: string | null; tipo_conta: string | null; saldo: unknown; imp_data: Date | null; imp_valor: unknown }>>(
    `with si as (
       select distinct on (coalesce(banco_id, '${ZERO}'::uuid)) coalesce(banco_id, '${ZERO}'::uuid) as k, data_saldo, valor
         from financeiro_saldos_iniciais
        where church_id = $1::uuid and data_saldo <= $2::date
        order by coalesce(banco_id, '${ZERO}'::uuid), data_saldo desc, created_at desc
     ),
     mov as (
       select coalesce(lc.banco_id, '${ZERO}'::uuid) as k,
              sum(case when lc.tipo = 'RECEITA' then lc.valor when lc.tipo = 'DESPESA' then -lc.valor else 0 end) as v
         from livro_caixa lc
         left join si on si.k = coalesce(lc.banco_id, '${ZERO}'::uuid)
        where lc.church_id = $1::uuid and lc.deleted_at is null and lc.data_lancamento < $2::date
          and (si.data_saldo is null or lc.data_lancamento >= si.data_saldo)
        group by 1
     ),
     junto as (
       select coalesce(m.k, si.k) as k, coalesce(si.valor, 0) + coalesce(m.v, 0) as saldo, si.data_saldo as imp_data, si.valor as imp_valor
         from mov m full join si on si.k = m.k
     )
     select nullif(j.k, '${ZERO}'::uuid)::text as banco_id, b.nome as conta, b.tipo_conta, j.saldo, j.imp_data, j.imp_valor
       from junto j left join bancos b on b.id = j.k
      order by b.nome nulls last`,
    churchId, ate,
  );
  return linhas.map((l) => ({
    bancoId: l.banco_id,
    conta: l.conta || 'Sem conta',
    tipoConta: l.tipo_conta,
    saldo: n2(l.saldo),
    implantacao: l.imp_data ? { data: l.imp_data.toISOString().slice(0, 10), valor: n2(l.imp_valor) } : null,
  }));
}

/** Entradas e saídas da igreja no intervalo [de, ate] (datas inclusivas). */
export async function movimentoPeriodo(churchId: string, de: string, ate: string) {
  const [r] = await prisma.$queryRawUnsafe<Array<{ receitas: unknown; despesas: unknown }>>(
    `select coalesce(sum(case when tipo = 'RECEITA' then valor else 0 end), 0) as receitas,
            coalesce(sum(case when tipo = 'DESPESA' then valor else 0 end), 0) as despesas
       from livro_caixa where church_id = $1::uuid and deleted_at is null
        and data_lancamento between $2::date and $3::date`,
    churchId, de, ate,
  );
  return { receitas: n2(r?.receitas), despesas: n2(r?.despesas) };
}

const soma = (cs: SaldoConta[]) => n2(cs.reduce((s, c) => s + c.saldo, 0));
const ehCaixa = (c: SaldoConta) => c.tipoConta === 'CAIXA_ESPECIE' || c.bancoId === null;

/** Saldo anterior, movimento e saldo final de um período, com a síntese Bancos/Caixa. */
export async function resumoPeriodo(churchId: string, de: string, ate: string) {
  const dia = new Date(`${ate}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + 1);
  const depois = dia.toISOString().slice(0, 10);
  const [anteriores, finais, mov] = await Promise.all([saldosPorConta(churchId, de), saldosPorConta(churchId, depois), movimentoPeriodo(churchId, de, ate)]);
  const saldoAnterior = soma(anteriores);
  const saldoFinal = soma(finais);
  // Implantação registrada DENTRO do período troca o histórico pelo valor
  // informado: a diferença aparece separada, para a conta fechar na tela.
  const ajusteImplantacao = n2(saldoFinal - (saldoAnterior + mov.receitas - mov.despesas));
  return {
    saldoAnterior,
    receitas: mov.receitas,
    despesas: mov.despesas,
    ajusteImplantacao,
    saldoFinal,
    contas: finais,
    sintese: { bancos: soma(finais.filter((c) => !ehCaixa(c))), caixa: soma(finais.filter(ehCaixa)), disponivel: saldoFinal },
  };
}

export function limitesDoMes(ano: number, mes: number) {
  const de = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return { de, ate: `${ano}-${String(mes).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}` };
}

/**
 * O caixa da igreja aceita lançamento nesta data? Mesma regra da rota
 * /api/finance/cash-status/check: aberto permanente, mês OPEN, liberação até
 * a data, ou mês corrente/futuro sem registro.
 */
export async function caixaAberto(churchId: string, dia: string): Promise<boolean> {
  const [r] = await prisma.$queryRawUnsafe<Array<{ permanente: boolean; status: string | null; allow_until: Date | null }>>(
    `select c.cashbook_permanent_open as permanente, s.status, s.allow_until
       from churches c left join church_cashbook_status s
         on s.church_id = c.id and s.reference_year = extract(year from $2::date)::int and s.reference_month = extract(month from $2::date)::int
      where c.id = $1::uuid`, churchId, dia);
  if (!r) return false;
  if (r.permanente) return true;
  const passado = isPastMonth(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)));
  const status = String(r.status || (passado ? 'CLOSED' : 'OPEN')).toUpperCase();
  if (status === 'OPEN') return true;
  return Boolean(r.allow_until && r.allow_until.toISOString().slice(0, 10) >= dia);
}
