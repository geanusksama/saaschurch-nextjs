/**
 * App Igreja v3 — ações do app que precisam do servidor.
 *
 * ("Quero participar" de ministério não passa aqui: o app grava a solicitação
 * e integrarSolicitacoesApp avisa o líder pelo WhatsApp.)
 *
 * POST pao-enviar  multipart: arquivo, titulo, tipo (AUDIO|VIDEO), duracao_seg
 *   → só autor autorizado (appv3_pao_autores). Publica o pão diário de hoje
 *     com o arquivo e avisa o campo inteiro (sino + notificação). 201 { id }
 *
 * Erros { error, mensagem }: 401 NAO_AUTENTICADO · 403 ACESSO_RECUSADO ·
 * 403 NAO_AUTORIZADO · 404 NAO_ENCONTRADO · 400 DADOS_INVALIDOS · 413 ARQUIVO_GRANDE
 *
 * Autenticação: JWT do Supabase do app (o mesmo de /api/appv3/membro).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;
type P = { params: Promise<{ acao: string }> };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const erro = (status: number, codigo: string, mensagem: string) =>
  NextResponse.json({ error: codigo, mensagem }, { status, headers: CORS });
const ok = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: CORS });

/** Limites como no WhatsApp (o app já corta; aqui é a trava de verdade). */
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_SEG = 92;
const MAX_AUDIO_SEG = 182;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

async function perfilDoToken(req: NextRequest) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return prisma.appV3Perfil.findUnique({
    where: { authUserId: data.user.id },
    select: { id: true, nome: true, campoId: true, acesso: true, excluidoEm: true },
  });
}

/** Data de hoje no horário de Brasília (UTC-3), como coluna date. */
function hojeBrasilia(): Date {
  const d = new Date(Date.now() - 3 * 3600_000);
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export async function POST(req: NextRequest, { params }: P) {
  const { acao } = await params;
  const perfil = await perfilDoToken(req);
  if (!perfil) return erro(401, 'NAO_AUTENTICADO', 'Entre na sua conta para continuar.');
  if (perfil.excluidoEm || perfil.acesso !== 'APROVADO') return erro(403, 'ACESSO_RECUSADO', 'Sua conta ainda não foi aprovada pela secretaria.');

  try {
    if (acao === 'pao-enviar') return await enviarPao(req, perfil);
    return erro(404, 'NAO_ENCONTRADO', 'Ação desconhecida.');
  } catch (e) {
    console.error(`[appv3/acoes/${acao}]`, e);
    return erro(500, 'ERRO', 'Não foi possível concluir. Tente de novo.');
  }
}

type Perfil = NonNullable<Awaited<ReturnType<typeof perfilDoToken>>>;

async function enviarPao(req: NextRequest, perfil: Perfil) {
  const autor = await prisma.appV3PaoAutor.findFirst({ where: { campoId: perfil.campoId, perfilId: perfil.id, ativo: true }, select: { id: true } });
  if (!autor) return erro(403, 'NAO_AUTORIZADO', 'Só quem o pastor autorizou pode enviar o pão diário.');

  const form = await req.formData().catch(() => null);
  const arquivo = form?.get('arquivo');
  const titulo = String(form?.get('titulo') ?? '').trim().slice(0, 255);
  const tipo = String(form?.get('tipo') ?? '') === 'VIDEO' ? 'VIDEO' : 'AUDIO';
  const duracao = Math.max(0, Math.trunc(Number(form?.get('duracao_seg') ?? 0)) || 0);
  if (!(arquivo instanceof Blob) || arquivo.size === 0) return erro(400, 'DADOS_INVALIDOS', 'Grave o áudio ou o vídeo antes de enviar.');
  if (!titulo) return erro(400, 'DADOS_INVALIDOS', 'Dê um título para a mensagem.');
  const video = tipo === 'VIDEO';
  if (arquivo.size > (video ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES)) return erro(413, 'ARQUIVO_GRANDE', 'Arquivo grande demais. Grave uma mensagem mais curta.');
  if (duracao > (video ? MAX_VIDEO_SEG : MAX_AUDIO_SEG)) return erro(400, 'DADOS_INVALIDOS', video ? 'O vídeo pode ter no máximo 90 segundos.' : 'O áudio pode ter no máximo 3 minutos.');

  // iPhone pode gravar .mov (QuickTime); o resto é MP4 (vídeo) ou M4A (áudio AAC).
  const mov = video && /quicktime/i.test(arquivo.type);
  const tipoArquivo = video ? (mov ? 'video/quicktime' : 'video/mp4') : 'audio/mp4';
  const caminho = `pao/${perfil.campoId}/${Date.now()}-${perfil.id.slice(0, 8)}.${video ? (mov ? 'mov' : 'mp4') : 'm4a'}`;
  const { error } = await supabaseAdmin.storage.from('appv3-publico')
    .upload(caminho, Buffer.from(await arquivo.arrayBuffer()), { contentType: tipoArquivo, upsert: false });
  if (error) {
    console.error('[appv3/acoes] upload do pão diário falhou:', error.message);
    return erro(500, 'ERRO', 'Não foi possível guardar o arquivo. Tente de novo.');
  }
  const url = supabaseAdmin.storage.from('appv3-publico').getPublicUrl(caminho).data.publicUrl;

  const pao = await prisma.appV3PaoDiario.create({
    data: {
      campoId: perfil.campoId, data: hojeBrasilia(), titulo, pregador: perfil.nome,
      ...(video ? { videoUrl: url } : { audioUrl: url }),
      duracaoSeg: duracao, autorPerfilId: perfil.id, publicado: true,
    },
    select: { id: true },
  });
  await prisma.appV3Notificacao.create({
    data: { campoId: perfil.campoId, tipo: 'EVENT', titulo: `Pão diário: ${titulo}`.slice(0, 255), corpo: `${perfil.nome} enviou ${video ? 'um vídeo' : 'um áudio'} para a igreja.` },
  });
  return ok({ id: pao.id }, 201);
}
