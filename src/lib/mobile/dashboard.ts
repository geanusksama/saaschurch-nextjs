import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Painel Mobile › Dashboard: uso do app num mês (?mes=AAAA-MM, padrão o mês
 * corrente, fuso de Brasília). Só leitura, mesma permissão e mesmo escopo do
 * Painel (campo; secretário de igreja vê só a própria igreja).
 *
 * De onde vem cada número — o app ainda não grava histórico de uso:
 * - "Entraram no mês": auth.users.last_sign_in_at (o ÚLTIMO login de cada conta).
 *   Para o mês corrente é exato; para meses passados conta só quem não entrou depois.
 * - "Ativos agora" / horário de uso / aparelho: auth.sessions (o app renova a
 *   sessão enquanto está aberto; updated_at = último sinal do aparelho).
 * Se o banco não deixar ler o schema auth, esses blocos voltam null e a tela avisa.
 */
const TZ = 'America/Sao_Paulo';

function periodo(mes: string | null): { ini: string; fim: string; mes: string } {
  const agora = new Date();
  const padrao = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(agora).slice(0, 7);
  const m = mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : padrao;
  const [a, mm] = m.split('-').map(Number);
  const prox = mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`;
  return { ini: `${m}-01`, fim: `${prox}-01`, mes: m };
}

type Linha = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);

/** Sexo do cadastro do membro em códigos fixos (o cadastro guarda 'Masculino', 'MASCULINO', 'M', vazio...). */
const SEXO_SQL = Prisma.sql`case when m.id is null then 'VISITANTE'
  when upper(trim(m.gender)) in ('M', 'MASCULINO') then 'MASCULINO'
  when upper(trim(m.gender)) in ('F', 'FEMININO') then 'FEMININO'
  when m.gender is null or trim(m.gender) = '' then 'NAO_INFORMADO'
  else upper(trim(m.gender)) end`;

export async function montarDashboard(campoId: string, igreja: string | null, mesPedido: string | null) {
  const { ini, fim, mes } = periodo(mesPedido);
  const daIgreja = igreja ? Prisma.sql`and p.church_id = ${igreja}::uuid` : Prisma.empty;
  // Contas do escopo (não excluídas). Todas as consultas partem daqui.
  const perfis = Prisma.sql`select p.* from appv3_perfis p where p.campo_id = ${campoId}::uuid and p.excluido_em is null ${daIgreja}`;
  const ini_ = Prisma.sql`(${ini}::date::timestamp at time zone ${TZ})`;
  const fim_ = Prisma.sql`(${fim}::date::timestamp at time zone ${TZ})`;

  const [contas, criadasDia, porIgreja, sexo, idade, engaj] = await Promise.all([
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select count(*) total,
             count(*) filter (where criado_em >= ${ini_} and criado_em < ${fim_}) criadas_mes,
             count(*) filter (where acesso = 'PENDENTE') pendentes,
             count(*) filter (where acesso = 'APROVADO') aprovadas,
             count(*) filter (where acesso = 'RECUSADO') recusadas,
             count(*) filter (where member_id is not null) membros,
             count(*) filter (where member_id is null) visitantes
      from p`,
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select to_char(criado_em at time zone ${TZ}, 'YYYY-MM-DD') dia, count(*) qtd
      from p where criado_em >= ${ini_} and criado_em < ${fim_} group by 1 order by 1`,
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select coalesce(c.name, 'Sem igreja') igreja, count(*) contas,
             count(*) filter (where p.criado_em >= ${ini_} and p.criado_em < ${fim_}) criadas_mes
      from p left join churches c on c.id = p.church_id
      group by 1 order by contas desc limit 12`,
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select ${SEXO_SQL} sexo, count(*) qtd
      from p left join members m on m.id = p.member_id group by 1`,
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select case
               when m.birth_date is null then 'Não informado'
               when date_part('year', age(m.birth_date)) < 18 then 'Até 17'
               when date_part('year', age(m.birth_date)) < 30 then '18–29'
               when date_part('year', age(m.birth_date)) < 45 then '30–44'
               when date_part('year', age(m.birth_date)) < 60 then '45–59'
               else '60+' end faixa, count(*) qtd
      from p join members m on m.id = p.member_id group by 1`,
    prisma.$queryRaw<Linha[]>`
      with p as (${perfis})
      select
        (select count(*) from appv3_solicitacoes s join p on p.id = s.perfil_id where s.criado_em >= ${ini_} and s.criado_em < ${fim_}) solicitacoes,
        (select count(*) from appv3_contribuicoes s join p on p.id = s.perfil_id where s.criado_em >= ${ini_} and s.criado_em < ${fim_}) contribuicoes,
        (select count(*) from appv3_pedidos s join p on p.id = s.perfil_id where s.criado_em >= ${ini_} and s.criado_em < ${fim_}) pedidos,
        (select count(*) from appv3_ingressos s join p on p.id = s.perfil_id where s.criado_em >= ${ini_} and s.criado_em < ${fim_}) ingressos,
        (select count(*) from appv3_notificacao_leituras s join p on p.id = s.perfil_id where s.lida_em >= ${ini_} and s.lida_em < ${fim_}) leituras,
        (select count(*) from appv3_jogos_pontos s join p on p.id = s.perfil_id where s.criado_em >= ${ini_} and s.criado_em < ${fim_}) jogos`,
  ]);

  // Login e sessão vivem no schema auth do Supabase: se não der para ler, a tela avisa.
  let uso: null | {
    entraramMes: number; ativosAgora: number; ativos7d: number;
    entradasDia: Linha[]; horas: Linha[]; aparelhos: Linha[]; entraramIgreja: Linha[];
  } = null;
  try {
    const [resumo, entradasDia, horas, aparelhos, entraramIgreja] = await Promise.all([
      prisma.$queryRaw<Linha[]>`
        with p as (${perfis})
        select
          (select count(*) from p join auth.users u on u.id = p.auth_user_id where u.last_sign_in_at >= ${ini_} and u.last_sign_in_at < ${fim_}) entraram,
          (select count(distinct p.id) from p join auth.sessions s on s.user_id = p.auth_user_id where coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at) > now() - interval '15 minutes') agora,
          (select count(distinct p.id) from p join auth.sessions s on s.user_id = p.auth_user_id where coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at) > now() - interval '7 days') sete`,
      prisma.$queryRaw<Linha[]>`
        with p as (${perfis})
        select to_char(u.last_sign_in_at at time zone ${TZ}, 'YYYY-MM-DD') dia, count(*) qtd
        from p join auth.users u on u.id = p.auth_user_id
        where u.last_sign_in_at >= ${ini_} and u.last_sign_in_at < ${fim_} group by 1 order by 1`,
      prisma.$queryRaw<Linha[]>`
        with p as (${perfis})
        select extract(hour from coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at) at time zone ${TZ})::int hora, count(distinct p.id) qtd
        from p join auth.sessions s on s.user_id = p.auth_user_id
        where coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at) >= ${ini_} and coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at) < ${fim_}
        group by 1 order by 1`,
      prisma.$queryRaw<Linha[]>`
        -- Último aparelho de cada conta: não depende do mês escolhido.
        with p as (${perfis}),
        ult as (
          select distinct on (p.id) p.id, coalesce(s.user_agent, '') ua
          from p join auth.sessions s on s.user_id = p.auth_user_id
          order by p.id, s.updated_at desc nulls last
        )
        select case when ua ~* 'iphone|ipad|ios|darwin|cfnetwork' then 'iPhone'
                    when ua ~* 'android|okhttp' then 'Android'
                    when ua ~* 'dart' then 'App (sem identificação)'
                    when ua = '' then 'Não identificado'
                    else 'Navegador' end aparelho, count(*) qtd
        from ult group by 1 order by 2 desc`,
      prisma.$queryRaw<Linha[]>`
        with p as (${perfis})
        select coalesce(c.name, 'Sem igreja') igreja, count(*) qtd
        from p join auth.users u on u.id = p.auth_user_id left join churches c on c.id = p.church_id
        where u.last_sign_in_at >= ${ini_} and u.last_sign_in_at < ${fim_}
        group by 1 order by 2 desc limit 12`,
    ]);
    uso = {
      entraramMes: n(resumo[0]?.entraram), ativosAgora: n(resumo[0]?.agora), ativos7d: n(resumo[0]?.sete),
      entradasDia, horas, aparelhos, entraramIgreja,
    };
  } catch (e) {
    console.error('[mobile/dashboard] schema auth indisponível', (e as Error).message);
  }

  const c = contas[0] ?? {};
  return {
    mes,
    contas: {
      total: n(c.total), criadasMes: n(c.criadas_mes), pendentes: n(c.pendentes), aprovadas: n(c.aprovadas),
      recusadas: n(c.recusadas), membros: n(c.membros), visitantes: n(c.visitantes),
    },
    criadasDia: criadasDia.map((r) => ({ dia: String(r.dia), qtd: n(r.qtd) })),
    porIgreja: porIgreja.map((r) => ({ igreja: String(r.igreja), contas: n(r.contas), criadasMes: n(r.criadas_mes) })),
    sexo: sexo.map((r) => ({ sexo: String(r.sexo), qtd: n(r.qtd) })),
    idade: idade.map((r) => ({ faixa: String(r.faixa), qtd: n(r.qtd) })),
    engajamento: Object.fromEntries(Object.entries(engaj[0] ?? {}).map(([k, v]) => [k, n(v)])),
    uso: uso && {
      entraramMes: uso.entraramMes, ativosAgora: uso.ativosAgora, ativos7d: uso.ativos7d,
      entradasDia: uso.entradasDia.map((r) => ({ dia: String(r.dia), qtd: n(r.qtd) })),
      horas: uso.horas.map((r) => ({ hora: n(r.hora), qtd: n(r.qtd) })),
      aparelhos: uso.aparelhos.map((r) => ({ aparelho: String(r.aparelho), qtd: n(r.qtd) })),
      entraramIgreja: uso.entraramIgreja.map((r) => ({ igreja: String(r.igreja), qtd: n(r.qtd) })),
    },
  };
}

export type Dashboard = Awaited<ReturnType<typeof montarDashboard>>;

// ── Detalhe: as pessoas por trás de um número/barra/fatia do dashboard ─────

/** Ação no app → tabela e coluna de data (lista fechada: nada vem do cliente para o SQL). */
const ACOES: Record<string, { tabela: Prisma.Sql; col: Prisma.Sql }> = {
  solicitacoes: { tabela: Prisma.sql`appv3_solicitacoes`, col: Prisma.sql`criado_em` },
  contribuicoes: { tabela: Prisma.sql`appv3_contribuicoes`, col: Prisma.sql`criado_em` },
  pedidos: { tabela: Prisma.sql`appv3_pedidos`, col: Prisma.sql`criado_em` },
  ingressos: { tabela: Prisma.sql`appv3_ingressos`, col: Prisma.sql`criado_em` },
  leituras: { tabela: Prisma.sql`appv3_notificacao_leituras`, col: Prisma.sql`lida_em` },
  jogos: { tabela: Prisma.sql`appv3_jogos_pontos`, col: Prisma.sql`criado_em` },
};

export const DIMENSOES = [
  'todas', 'criadas_mes', 'criadas_dia', 'criadas_ate', 'entraram_mes', 'entradas_dia', 'ativos_agora', 'ativos_7d', 'hora',
  'aparelho', 'igreja', 'igreja_entraram', 'sexo', 'faixa', 'acesso', 'vinculo', 'acao',
] as const;
export type Dimensao = (typeof DIMENSOES)[number];

export class ErroDetalhe extends Error {}

/** Teto da lista do detalhe; acima disso a tela avisa que a lista foi cortada. */
export const LIMITE_PESSOAS = 5000;

/**
 * Lista as contas que formam um valor do dashboard. Usa os mesmos critérios das
 * consultas de montarDashboard, para a lista bater com o número do gráfico.
 * `motivo_em` / `motivo_qtd` dizem por que a pessoa está na lista.
 */
/** Dimensões que só existem com os dados de login/sessão (schema auth do Supabase). */
const PRECISA_AUTH = new Set(['entraram_mes', 'entradas_dia', 'ativos_agora', 'ativos_7d', 'hora', 'aparelho', 'igreja_entraram']);

export async function listarPessoas(campoId: string, igreja: string | null, mesPedido: string | null, dim: string, valor: string) {
  try {
    return await consultarPessoas(campoId, igreja, mesPedido, dim, valor, true);
  } catch (e) {
    if (e instanceof ErroDetalhe) throw e;
    // Igual ao dashboard: sem acesso ao schema auth, o resto continua funcionando.
    console.error('[mobile/dashboard/pessoas] schema auth indisponível', (e as Error).message);
    if (PRECISA_AUTH.has(dim)) throw new ErroDetalhe('Os dados de login e sessão não puderam ser lidos neste servidor.');
    return consultarPessoas(campoId, igreja, mesPedido, dim, valor, false);
  }
}

async function consultarPessoas(campoId: string, igreja: string | null, mesPedido: string | null, dim: string, valor: string, comAuth: boolean) {
  if (!(DIMENSOES as readonly string[]).includes(dim)) throw new ErroDetalhe('Detalhe desconhecido.');
  const { ini, fim, mes } = periodo(mesPedido);
  const daIgreja = igreja ? Prisma.sql`and p.church_id = ${igreja}::uuid` : Prisma.empty;
  const perfis = Prisma.sql`select p.* from appv3_perfis p where p.campo_id = ${campoId}::uuid and p.excluido_em is null ${daIgreja}`;
  const ini_ = Prisma.sql`(${ini}::date::timestamp at time zone ${TZ})`;
  const fim_ = Prisma.sql`(${fim}::date::timestamp at time zone ${TZ})`;
  const sinal = Prisma.sql`coalesce((s.refreshed_at at time zone 'UTC'), s.updated_at)`;
  const noMes = (col: Prisma.Sql) => Prisma.sql`${col} >= ${ini_} and ${col} < ${fim_}`;
  const dia = (col: Prisma.Sql) => Prisma.sql`to_char(${col} at time zone ${TZ}, 'YYYY-MM-DD') = ${valor}`;

  let filtro: Prisma.Sql = Prisma.sql`true`;
  let motivoEm: Prisma.Sql = Prisma.sql`null::timestamptz`;
  let motivoQtd: Prisma.Sql = Prisma.sql`null::bigint`;
  switch (dim as Dimensao) {
    case 'todas': motivoEm = Prisma.sql`b.criado_em`; break;
    case 'criadas_mes': filtro = noMes(Prisma.sql`b.criado_em`); motivoEm = Prisma.sql`b.criado_em`; break;
    case 'criadas_dia': filtro = dia(Prisma.sql`b.criado_em`); motivoEm = Prisma.sql`b.criado_em`; break;
    case 'criadas_ate':
      if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new ErroDetalhe('Dia inválido.');
      filtro = Prisma.sql`b.criado_em >= ${ini_} and to_char(b.criado_em at time zone ${TZ}, 'YYYY-MM-DD') <= ${valor}`;
      motivoEm = Prisma.sql`b.criado_em`; break;
    case 'entraram_mes': filtro = noMes(Prisma.sql`b.ultimo_login`); motivoEm = Prisma.sql`b.ultimo_login`; break;
    case 'entradas_dia': filtro = dia(Prisma.sql`b.ultimo_login`); motivoEm = Prisma.sql`b.ultimo_login`; break;
    case 'ativos_agora':
    case 'ativos_7d': {
      const janela = dim === 'ativos_agora' ? Prisma.sql`interval '15 minutes'` : Prisma.sql`interval '7 days'`;
      const m = Prisma.sql`(select max(${sinal}) from auth.sessions s where s.user_id = b.auth_user_id)`;
      filtro = Prisma.sql`${m} > now() - ${janela}`; motivoEm = m; break;
    }
    case 'hora': {
      const h = Number(valor);
      if (!Number.isInteger(h) || h < 0 || h > 23) throw new ErroDetalhe('Hora inválida.');
      const m = Prisma.sql`(select max(${sinal}) from auth.sessions s where s.user_id = b.auth_user_id
        and ${noMes(sinal)} and extract(hour from ${sinal} at time zone ${TZ})::int = ${h})`;
      filtro = Prisma.sql`${m} is not null`; motivoEm = m; break;
    }
    case 'aparelho': filtro = Prisma.sql`b.aparelho = ${valor}`; motivoEm = Prisma.sql`b.ultimo_sinal`; break;
    case 'igreja': filtro = Prisma.sql`b.igreja = ${valor}`; motivoEm = Prisma.sql`b.criado_em`; break;
    case 'igreja_entraram':
      filtro = Prisma.sql`b.igreja = ${valor} and ${noMes(Prisma.sql`b.ultimo_login`)}`; motivoEm = Prisma.sql`b.ultimo_login`; break;
    case 'sexo': filtro = Prisma.sql`b.sexo = ${valor}`; break;
    case 'faixa': filtro = Prisma.sql`b.member_id is not null and b.faixa = ${valor}`; break;
    case 'acesso': filtro = Prisma.sql`b.acesso = ${valor}`; motivoEm = Prisma.sql`b.acesso_em`; break;
    case 'vinculo': filtro = valor === 'MEMBRO' ? Prisma.sql`b.member_id is not null` : Prisma.sql`b.member_id is null`; break;
    case 'acao': {
      const a = ACOES[valor];
      if (!a) throw new ErroDetalhe('Ação desconhecida.');
      const t = Prisma.sql`from ${a.tabela} t where t.perfil_id = b.id and t.${a.col} >= ${ini_} and t.${a.col} < ${fim_}`;
      motivoQtd = Prisma.sql`(select count(*) ${t})`; motivoEm = Prisma.sql`(select max(t.${a.col}) ${t})`;
      filtro = Prisma.sql`exists (select 1 ${t})`; break;
    }
  }

  const linhas = await prisma.$queryRaw<Linha[]>`
    with p as (${perfis}),
    ult as (${comAuth ? Prisma.sql`
      select distinct on (s.user_id) s.user_id, ${sinal} sinal, coalesce(s.user_agent, '') ua
      from auth.sessions s join p on p.auth_user_id = s.user_id
      order by s.user_id, s.updated_at desc nulls last` : Prisma.sql`select null::uuid user_id, null::timestamptz sinal, null::text ua where false`}
    ),
    b as (
      select p.id, p.auth_user_id, p.member_id, p.nome, p.email, p.celular, p.criado_em, p.acesso, p.acesso_em, p.acesso_motivo,
             coalesce(c.name, 'Sem igreja') igreja,
             ${SEXO_SQL} sexo,
             case when m.id is null then null
                  when m.birth_date is null then 'Não informado'
                  when date_part('year', age(m.birth_date)) < 18 then 'Até 17'
                  when date_part('year', age(m.birth_date)) < 30 then '18–29'
                  when date_part('year', age(m.birth_date)) < 45 then '30–44'
                  when date_part('year', age(m.birth_date)) < 60 then '45–59'
                  else '60+' end faixa,
             date_part('year', age(m.birth_date))::int idade,
             ${comAuth ? Prisma.sql`u.last_sign_in_at` : Prisma.sql`null::timestamptz`} ultimo_login,
             ult.sinal ultimo_sinal,
             case when ult.user_id is null then null
                  when ult.ua ~* 'iphone|ipad|ios|darwin|cfnetwork' then 'iPhone'
                  when ult.ua ~* 'android|okhttp' then 'Android'
                  when ult.ua ~* 'dart' then 'App (sem identificação)'
                  when ult.ua = '' then 'Não identificado'
                  else 'Navegador' end aparelho
      from p
      left join churches c on c.id = p.church_id
      left join members m on m.id = p.member_id
      ${comAuth ? Prisma.sql`left join auth.users u on u.id = p.auth_user_id` : Prisma.empty}
      left join ult on ult.user_id = p.auth_user_id
    )
    select b.id, b.member_id, b.nome, b.email, b.celular, b.criado_em, b.acesso, b.acesso_motivo, b.igreja, b.sexo, b.faixa, b.idade,
           b.ultimo_login, b.ultimo_sinal, b.aparelho, ${motivoEm} motivo_em, ${motivoQtd} motivo_qtd,
           count(*) over () total
    from b where ${filtro}
    order by motivo_em desc nulls last, b.nome
    limit ${LIMITE_PESSOAS}`;

  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
  const total = linhas.length ? n(linhas[0].total) : 0;
  return {
    mes,
    total,
    truncado: total > linhas.length,
    linhas: linhas.map((r) => ({
      id: String(r.id), memberId: r.member_id ? String(r.member_id) : null, nome: String(r.nome ?? ''),
      email: r.email ? String(r.email) : null, celular: r.celular ? String(r.celular) : null,
      igreja: String(r.igreja), sexo: String(r.sexo), faixa: r.faixa ? String(r.faixa) : null,
      idade: r.idade == null ? null : n(r.idade), acesso: String(r.acesso), acessoMotivo: r.acesso_motivo ? String(r.acesso_motivo) : null,
      criadoEm: iso(r.criado_em), ultimoLogin: iso(r.ultimo_login), ultimoSinal: iso(r.ultimo_sinal),
      aparelho: r.aparelho ? String(r.aparelho) : null, motivoEm: iso(r.motivo_em), motivoQtd: r.motivo_qtd == null ? null : n(r.motivo_qtd),
    })),
  };
}

export type Pessoa = Awaited<ReturnType<typeof consultarPessoas>>['linhas'][number];
