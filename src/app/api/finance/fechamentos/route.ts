import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { limitesDoMes, podeIgreja, resumoPeriodo, saldosPorConta } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const n2 = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;
const hojeBrasilia = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);

type FechamentoRow = {
  mes: number; situacao: string; saldo_anterior: unknown; receitas: unknown; despesas: unknown; saldo_final: unknown;
  fechado_por_nome: string | null; fechado_em: Date | null; estornado_por_nome: string | null; estornado_em: Date | null; observacao: string | null;
};

/**
 * GET ?churchId=&ano=  → os 12 meses do ano: saldo anterior, entradas, saídas,
 * saldo final (calculado agora), situação do caixa e o fechamento registrado.
 */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'fechamento_caixa.view');
    if (negado) return negado;
    const p = req.nextUrl.searchParams;
    const churchId = p.get('churchId') || '';
    const ano = Number(p.get('ano'));
    if (!churchId || !Number.isInteger(ano) || ano < 2000 || ano > 2100) return NextResponse.json({ error: 'Informe a igreja e o ano.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });

    // Saldo no 1º dia de cada mês e no 1º dia do ano seguinte: 13 fotos.
    const inicios = Array.from({ length: 13 }, (_, i) => (i < 12 ? limitesDoMes(ano, i + 1).de : `${ano + 1}-01-01`));
    const [saldos, movimentos, fechamentos, status, igreja] = await Promise.all([
      Promise.all(inicios.map((d) => saldosPorConta(churchId, d))),
      prisma.$queryRawUnsafe<Array<{ mes: number; receitas: unknown; despesas: unknown; qtd: bigint }>>(
        `select extract(month from data_lancamento)::int as mes,
                coalesce(sum(case when tipo = 'RECEITA' then valor else 0 end), 0) as receitas,
                coalesce(sum(case when tipo = 'DESPESA' then valor else 0 end), 0) as despesas,
                count(*) as qtd
           from livro_caixa where church_id = $1::uuid and deleted_at is null
            and data_lancamento >= make_date($2::int, 1, 1) and data_lancamento < make_date($2::int + 1, 1, 1)
          group by 1`, churchId, ano),
      prisma.$queryRawUnsafe<FechamentoRow[]>(
        `select mes, situacao, saldo_anterior, receitas, despesas, saldo_final, fechado_por_nome, fechado_em, estornado_por_nome, estornado_em, observacao
           from financeiro_fechamentos where church_id = $1::uuid and ano = $2::int`, churchId, ano),
      prisma.$queryRawUnsafe<Array<{ mes: number; status: string; allow_until: Date | null }>>(
        `select reference_month as mes, status, allow_until from church_cashbook_status where church_id = $1::uuid and reference_year = $2::int`, churchId, ano),
      prisma.$queryRawUnsafe<Array<{ permanent: boolean }>>(`select cashbook_permanent_open as permanent from churches where id = $1::uuid`, churchId),
    ]);

    const hoje = hojeBrasilia();
    const permanente = Boolean(igreja[0]?.permanent);
    const total = (i: number) => n2(saldos[i].reduce((s, c) => s + c.saldo, 0));
    const meses = Array.from({ length: 12 }, (_, i) => {
      const mes = i + 1;
      const { de, ate } = limitesDoMes(ano, mes);
      const mv = movimentos.find((m) => m.mes === mes);
      const receitas = n2(mv?.receitas), despesas = n2(mv?.despesas);
      const saldoAnterior = total(i), saldoFinal = total(i + 1);
      const f = fechamentos.find((x) => x.mes === mes);
      const st = status.find((x) => x.mes === mes);
      const passado = ate < hoje;
      // Mesma regra do resto do sistema: mês passado sem registro está fechado.
      const situacaoCaixa = permanente ? 'OPEN' : String(st?.status || (passado ? 'CLOSED' : 'OPEN')).toUpperCase();
      const fechado = f?.situacao === 'FECHADO';
      return {
        mes, de, ate, futuro: de > hoje,
        saldoAnterior, receitas, despesas,
        ajusteImplantacao: n2(saldoFinal - (saldoAnterior + receitas - despesas)),
        saldoFinal, lancamentos: Number(mv?.qtd ?? 0),
        caixa: situacaoCaixa, liberadoAte: st?.allow_until ? st.allow_until.toISOString().slice(0, 10) : null,
        fechamento: f ? {
          situacao: f.situacao, saldoAnterior: n2(f.saldo_anterior), receitas: n2(f.receitas), despesas: n2(f.despesas), saldoFinal: n2(f.saldo_final),
          fechadoPor: f.fechado_por_nome, fechadoEm: f.fechado_em?.toISOString() ?? null,
          estornadoPor: f.estornado_por_nome, estornadoEm: f.estornado_em?.toISOString() ?? null, observacao: f.observacao,
          // Lançamento alterado depois do fechamento (com o caixa liberado) faz o retrato divergir do saldo de hoje.
          divergente: fechado && Math.abs(n2(f.saldo_final) - saldoFinal) >= 0.01,
        } : null,
      };
    });
    return NextResponse.json({ ano, permanente, contas: saldos[12], meses }, { headers: NO_STORE });
  });
}

/**
 * POST { churchId, ano, mes, acao: 'fechar' | 'estornar', observacao? }
 * Fechar: registra o retrato do mês (saldo anterior, entradas, saídas, saldo
 * final e saldo por conta) e fecha o caixa do mês para lançamentos.
 * Estornar: reabre o mês. Só o último mês fechado pode ser estornado, para a
 * cadeia saldo final → saldo anterior não ficar furada.
 */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const body = await req.json().catch(() => ({}));
    const churchId = typeof body.churchId === 'string' ? body.churchId : '';
    const ano = Number(body.ano), mes = Number(body.mes);
    const acao = body.acao;
    const observacao = typeof body.observacao === 'string' ? body.observacao.trim().slice(0, 1000) || null : null;
    if (acao !== 'fechar' && acao !== 'estornar') return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
    const negado = await exigirPermissao(user, acao === 'fechar' ? 'fechamento_caixa.fechamento.fechar' : 'fechamento_caixa.fechamento.estornar');
    if (negado) return negado;
    if (!churchId || !Number.isInteger(ano) || ano < 2000 || ano > 2100 || !Number.isInteger(mes) || mes < 1 || mes > 12) {
      return NextResponse.json({ error: 'Informe igreja, ano e mês.' }, { status: 400 });
    }
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    const nome = user.fullName || user.email || 'Usuário';
    const { de, ate } = limitesDoMes(ano, mes);

    const posteriores = await prisma.$queryRawUnsafe<Array<{ ano: number; mes: number }>>(
      `select ano, mes from financeiro_fechamentos where church_id = $1::uuid and situacao = 'FECHADO'
          and (ano > $2::int or (ano = $2::int and mes > $3::int)) order by ano, mes limit 1`, churchId, ano, mes);

    if (acao === 'fechar') {
      if (de > hojeBrasilia()) return NextResponse.json({ error: 'Não dá para fechar um mês que ainda não começou.' }, { status: 400 });
      const r = await resumoPeriodo(churchId, de, ate);
      const contas = JSON.stringify(r.contas.map((c) => ({ bancoId: c.bancoId, conta: c.conta, saldo: c.saldo })));
      await prisma.$transaction([
        prisma.$executeRawUnsafe(
          `insert into financeiro_fechamentos (church_id, ano, mes, saldo_anterior, receitas, despesas, saldo_final, saldos_contas, situacao, observacao, fechado_por, fechado_por_nome, fechado_em, estornado_por, estornado_por_nome, estornado_em)
           values ($1::uuid, $2::int, $3::int, $4, $5, $6, $7, $8::jsonb, 'FECHADO', $9, $10::uuid, $11, now(), null, null, null)
           on conflict (church_id, ano, mes) do update set saldo_anterior = excluded.saldo_anterior, receitas = excluded.receitas, despesas = excluded.despesas,
             saldo_final = excluded.saldo_final, saldos_contas = excluded.saldos_contas, situacao = 'FECHADO', observacao = excluded.observacao,
             fechado_por = excluded.fechado_por, fechado_por_nome = excluded.fechado_por_nome, fechado_em = now(),
             estornado_por = null, estornado_por_nome = null, estornado_em = null, updated_at = now()`,
          churchId, ano, mes, r.saldoAnterior, r.receitas, r.despesas, r.saldoFinal, contas, observacao, user.id, nome),
        prisma.$executeRawUnsafe(
          `insert into church_cashbook_status (id, church_id, reference_year, reference_month, status, allow_until, notes, updated_by, created_at, updated_at)
           values ($1::uuid, $2::uuid, $3::int, $4::int, 'CLOSED', null, $5, $6::uuid, now(), now())
           on conflict (church_id, reference_year, reference_month) do update set status = 'CLOSED', allow_until = null, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now()`,
          randomUUID(), churchId, ano, mes, `Fechamento do mês por ${nome}`, user.id),
      ]);
      return NextResponse.json({ ok: true, resumo: r, aviso: posteriores.length ? 'Há meses seguintes já fechados: confira se os saldos deles continuam batendo.' : null });
    }

    if (posteriores.length) {
      const p = posteriores[0];
      return NextResponse.json({ error: `Estorne primeiro o fechamento de ${String(p.mes).padStart(2, '0')}/${p.ano}.` }, { status: 409 });
    }
    const [atual] = await prisma.$queryRawUnsafe<Array<{ situacao: string }>>(
      `select situacao from financeiro_fechamentos where church_id = $1::uuid and ano = $2::int and mes = $3::int`, churchId, ano, mes);
    if (atual?.situacao !== 'FECHADO') return NextResponse.json({ error: 'Este mês não está fechado.' }, { status: 409 });
    await prisma.$transaction([
      prisma.$executeRawUnsafe(
        `update financeiro_fechamentos set situacao = 'ESTORNADO', estornado_por = $4::uuid, estornado_por_nome = $5, estornado_em = now(), observacao = coalesce($6, observacao), updated_at = now()
          where church_id = $1::uuid and ano = $2::int and mes = $3::int`, churchId, ano, mes, user.id, nome, observacao),
      prisma.$executeRawUnsafe(
        `insert into church_cashbook_status (id, church_id, reference_year, reference_month, status, allow_until, notes, updated_by, created_at, updated_at)
         values ($1::uuid, $2::uuid, $3::int, $4::int, 'OPEN', null, $5, $6::uuid, now(), now())
         on conflict (church_id, reference_year, reference_month) do update set status = 'OPEN', allow_until = null, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now()`,
        randomUUID(), churchId, ano, mes, `Fechamento estornado por ${nome}`, user.id),
    ]);
    return NextResponse.json({ ok: true });
  });
}
