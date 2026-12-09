/**
 * GET /api/public/datas-comemorativas — temas ligados (ex.: { natal: true }).
 * Público: a home sem login e a barra do sistema leem daqui. Sem cache, para
 * ligar/desligar valer na hora.
 */
import { NextResponse } from 'next/server';
import { lerTemasComemorativos } from '@/lib/datasComemorativasServer';
import { TEMAS_DESLIGADOS } from '@/lib/datasComemorativas';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await lerTemasComemorativos(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[GET /api/public/datas-comemorativas]', e);
    return NextResponse.json(TEMAS_DESLIGADOS, { headers: { 'Cache-Control': 'no-store' } });
  }
}
