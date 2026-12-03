import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { campoAtivoId } from '@/lib/campoAtivo';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { normalizarConfig, TIPOS_IMPRESSAO } from '@/lib/impressao/config';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COLUNAS = `id::text, tipo, nome, papel, papel_largura_mm::float8 as "papelLarguraMm", papel_altura_mm::float8 as "papelAlturaMm", orientacao,
  margem_superior_mm::float8 as "margemSuperiorMm", margem_inferior_mm::float8 as "margemInferiorMm", margem_esquerda_mm::float8 as "margemEsquerdaMm",
  margem_direita_mm::float8 as "margemDireitaMm", deslocamento_x_mm::float8 as "deslocamentoXMm", deslocamento_y_mm::float8 as "deslocamentoYMm",
  escala, fonte_tamanho_pt::float8 as "fonteTamanhoPt", item_largura_mm::float8 as "itemLarguraMm", item_altura_mm::float8 as "itemAlturaMm",
  colunas, linhas, espaco_horizontal_mm::float8 as "espacoHorizontalMm", espaco_vertical_mm::float8 as "espacoVerticalMm", frente_verso as "frenteVerso",
  vias, mostrar_bordas_corte as "mostrarBordasCorte", is_default as "padrao", ativo, updated_by_nome as "alteradoPor", updated_at as "alteradoEm"`;

/**
 * GET ?tipo=RECIBO → perfis de impressão do campo ativo. Qualquer tela que
 * imprime lê daqui (por isso só pede login, não a permissão da tela de
 * configuração).
 */
export async function GET(req: NextRequest) {
  return withAuth(req, async (user) => {
    const tipo = req.nextUrl.searchParams.get('tipo');
    const params: unknown[] = [campoAtivoId(user)];
    let filtro = '';
    if (tipo && (TIPOS_IMPRESSAO as readonly string[]).includes(tipo)) { params.push(tipo); filtro = ` and tipo = $2`; }
    const perfis = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `select ${COLUNAS} from config_impressao where campo_id = $1::uuid${filtro} order by tipo, is_default desc, nome`, ...params);
    return NextResponse.json({ perfis }, { headers: NO_STORE });
  });
}

/** POST { id?, ...perfil } — cria ou altera um perfil. Marcar como padrão desmarca os outros do mesmo tipo. */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    // Mesma chave do botão Salvar (Novo e Duplicar só montam o rascunho na tela).
    const negado = await exigirPermissao(user, 'config_impressao.perfil.salvar');
    if (negado) return negado;
    const b = await req.json().catch(() => ({}));
    const r = normalizarConfig(b);
    if ('erro' in r) return NextResponse.json({ error: r.erro }, { status: 400 });
    const c = r.config;
    const campoId = campoAtivoId(user);
    const nome = user.fullName || user.email || 'Usuário';
    const id = typeof b.id === 'string' && UUID.test(b.id) ? b.id : null;
    const valores = [c.tipo, c.nome, c.papel, c.papelLarguraMm, c.papelAlturaMm, c.orientacao, c.margemSuperiorMm, c.margemInferiorMm, c.margemEsquerdaMm,
      c.margemDireitaMm, c.deslocamentoXMm, c.deslocamentoYMm, c.escala, c.fonteTamanhoPt, c.itemLarguraMm, c.itemAlturaMm, c.colunas, c.linhas,
      c.espacoHorizontalMm, c.espacoVerticalMm, c.frenteVerso, c.vias, c.mostrarBordasCorte, c.padrao, c.ativo, nome];
    const sets = `tipo = $3, nome = $4, papel = $5, papel_largura_mm = $6, papel_altura_mm = $7, orientacao = $8, margem_superior_mm = $9,
      margem_inferior_mm = $10, margem_esquerda_mm = $11, margem_direita_mm = $12, deslocamento_x_mm = $13, deslocamento_y_mm = $14, escala = $15,
      fonte_tamanho_pt = $16, item_largura_mm = $17, item_altura_mm = $18, colunas = $19, linhas = $20, espaco_horizontal_mm = $21,
      espaco_vertical_mm = $22, frente_verso = $23, vias = $24, mostrar_bordas_corte = $25, is_default = $26, ativo = $27, updated_by_nome = $28, updated_at = now()`;
    let salvoId = id;
    if (id) {
      const n = await prisma.$executeRawUnsafe(`update config_impressao set ${sets} where id = $1::uuid and campo_id = $2::uuid`, id, campoId, ...valores);
      if (!n) return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 404 });
    } else {
      const [novo] = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
        `insert into config_impressao (campo_id, tipo, nome, papel, papel_largura_mm, papel_altura_mm, orientacao, margem_superior_mm, margem_inferior_mm,
           margem_esquerda_mm, margem_direita_mm, deslocamento_x_mm, deslocamento_y_mm, escala, fonte_tamanho_pt, item_largura_mm, item_altura_mm, colunas,
           linhas, espaco_horizontal_mm, espaco_vertical_mm, frente_verso, vias, mostrar_bordas_corte, is_default, ativo, updated_by_nome)
         values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
         returning id::text`, campoId, ...valores);
      salvoId = novo.id;
    }
    if (c.padrao) {
      await prisma.$executeRawUnsafe(`update config_impressao set is_default = false where campo_id = $1::uuid and tipo = $2 and id <> $3::uuid`, campoId, c.tipo, salvoId);
    }
    return NextResponse.json({ ok: true, id: salvoId });
  });
}

/** DELETE ?id= */
export async function DELETE(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'config_impressao.perfil.excluir');
    if (negado) return negado;
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!UUID.test(id)) return NextResponse.json({ error: 'Perfil inválido.' }, { status: 400 });
    // Um comando só: exclui (conferindo o campo) e só então solta os modelos que usavam o perfil.
    const r = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
      `with d as (delete from config_impressao where id = $1::uuid and campo_id = $2::uuid returning id),
            u as (update tbcarteirinha set config_impressao_id = null where config_impressao_id in (select id from d) returning 1)
       select (select count(*)::int from d) as n, (select count(*)::int from u) as soltos`, id, campoAtivoId(user));
    if (!r[0]?.n) return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}

