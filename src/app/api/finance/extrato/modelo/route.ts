import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { podeIgreja } from '@/lib/financeiro/saldos';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const valorBr = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBr = (iso: string) => iso.split('-').reverse().join('/');
const csv = (s: string) => (/[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/**
 * GET ?churchId=&bancoId= → CSV modelo do extrato, já preenchido para teste:
 * os 5 lançamentos mais recentes do Livro Caixa da igreja (dão "já existe" na
 * prévia) e 2 movimentos novos de exemplo (dão "novo"). Só leitura.
 */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'extrato_bancario.importacao.modelo');
    if (negado) return negado;
    const churchId = req.nextUrl.searchParams.get('churchId') || '';
    const bancoTxt = req.nextUrl.searchParams.get('bancoId') || '';
    const bancoId = UUID.test(bancoTxt) ? bancoTxt : null;
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });

    // Prefere lançamentos da conta escolhida (ou sem conta), que a prévia concilia;
    // completa com os de outras contas, que a prévia aponta como "outra conta".
    const existentes = await prisma.$queryRawUnsafe<Array<{ data: Date; tipo: string; valor: number; historico: string; doc: string | null }>>(
      `select l.data_lancamento as data, l.tipo, l.valor::float8 as valor,
              coalesce(nullif(trim(l.favorecido), ''), nullif(trim(l.referencia), ''), l.plano_de_conta, 'Lançamento') as historico, l.num_doc as doc
         from livro_caixa l
        where l.church_id = $1::uuid and l.deleted_at is null and l.valor > 0 and l.tipo in ('RECEITA', 'DESPESA')
          and not exists (select 1 from extrato_itens o where o.livro_caixa_id = l.id)
        order by (l.banco_id is null or l.banco_id is not distinct from $2::uuid) desc, l.data_lancamento desc, l.created_at desc
        limit 5`, churchId, bancoId);

    // Dois novos: valores que não existem no Livro Caixa perto da data (senão a prévia diria "já existe").
    const hoje = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
    const novos: Array<{ data: string; valor: number; historico: string; doc: string }> = [];
    for (const [base, historico, doc] of [[87.35, 'PIX RECEBIDO - OFERTA (EXEMPLO NOVO)', 'EX001'], [-19.9, 'TARIFA PACOTE DE SERVICOS (EXEMPLO NOVO)', '']] as const) {
      let valor = base;
      for (let t = 0; t < 20; t++) {
        const [ja] = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
          `select count(*)::int as n from livro_caixa where church_id = $1::uuid and deleted_at is null and valor = $2
              and tipo = $3 and data_lancamento between $4::date - 3 and $4::date + 3`,
          churchId, Math.abs(valor), valor > 0 ? 'RECEITA' : 'DESPESA', hoje);
        if (!ja.n) break;
        valor = Math.round((valor + (valor > 0 ? 0.07 : -0.07)) * 100) / 100;
      }
      novos.push({ data: hoje, valor, historico, doc });
    }

    const linhas = [
      'Data;Histórico;Documento;Valor',
      ...existentes.map((e) => [dataBr(e.data.toISOString().slice(0, 10)), csv(e.historico.slice(0, 200)), csv(e.doc ?? ''), valorBr(e.tipo === 'DESPESA' ? -e.valor : e.valor)].join(';')),
      ...novos.map((n) => [dataBr(n.data), csv(n.historico), n.doc, valorBr(n.valor)].join(';')),
    ];
    // BOM: o Excel abre com acento certo; a importação já descarta o BOM.
    const corpo = '﻿' + linhas.join('\r\n') + '\r\n';
    return new NextResponse(corpo, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="modelo-extrato.csv"',
        'Cache-Control': 'no-store',
      },
    });
  });
}
