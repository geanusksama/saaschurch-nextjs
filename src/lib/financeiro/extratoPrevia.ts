import { prisma } from '@/lib/prisma';
import { isPastMonth } from '@/lib/helpers';
import { basesDasChaves, chaveDaBase, data as lerData, type ItemExtrato } from '@/lib/financeiro/extrato';

/**
 * Prévia da importação do extrato (nada é gravado aqui). Para cada movimento:
 *  - se já foi importado antes (mesma chave de duplicidade);
 *  - se já existe no Livro Caixa: o mesmo par que o "Conciliar sugeridos"
 *    escolheria (mesmo valor e sentido, até 3 dias, conta igual ou sem conta);
 *  - se existe lançamento igual só em OUTRA conta (alerta, não concilia);
 *  - plano de contas sugerido pelo histórico de lançamentos parecidos;
 *  - alertas de conferência (data futura/antiga, fora do período, valor fora
 *    do padrão, repetido no arquivo, caixa fechado...).
 */

export const JANELA_DIAS = 3;

export type ParLivro = { id: string; data: string; plano: string | null; favorecido: string | null; conta: string | null };
export type ItemPrevia = ItemExtrato & {
  indice: number;
  /** Parte da chave de duplicidade vinda do arquivo (ver basesDasChaves). */
  chaveBase: string;
  jaImportado: boolean;
  par: ParLivro | null;
  parOutraConta: ParLivro | null;
  planoSugerido: string | null;
  caixaFechado: boolean;
  alertas: string[];
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const hojeBrasilia = () => iso(new Date(Date.now() - 3 * 3600 * 1000));
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Valida e normaliza os movimentos vindos da tabela da prévia (a pessoa pode ter editado). */
export function itensDoCorpo(lista: unknown): { itens: ItemExtrato[]; bases: Array<string | null>; erros: string[] } {
  const erros: string[] = [];
  const itens: ItemExtrato[] = [];
  const bases: Array<string | null> = [];
  if (!Array.isArray(lista)) return { itens, bases, erros: ['Envie os movimentos.'] };
  lista.slice(0, 5000).forEach((x, n) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const dt = lerData(String(o.data ?? ''));
    const valor = Math.round(Math.abs(Number(o.valor)) * 100) / 100;
    const tipo = o.tipo === 'C' || o.tipo === 'D' ? o.tipo : null;
    const historico = String(o.historico ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!dt) erros.push(`Linha ${n + 1}: data inválida.`);
    if (!Number.isFinite(valor) || valor <= 0) erros.push(`Linha ${n + 1}: valor inválido.`);
    if (!tipo) erros.push(`Linha ${n + 1}: escolha Entrada ou Saída.`);
    if (!dt || !tipo || !Number.isFinite(valor) || valor <= 0) return;
    bases.push(typeof o.chaveBase === 'string' && o.chaveBase.length > 0 && o.chaveBase.length <= 1000 ? o.chaveBase : null);
    itens.push({
      data: dt, valor, tipo, historico: historico || 'Movimento',
      documento: String(o.documento ?? '').trim().slice(0, 100) || null,
      identificador: String(o.identificador ?? '').trim().slice(0, 255) || null,
    });
  });
  return { itens, bases, erros };
}

export async function montarPrevia(churchId: string, bancoId: string | null, itens: ItemExtrato[], periodo: { de: string | null; ate: string | null }, basesOriginais?: Array<string | null>): Promise<ItemPrevia[]> {
  if (!itens.length) return [];
  const bases = basesDasChaves(itens).map((b, n) => basesOriginais?.[n] || b);
  const chaves = bases.map((b) => chaveDaBase(bancoId, b));

  // 1. Já importados (só dá para saber com a conta escolhida: a chave inclui a conta).
  const jaImportadas = new Set<string>();
  if (bancoId) {
    const r = await prisma.$queryRawUnsafe<Array<{ chave: string }>>(
      `select chave from extrato_itens where church_id = $1::uuid and chave = any($2::text[])`, churchId, chaves);
    r.forEach((x) => jaImportadas.add(x.chave));
  }

  // 2. Par no Livro Caixa: um lançamento para cada movimento e vice-versa
  // (1:1), o mais próximo na data. Lançamento já conciliado com outro
  // movimento não serve. "mesma" = conta igual (ou lançamento sem conta).
  // A atribuição é gulosa pela menor distância: quando o lançamento mais
  // próximo de um movimento já foi tomado, ele fica com o próximo livre —
  // senão apareceria como "Novo" e seria lançado em duplicidade.
  const cands = await prisma.$queryRawUnsafe<Array<{ ord: number; mesma: boolean; id: string; data: Date; plano: string | null; favorecido: string | null; conta: string | null; dist: number; criado: Date }>>(
    `with x as (
       select * from unnest($2::int[], $3::date[], $4::numeric[], $5::text[]) as x(ord, data, valor, tipo)
     )
     select x.ord, (l.banco_id is null or l.banco_id is not distinct from $6::uuid) as mesma,
            l.id::text, l.data_lancamento as data, l.plano_de_conta as plano, l.favorecido, b.nome as conta,
            abs(l.data_lancamento - x.data)::int as dist, l.created_at as criado
       from x
       join livro_caixa l on l.church_id = $1::uuid and l.deleted_at is null and l.valor = x.valor
            and l.tipo = case when x.tipo = 'C' then 'RECEITA' else 'DESPESA' end
            and l.data_lancamento between x.data - ${JANELA_DIAS} and x.data + ${JANELA_DIAS}
       left join bancos b on b.id = l.banco_id
      where not exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id)`,
    churchId, itens.map((_, i) => i), itens.map((i) => i.data), itens.map((i) => i.valor), itens.map((i) => i.tipo), bancoId);
  const ordenados = [...cands].sort((a, b) => a.dist - b.dist || +a.criado - +b.criado || a.ord - b.ord);
  const parDe = new Map<number, ParLivro>(), outraDe = new Map<number, ParLivro>();
  const usados = new Set<string>(), usadosOutra = new Set<string>();
  for (const p of ordenados) {
    const ord = Number(p.ord);
    const [mapa, uso] = p.mesma ? [parDe, usados] : [outraDe, usadosOutra];
    if (mapa.has(ord) || uso.has(p.id)) continue;
    mapa.set(ord, { id: p.id, data: iso(p.data), plano: p.plano, favorecido: p.favorecido, conta: p.conta });
    uso.add(p.id);
  }

  // 3. Plano sugerido: o mais usado em lançamentos do mesmo sentido com o
  // mesmo começo de histórico/favorecido (últimos 2 anos).
  // Mesma normalização dos dois lados: minúsculas, espaços colapsados (sem tirar acento: o banco não tem unaccent garantido).
  const prefixos = itens.map((i) => i.historico.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 30));
  const sugestoes = await prisma.$queryRawUnsafe<Array<{ prefixo: string; tipo: string; plano: string }>>(
    `with p as (select distinct * from unnest($2::text[], $3::text[]) as p(prefixo, tipo) where length(prefixo) >= 4)
     select distinct on (p.prefixo, p.tipo) p.prefixo, p.tipo, l.plano_de_conta as plano
       from p join livro_caixa l on l.church_id = $1::uuid and l.deleted_at is null and l.plano_de_conta is not null
            and l.tipo = case when p.tipo = 'C' then 'RECEITA' else 'DESPESA' end
            and l.data_lancamento >= current_date - 730
            and left(lower(regexp_replace(trim(coalesce(nullif(l.favorecido, ''), l.referencia, '')), '\\s+', ' ', 'g')), 30) = p.prefixo
      group by p.prefixo, p.tipo, l.plano_de_conta
      order by p.prefixo, p.tipo, count(*) desc`,
    churchId, prefixos, itens.map((i) => i.tipo));
  const planoDe = new Map(sugestoes.map((s) => [`${s.prefixo}|${s.tipo}`, s.plano]));

  // 4. Caixa fechado por mês (mesma regra de caixaAberto, numa consulta só).
  const meses = [...new Set(itens.map((i) => i.data.slice(0, 7)))];
  const status = await prisma.$queryRawUnsafe<Array<{ mes: string; permanente: boolean; status: string | null; allow_until: Date | null }>>(
    `select m.mes, c.cashbook_permanent_open as permanente, s.status, s.allow_until
       from churches c cross join unnest($2::text[]) as m(mes)
       left join church_cashbook_status s on s.church_id = c.id
            and s.reference_year = split_part(m.mes, '-', 1)::int and s.reference_month = split_part(m.mes, '-', 2)::int
      where c.id = $1::uuid`, churchId, meses);
  const statusDe = new Map(status.map((s) => [s.mes, s]));
  const fechado = (dia: string) => {
    const s = statusDe.get(dia.slice(0, 7));
    if (!s) return false;
    if (s.permanente) return false;
    const st = String(s.status || (isPastMonth(Number(dia.slice(0, 4)), Number(dia.slice(5, 7))) ? 'CLOSED' : 'OPEN')).toUpperCase();
    if (st === 'OPEN') return false;
    return !(s.allow_until && iso(s.allow_until) >= dia);
  };

  // 5. Alertas de conferência.
  const hoje = hojeBrasilia();
  const antigo = iso(new Date(Date.now() - 400 * 86400000));
  const repet = new Map<string, number>();
  itens.forEach((i) => { const k = `${i.data}|${i.valor}|${i.tipo}|${sem(i.historico)}`; repet.set(k, (repet.get(k) ?? 0) + 1); });
  const valoresOrdenados = (t: 'C' | 'D') => itens.filter((i) => i.tipo === t).map((i) => i.valor).sort((a, b) => a - b);
  const mediana = { C: valoresOrdenados('C'), D: valoresOrdenados('D') };
  const med = (t: 'C' | 'D') => { const v = mediana[t]; return v.length >= 5 ? v[Math.floor(v.length / 2)] : null; };

  return itens.map((i, n) => {
    const alertas: string[] = [];
    if (i.data > hoje) alertas.push('Data no futuro: confira se o banco não trocou dia e mês.');
    else if (i.data < antigo) alertas.push('Data com mais de um ano: confira o ano.');
    if ((periodo.de && i.data < periodo.de) || (periodo.ate && i.data > periodo.ate)) alertas.push('Fora do período informado no próprio arquivo.');
    const m = med(i.tipo);
    if (m && i.valor >= m * 10 && i.valor >= 1000) alertas.push(`Valor bem acima do comum neste arquivo (mediana ${m.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`);
    if (!i.historico || i.historico === 'Movimento') alertas.push('Sem histórico: o arquivo não trouxe a descrição.');
    if ((repet.get(`${i.data}|${i.valor}|${i.tipo}|${sem(i.historico)}`) ?? 0) > 1) alertas.push('Repetido no próprio arquivo (mesma data, valor e histórico): confira se não é duplicado.');
    const outra = parDe.has(n) ? null : outraDe.get(n) ?? null;
    if (outra) alertas.push(`Existe lançamento igual em outra conta (${outra.conta || 'sem nome'}) em ${outra.data.split('-').reverse().join('/')}: confira antes de lançar de novo.`);
    const caixaFechado = fechado(i.data);
    if (caixaFechado && !parDe.has(n)) alertas.push('Caixa fechado neste mês: dá para importar, mas não para lançar no Livro Caixa sem reabrir.');
    return {
      ...i, indice: n, chaveBase: bases[n],
      jaImportado: jaImportadas.has(chaves[n]),
      par: parDe.get(n) ?? null,
      parOutraConta: outra,
      planoSugerido: planoDe.get(`${prefixos[n]}|${i.tipo}`) ?? null,
      caixaFechado, alertas,
    };
  });
}
