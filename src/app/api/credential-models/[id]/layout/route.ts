import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { campoAtivoId } from '@/lib/campoAtivo';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { normalizarLayout } from '@/lib/impressao/carteirinha';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PUT { layoutFrente, layoutVerso, configImpressaoId } — onde cada dado cai na
 * arte do modelo e qual perfil de impressão ele usa. Rota própria para não
 * mexer no PUT do cadastro do modelo.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'credential_models.modelos_credencial.layout');
    if (negado) return negado;
    const { id } = await params;
    const idNum = Number(id);
    if (!Number.isInteger(idNum) || idNum <= 0) return NextResponse.json({ error: 'Modelo inválido.' }, { status: 400 });
    const b = await req.json().catch(() => ({}));
    const frente = normalizarLayout(b.layoutFrente);
    const verso = normalizarLayout(b.layoutVerso);
    let perfil: string | null = null;
    if (typeof b.configImpressaoId === 'string' && b.configImpressaoId) {
      if (!UUID.test(b.configImpressaoId)) return NextResponse.json({ error: 'Perfil de impressão inválido.' }, { status: 400 });
      const ok = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
        `select id::text from config_impressao where id = $1::uuid and campo_id = $2::uuid and tipo = 'CARTEIRINHA'`, b.configImpressaoId, campoAtivoId(user));
      if (!ok.length) return NextResponse.json({ error: 'Perfil de impressão não encontrado neste campo.' }, { status: 400 });
      perfil = b.configImpressaoId;
    }
    const n = await prisma.$executeRawUnsafe(
      `update tbcarteirinha set layout_frente = $1::jsonb, layout_verso = $2::jsonb, config_impressao_id = $3::uuid where id = $4`,
      JSON.stringify(frente), JSON.stringify(verso), perfil, idNum);
    if (!n) return NextResponse.json({ error: 'Modelo não encontrado.' }, { status: 404 });
    return NextResponse.json({ ok: true, layoutFrente: frente, layoutVerso: verso, configImpressaoId: perfil }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
