import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { dataValida, podeIgreja } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITUACOES = new Set(['PENDENTE', 'CONCILIADO', 'LANCADO', 'REMOVIDO']);
/** Janela, em dias, para procurar o lançamento correspondente ao movimento do banco. */
const JANELA_DIAS = 3;

/**
 * GET ?churchId=&situacao=PENDENTE&importacaoId=&bancoId=&de=&ate=
 * Movimentos do extrato. Para os pendentes, sugere o lançamento do livro
 * caixa de mesmo valor e mesmo sentido (crédito = receita, débito = despesa),
 * na mesma conta ou sem conta, até 3 dias de diferença e ainda não ligado a
 * outro movimento.
 */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'extrato_bancario.view');
    if (negado) return negado;
    const p = req.nextUrl.searchParams;
    const churchId = p.get('churchId') || '';
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });

    // Lançamento excluído no Livro Caixa depois de conciliado: o movimento do
    // banco volta a pendente, senão ficaria "conciliado" com nada.
    await prisma.$executeRawUnsafe(
      `update extrato_itens x set situacao = 'PENDENTE', livro_caixa_id = null
        where x.church_id = $1::uuid and x.situacao in ('CONCILIADO', 'LANCADO')
          and (x.livro_caixa_id is null or exists (select 1 from livro_caixa l where l.id = x.livro_caixa_id and l.deleted_at is not null))`, churchId);

    const params: unknown[] = [churchId];
    const onde = ['x.church_id = $1::uuid'];
    const sit = (p.get('situacao') || 'PENDENTE').toUpperCase();
    if (SITUACOES.has(sit)) { params.push(sit); onde.push(`x.situacao = $${params.length}`); }
    const imp = p.get('importacaoId');
    if (imp && UUID.test(imp)) { params.push(imp); onde.push(`x.importacao_id = $${params.length}::uuid`); }
    const banco = p.get('bancoId');
    if (banco && UUID.test(banco)) { params.push(banco); onde.push(`x.banco_id = $${params.length}::uuid`); }
    const de = p.get('de'), ate = p.get('ate');
    if (dataValida(de)) { params.push(de); onde.push(`x.data >= $${params.length}::date`); }
    if (dataValida(ate)) { params.push(ate); onde.push(`x.data <= $${params.length}::date`); }

    const itens = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `select x.id::text, to_char(x.data, 'YYYY-MM-DD') as data, x.valor::float8 as valor, x.tipo, x.documento, x.historico, x.situacao,
              coalesce(b.nome, 'Sem conta') as conta, x.banco_id::text as "bancoId", x.tratado_por_nome as "tratadoPor", x.tratado_em as "tratadoEm",
              x.livro_caixa_id::text as "livroCaixaId",
              case when lc.id is null then null else json_build_object('id', lc.id, 'data', to_char(lc.data_lancamento, 'YYYY-MM-DD'), 'valor', lc.valor,
                'tipo', lc.tipo, 'plano', lc.plano_de_conta, 'favorecido', lc.favorecido, 'forma', lc.forma_pg) end as lancamento,
              case when sug.id is null then null else json_build_object('id', sug.id, 'data', to_char(sug.data_lancamento, 'YYYY-MM-DD'), 'valor', sug.valor,
                'tipo', sug.tipo, 'plano', sug.plano_de_conta, 'favorecido', sug.favorecido, 'forma', sug.forma_pg) end as sugestao
         from extrato_itens x
         left join bancos b on b.id = x.banco_id
         left join livro_caixa lc on lc.id = x.livro_caixa_id
         left join lateral (
           select l.id, l.data_lancamento, l.valor, l.tipo, l.plano_de_conta, l.favorecido, l.forma_pg
             from livro_caixa l
            where x.situacao = 'PENDENTE' and l.church_id = x.church_id and l.deleted_at is null
              and l.valor = x.valor and l.tipo = case when x.tipo = 'C' then 'RECEITA' else 'DESPESA' end
              and l.data_lancamento between x.data - ${JANELA_DIAS} and x.data + ${JANELA_DIAS}
              and (l.banco_id is null or l.banco_id is not distinct from x.banco_id)
              and not exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id)
            order by abs(l.data_lancamento - x.data), (l.banco_id is not distinct from x.banco_id) desc, l.created_at
            limit 1
         ) sug on true
        where ${onde.join(' and ')}
        order by x.data, x.created_at
        limit 3000`, ...params);

    const [tot] = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `select count(*) filter (where situacao = 'PENDENTE')::int as pendentes, count(*) filter (where situacao = 'CONCILIADO')::int as conciliados,
              count(*) filter (where situacao = 'LANCADO')::int as lancados, count(*) filter (where situacao = 'REMOVIDO')::int as removidos
         from extrato_itens where church_id = $1::uuid`, churchId);
    return NextResponse.json({ itens, totais: tot }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
