import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { campoAtivoId } from '@/lib/campoAtivo';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { podeIgreja } from '@/lib/financeiro/saldos';
import { chavesDosItens, data as lerData, lerExtrato, type ExtratoLido } from '@/lib/financeiro/extrato';
import { itensDoCorpo, montarPrevia } from '@/lib/financeiro/extratoPrevia';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITE_BYTES = 5 * 1024 * 1024;
const LIMITE_ITENS = 5000;

/** GET ?churchId= → importações já feitas (mais recentes primeiro). */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'extrato_bancario.view');
    if (negado) return negado;
    const churchId = req.nextUrl.searchParams.get('churchId') || '';
    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    const linhas = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `select i.id::text, i.arquivo_nome as "arquivo", i.formato, to_char(i.data_inicial, 'YYYY-MM-DD') as "dataInicial", to_char(i.data_final, 'YYYY-MM-DD') as "dataFinal",
              i.saldo_final::float8 as "saldoFinal", i.qtd_itens as "qtdItens", i.qtd_duplicados as "qtdDuplicados",
              i.total_creditos::float8 as "totalCreditos", i.total_debitos::float8 as "totalDebitos", coalesce(b.nome, 'Sem conta') as conta,
              i.importado_por_nome as "importadoPor", i.created_at as "importadoEm",
              (select count(*)::int from extrato_itens x where x.importacao_id = i.id and x.situacao = 'PENDENTE') as pendentes
         from extrato_importacoes i left join bancos b on b.id = i.banco_id
        where i.church_id = $1::uuid order by i.created_at desc limit 100`, churchId);
    return NextResponse.json({ importacoes: linhas }, { headers: { 'Cache-Control': 'no-store' } });
  });
}

/**
 * POST multipart: arquivo (OFX ou CSV), churchId, bancoId[, previa=1].
 * POST JSON: { churchId, bancoId, previa?, arquivoNome, formato, dataInicial, dataFinal, saldoFinal, itens }
 *   — os movimentos da tabela da prévia, já conferidos/ajustados pela pessoa.
 *
 * Com previa: lê/valida e devolve a comparação com o que já existe (nada é
 * gravado). Sem previa: grava a importação e os movimentos. Movimento que já
 * estava em outra importação da mesma igreja (mesma chave) não entra de novo.
 */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'extrato_bancario.importacao.importar');
    if (negado) return negado;
    const ehJson = (req.headers.get('content-type') || '').includes('application/json');

    let churchId: string, bancoId: string | null, previa: boolean, arquivoNome: string;
    let lido: ExtratoLido;
    let basesOriginais: Array<string | null> | undefined;
    if (ehJson) {
      const b = await req.json().catch(() => ({}));
      churchId = String(b.churchId || '');
      bancoId = UUID.test(String(b.bancoId || '')) ? String(b.bancoId) : null;
      previa = b.previa === true;
      arquivoNome = String(b.arquivoNome || 'extrato').slice(0, 255);
      const { itens, bases, erros } = itensDoCorpo(b.itens);
      basesOriginais = bases;
      if (erros.length) return NextResponse.json({ error: erros.slice(0, 5).join(' ') }, { status: 400 });
      lido = {
        formato: b.formato === 'OFX' ? 'OFX' : 'CSV', itens, avisos: [], ignoradas: [],
        dataInicial: lerData(String(b.dataInicial || '')), dataFinal: lerData(String(b.dataFinal || '')),
        saldoFinal: Number.isFinite(Number(b.saldoFinal)) && b.saldoFinal !== null && b.saldoFinal !== '' ? Number(b.saldoFinal) : null,
      };
    } else {
      const form = await req.formData().catch(() => null);
      if (!form) return NextResponse.json({ error: 'Envie o arquivo do extrato.' }, { status: 400 });
      const arquivo = form.get('arquivo');
      churchId = String(form.get('churchId') || '');
      const bancoIdTxt = String(form.get('bancoId') || '');
      bancoId = UUID.test(bancoIdTxt) ? bancoIdTxt : null;
      previa = form.get('previa') === '1';
      if (!(arquivo instanceof File)) return NextResponse.json({ error: 'Envie o arquivo do extrato.' }, { status: 400 });
      if (arquivo.size > LIMITE_BYTES) return NextResponse.json({ error: 'Arquivo maior que 5 MB.' }, { status: 413 });
      arquivoNome = arquivo.name.slice(0, 255);
      try {
        lido = lerExtrato(arquivo.name, Buffer.from(await arquivo.arrayBuffer()));
      } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Não consegui ler o arquivo.' }, { status: 422 });
      }
    }

    if (!UUID.test(churchId)) return NextResponse.json({ error: 'Informe a igreja.' }, { status: 400 });
    // Na prévia a conta é opcional (dá para conferir antes de cadastrar); para gravar, não.
    if (!bancoId && !previa) return NextResponse.json({ error: 'Escolha a conta bancária do extrato.' }, { status: 400 });
    if (!(await podeIgreja(user, churchId))) return NextResponse.json({ error: 'Você não tem acesso a este caixa.' }, { status: 403 });
    if (bancoId) {
      const banco = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
        `select id::text from bancos where id = $1::uuid and (campo_id is null or campo_id = $2::uuid)`, bancoId, campoAtivoId(user));
      if (!banco.length) return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 400 });
    }
    if (!lido.itens.length) return NextResponse.json({ error: 'Nenhum movimento encontrado no arquivo.', avisos: lido.avisos, ignoradas: lido.ignoradas }, { status: 422 });
    if (lido.itens.length > LIMITE_ITENS) return NextResponse.json({ error: `O arquivo tem mais de ${LIMITE_ITENS} movimentos. Divida o período.` }, { status: 413 });

    if (previa) {
      const itens = await montarPrevia(churchId, bancoId, lido.itens, { de: lido.dataInicial, ate: lido.dataFinal }, basesOriginais);
      return NextResponse.json({
        arquivoNome, formato: lido.formato, dataInicial: lido.dataInicial, dataFinal: lido.dataFinal, saldoFinal: lido.saldoFinal,
        avisos: lido.avisos, ignoradas: lido.ignoradas, semConta: !bancoId, itens,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const resultado = await gravarImportacao(churchId, bancoId!, arquivoNome, lido, user.id, user.fullName || user.email || 'Usuário', basesOriginais);
    return NextResponse.json({
      importacaoId: resultado.id, formato: lido.formato, dataInicial: lido.dataInicial, dataFinal: lido.dataFinal,
      saldoFinal: lido.saldoFinal, novos: resultado.novos, duplicados: resultado.duplicados, avisos: lido.avisos,
      // Id gravado de cada movimento, na ordem enviada (null = já existia).
      itemIds: resultado.itemIds,
    });
  });
}

async function gravarImportacao(churchId: string, bancoId: string, arquivoNome: string, lido: ExtratoLido, userId: string | null, nome: string, basesOriginais?: Array<string | null>) {
  // Chave do jeito que a linha veio no arquivo, mesmo que a pessoa tenha editado na prévia.
  const chaves = chavesDosItens(bancoId, lido.itens, basesOriginais);
  const totalC = lido.itens.filter((i) => i.tipo === 'C').reduce((s, i) => s + i.valor, 0);
  const totalD = lido.itens.filter((i) => i.tipo === 'D').reduce((s, i) => s + i.valor, 0);

  // Importação + movimentos numa transação só (3 comandos, inserção em lote).
  return prisma.$transaction(async (tx) => {
    const [imp] = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `insert into extrato_importacoes (church_id, banco_id, arquivo_nome, formato, data_inicial, data_final, saldo_final, qtd_itens, total_creditos, total_debitos, importado_por, importado_por_nome)
       values ($1::uuid, $2::uuid, $3, $4, $5::date, $6::date, $7, $8::int, $9, $10, $11::uuid, $12) returning id::text`,
      churchId, bancoId, arquivoNome, lido.formato, lido.dataInicial, lido.dataFinal, lido.saldoFinal,
      lido.itens.length, Math.round(totalC * 100) / 100, Math.round(totalD * 100) / 100, userId, nome);
    const inseridos = await tx.$queryRawUnsafe<Array<{ id: string; chave: string }>>(
      `insert into extrato_itens (importacao_id, church_id, banco_id, data, valor, tipo, documento, historico, identificador, chave)
       select $1::uuid, $2::uuid, $3::uuid, x.data, x.valor, x.tipo, x.documento, x.historico, x.identificador, x.chave
         from unnest($4::date[], $5::numeric[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[])
              as x(data, valor, tipo, documento, historico, identificador, chave)
       on conflict (church_id, chave) do nothing
       returning id::text, chave`,
      imp.id, churchId, bancoId,
      lido.itens.map((i) => i.data), lido.itens.map((i) => i.valor), lido.itens.map((i) => i.tipo),
      lido.itens.map((i) => i.documento?.slice(0, 100) ?? null), lido.itens.map((i) => i.historico),
      lido.itens.map((i) => i.identificador?.slice(0, 255) ?? null), chaves);
    const novos = inseridos.length;
    const duplicados = lido.itens.length - novos;
    await tx.$executeRawUnsafe(`update extrato_importacoes set qtd_itens = $2::int, qtd_duplicados = $3::int where id = $1::uuid`, imp.id, novos, duplicados);
    const idDe = new Map(inseridos.map((r) => [r.chave, r.id]));
    return { id: imp.id, novos, duplicados, itemIds: chaves.map((c) => idDe.get(c) ?? null) };
  }, { timeout: 20000 });
}
