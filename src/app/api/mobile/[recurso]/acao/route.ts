import { NextRequest, NextResponse } from 'next/server';
import { RECURSOS } from '@/lib/mobile/definicoes';
import { aplicarAcao } from '@/lib/mobile/recursosServidor';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';

/**
 * Painel Mobile — POST: ação em lote de um recurso (Contas do app: aprovar e
 * recusar). Corpo: { acao, ids[], motivo? }. Só existe para recursos com
 * `acoes` na definição. Permissão de edição do recurso; o campo vem do
 * usuário logado e cada id é conferido no escopo (aplicarAcao).
 */
type P = { params: Promise<{ recurso: string }> };

export async function POST(req: NextRequest, { params }: P) {
  const { recurso } = await params;
  const def = RECURSOS[recurso];
  if (!def?.acoes) return NextResponse.json({ error: 'Recurso desconhecido.' }, { status: 404 });
  return rotaMobile(req, def.permKey, 'edit', async (ctx, user) => {
    const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return jsonSemCache(await aplicarAcao(recurso, corpo, ctx, user.id ? String(user.id) : null));
  });
}
