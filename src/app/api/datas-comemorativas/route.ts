/**
 * PUT /api/datas-comemorativas — liga/desliga os temas (Configurações →
 * Datas comemorativas). Corpo: { natal: boolean }. Geral do servidor.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { exigirPermissao } from '@/lib/permissoes/servidor';
import { lerEstadoTemas } from '@/lib/datasComemorativas';
import { salvarTemasComemorativos } from '@/lib/datasComemorativasServer';

export async function PUT(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, 'settings_datas_comemorativas.datas_comemorativas.mostrar_ocultar');
    if (negado) return negado;
    const corpo = await req.json().catch(() => null);
    if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 });
    const salvo = await salvarTemasComemorativos(lerEstadoTemas(corpo), user.id ? String(user.id) : null);
    return NextResponse.json(salvo, { headers: { 'Cache-Control': 'no-store' } });
  });
}
