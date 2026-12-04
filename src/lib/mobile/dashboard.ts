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
      select case when m.id is null then 'VISITANTE' else coalesce(upper(m.gender), 'NAO_INFORMADO') end sexo, count(*) qtd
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
