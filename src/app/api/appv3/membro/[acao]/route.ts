/**
 * App Igreja v3 — "Já sou membro" com código no WhatsApp.
 *
 * POST enviar-codigo  { rol, cpf }          → 200 { otp_token, telefone_mascarado }
 * POST confirmar      { otp_token, codigo } → 200 { ok: true }
 *
 * Erros (corpo { error: <CODIGO>, mensagem }):
 *   401 NAO_AUTENTICADO · 403 ACESSO_RECUSADO · 409 SEM_PERFIL · 409 MEMBRO_JA_VINCULADO
 *   429 LIMITE_TENTATIVAS · 400 DADOS_INVALIDOS · 404 MEMBRO_NAO_ENCONTRADO
 *   403 MEMBRO_INATIVO · 422 SEM_TELEFONE · 503 SERVICO_INDISPONIVEL · 502 ENVIO_FALHOU
 *   400 CODIGO_INVALIDO · 400 CODIGO_EXPIRADO
 *
 * Autenticação: JWT do Supabase do app (sem withAuth, que cria `users` pending).
 * Só membro ATIVO aprova o perfil sozinho; o código vai ao telefone do cadastro.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { validateCpf } from '@/lib/membroJwt';
import { sendTextViaZApi } from '@/lib/whatsappSendService';
import {
  codigoConfere, criarTokenOtp, escolherInstanciaWhatsApp, gerarCodigoApp, mascararTelefone, mensagemCodigo, membroAtivo,
} from '@/lib/mobile/vinculoMembro';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ acao: string }> };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const erro = (status: number, codigo: string, mensagem: string) =>
  NextResponse.json({ error: codigo, mensagem }, { status, headers: CORS });
const ok = (d: unknown) => NextResponse.json(d, { headers: CORS });

const MAX_TENTATIVAS_HORA = 5;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

async function uidDoToken(req: NextRequest): Promise<string | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error || !data?.user ? null : data.user.id;
}

/**
 * Registra a tentativa ANTES de contar (a própria linha entra na conta), para que
 * requisições paralelas não furem o limite. `soFalhas`: confirmar só conta erros.
 */
async function registrarEContar(uid: string, soFalhas: boolean) {
  const linha = await prisma.appV3TentativaVinculo.create({ data: { authUserId: uid, sucesso: false }, select: { id: true } });
  const total = await prisma.appV3TentativaVinculo.count({
    where: {
      authUserId: uid,
      criadoEm: { gt: new Date(Date.now() - 60 * 60 * 1000) },
      ...(soFalhas ? { sucesso: false } : {}),
    },
  });
  return { id: linha.id, estourou: total > MAX_TENTATIVAS_HORA };
}
const marcarSucesso = (id: string) => prisma.appV3TentativaVinculo.update({ where: { id }, data: { sucesso: true } });

async function jaVinculadoAOutro(memberId: string, perfilId: string) {
  const outro = await prisma.appV3Perfil.findFirst({
    where: { memberId, id: { not: perfilId } },
    select: { id: true },
  });
  return !!outro;
}

async function enviarCodigo(uid: string, perfilId: string, body: { rol?: unknown; cpf?: unknown }) {
  const tentativa = await registrarEContar(uid, false);
  if (tentativa.estourou) return erro(429, 'LIMITE_TENTATIVAS', 'Muitas tentativas. Tente de novo em uma hora.');
  const rol = parseInt(String(body.rol ?? '').replace(/\D/g, ''), 10);
  const cpf = String(body.cpf ?? '');
  if (!Number.isFinite(rol) || rol <= 0 || !validateCpf(cpf)) {
    return erro(400, 'DADOS_INVALIDOS', 'Confira o ROL e o CPF.');
  }
  const cpfDigitos = cpf.replace(/\D/g, '');

  const candidatos = await prisma.member.findMany({
    where: { rol, deletedAt: null },
    select: { id: true, cpf: true, phone: true, mobile: true, membershipStatus: true, deletedAt: true },
  });
  const membro = candidatos.find((m) => m.cpf && m.cpf.replace(/\D/g, '') === cpfDigitos) ?? null;
  if (!membro) {
    return erro(404, 'MEMBRO_NAO_ENCONTRADO', 'Membro não encontrado. Confira o ROL e o CPF.');
  }
  if (!membroAtivo(membro)) {
    return erro(403, 'MEMBRO_INATIVO', 'Seu cadastro não está ativo. Procure a secretaria da sua igreja.');
  }
  if (await jaVinculadoAOutro(membro.id, perfilId)) {
    return erro(409, 'MEMBRO_JA_VINCULADO', 'Este cadastro já está ligado a outra conta do app.');
  }
  const telefone = [membro.mobile, membro.phone].map((t) => (t || '').replace(/\D/g, '')).find((t) => t.length >= 10);
  if (!telefone) {
    return erro(422, 'SEM_TELEFONE', 'Não há celular válido no seu cadastro. Peça à secretaria para atualizar.');
  }

  const instancia = await escolherInstanciaWhatsApp();
  if (!instancia) return erro(503, 'SERVICO_INDISPONIVEL', 'Serviço de mensagens temporariamente indisponível.');

  const codigo = gerarCodigoApp();
  const envio = await sendTextViaZApi(instancia, telefone, mensagemCodigo(codigo));
  if (envio.status === 'error') {
    console.error('[appv3/membro] envio do código falhou:', envio.error);
    return erro(502, 'ENVIO_FALHOU', 'Não foi possível enviar o código. Tente novamente.');
  }
  await marcarSucesso(tentativa.id);
  return ok({ otp_token: criarTokenOtp(uid, membro.id, codigo), telefone_mascarado: mascararTelefone(telefone) });
}

async function confirmar(uid: string, perfilId: string, body: { otp_token?: unknown; codigo?: unknown }) {
  const tentativa = await registrarEContar(uid, true);
  if (tentativa.estourou) return erro(429, 'LIMITE_TENTATIVAS', 'Muitas tentativas. Tente de novo em uma hora.');
  const r = codigoConfere(String(body.otp_token ?? ''), String(body.codigo ?? ''), uid);
  if (!r.ok) {
    return erro(400, r.erro, r.erro === 'CODIGO_EXPIRADO' ? 'O código expirou. Peça um novo.' : 'Código incorreto.');
  }

  const membro = await prisma.member.findUnique({
    where: { id: r.memberId },
    select: {
      id: true, churchId: true, regionalId: true, campoId: true, deletedAt: true, membershipStatus: true,
      regional: { select: { campoId: true } },
      church: { select: { regionalId: true, regional: { select: { campoId: true } } } },
    },
  });
  if (!membro || !membroAtivo(membro)) {
    return erro(403, 'MEMBRO_INATIVO', 'Seu cadastro não está ativo. Procure a secretaria da sua igreja.');
  }
  if (await jaVinculadoAOutro(membro.id, perfilId)) {
    return erro(409, 'MEMBRO_JA_VINCULADO', 'Este cadastro já está ligado a outra conta do app.');
  }

  // Mesma resolução de appv3_localizar_membro: regional do membro ou da igreja; campo do membro ou da regional.
  const regionalId = membro.regionalId ?? membro.church.regionalId;
  const campoId = membro.campoId ?? (membro.regionalId ? membro.regional?.campoId : membro.church.regional?.campoId);
  if (!campoId) return erro(409, 'SEM_CAMPO', 'Não foi possível identificar o campo do seu cadastro.');

  const agora = new Date();
  try {
    // Condicional: uma recusa da secretaria feita entre o envio e a confirmação prevalece.
    const { count } = await prisma.appV3Perfil.updateMany({
      where: { id: perfilId, NOT: { acesso: 'RECUSADO' } },
      data: {
        memberId: membro.id, churchId: membro.churchId, regionalId, campoId,
        acesso: 'APROVADO', acessoEm: agora, acessoMotivo: 'Confirmado por código no WhatsApp', acessoPor: null,
        vinculadoEm: agora, atualizadoEm: agora,
      },
    });
    if (count === 0) return erro(403, 'ACESSO_RECUSADO', 'Seu acesso foi recusado. Procure a secretaria da sua igreja.');
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') {
      return erro(409, 'MEMBRO_JA_VINCULADO', 'Este cadastro já está ligado a outra conta do app.');
    }
    throw e;
  }
  await marcarSucesso(tentativa.id);
  return ok({ ok: true });
}

export async function POST(req: NextRequest, { params }: P) {
  try {
    const { acao } = await params;
    if (acao !== 'enviar-codigo' && acao !== 'confirmar') return erro(404, 'NAO_ENCONTRADO', 'Rota inexistente.');

    const uid = await uidDoToken(req);
    if (!uid) return erro(401, 'NAO_AUTENTICADO', 'Entre na sua conta.');
    const perfil = await prisma.appV3Perfil.findUnique({
      where: { authUserId: uid },
      select: { id: true, excluidoEm: true, acesso: true },
    });
    if (!perfil || perfil.excluidoEm) return erro(409, 'SEM_PERFIL', 'Perfil do app não encontrado.');

    if (perfil.acesso === 'RECUSADO') return erro(403, 'ACESSO_RECUSADO', 'Seu acesso foi recusado. Procure a secretaria da sua igreja.');

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return acao === 'enviar-codigo' ? await enviarCodigo(uid, perfil.id, body) : await confirmar(uid, perfil.id, body);
  } catch (e) {
    console.error('[appv3/membro]', e);
    return erro(500, 'ERRO_INTERNO', 'Erro interno.');
  }
}
