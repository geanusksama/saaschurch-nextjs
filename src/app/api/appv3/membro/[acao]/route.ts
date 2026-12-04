/**
 * App Igreja v3 — "Já sou membro" com código no WhatsApp.
 *
 * POST enviar-codigo  { rol, cpf }          → 200 { otp_token, telefone_mascarado }
 * POST confirmar      { otp_token, codigo } → 200 { ok: true }
 *
 * Entrada sem conta (sem sessão; o servidor devolve a sessão do Supabase):
 * POST entrar-enviar    { rol, cpf, telefone, campo_id } → 200 { otp_token, telefone_mascarado }
 * POST entrar-confirmar { otp_token, codigo }            → 200 { access_token, refresh_token, expires_at }
 *   Erros a mais: 409 CAMPO_DIFERENTE · 422 SEM_CAMPO · 400 TELEFONE_NAO_CONFERE
 *   403 CONTA_EXCLUIDA · 400 CODIGO_USADO · 409 USAR_SENHA (usuário do sistema entra com e-mail e senha)
 *   409 SEM_EMAIL_CONTA. Limites: 5/hora por membro; por IP, 60 falhas/hora.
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
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { validateCpf, verifyTokenDetalhado } from '@/lib/membroJwt';
import { sendTextViaZApi } from '@/lib/whatsappSendService';
import {
  codigoConfere, criarTokenOtp, ENTRADA_SEM_CONTA, escolherInstanciaWhatsApp, gerarCodigoApp, mascararTelefone, mensagemCodigo,
  membroAtivo, telefoneConfere,
} from '@/lib/mobile/vinculoMembro';
import { ErroEntrada, exigirContaSemSenha, sessaoParaMembro } from '@/lib/mobile/sessaoMembro';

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
/** Por IP só contam as falhas (enviar e confirmar): Wi-Fi da igreja e CGNAT dividem IP. */
const MAX_TENTATIVAS_IP_HORA = 60;
const UMA_HORA_MS = 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_LIMITE = 'Muitas tentativas. Tente de novo em uma hora.';
const MSG_INATIVO = 'Seu cadastro não está ativo. Procure a secretaria da sua igreja.';
const MSG_RECUSADO = 'Seu acesso foi recusado. Procure a secretaria da sua igreja.';
const MSG_JA_VINCULADO = 'Este cadastro já está ligado a outra conta do app.';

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

/** Campos do membro que resolvem regional e campo (mesma regra de appv3_localizar_membro). */
const SELECT_CAMPO = {
  churchId: true, regionalId: true, campoId: true,
  regional: { select: { campoId: true } },
  church: { select: { regionalId: true, regional: { select: { campoId: true } } } },
} as const;

type MembroComCampo = {
  regionalId: string | null; campoId: string | null;
  regional: { campoId: string | null } | null;
  church: { regionalId: string | null; regional: { campoId: string | null } | null };
};

/** Regional do membro ou da igreja; campo do membro ou da regional. */
function campoDoMembro(m: MembroComCampo): { regionalId: string | null; campoId: string | null } {
  const regionalId = m.regionalId ?? m.church.regionalId;
  const campoId = m.campoId ?? (m.regionalId ? m.regional?.campoId : m.church.regional?.campoId) ?? null;
  return { regionalId, campoId };
}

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
    select: { id: true, deletedAt: true, membershipStatus: true, ...SELECT_CAMPO },
  });
  if (!membro || !membroAtivo(membro)) {
    return erro(403, 'MEMBRO_INATIVO', 'Seu cadastro não está ativo. Procure a secretaria da sua igreja.');
  }
  if (await jaVinculadoAOutro(membro.id, perfilId)) {
    return erro(409, 'MEMBRO_JA_VINCULADO', 'Este cadastro já está ligado a outra conta do app.');
  }

  const { regionalId, campoId } = campoDoMembro(membro);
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

// ───────────────────────── Entrada sem conta ─────────────────────────

/** Primeiro item de x-forwarded-for (Traefik do Coolify); senão x-real-ip; senão null. */
function ipDaRequisicao(req: NextRequest): string | null {
  const xff = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (xff) return xff.slice(0, 100);
  const real = req.headers.get('x-real-ip')?.trim();
  return real ? real.slice(0, 100) : null;
}

const desdeUmaHora = () => ({ gt: new Date(Date.now() - UMA_HORA_MS) });

/** Registra a tentativa pelo IP e diz se o IP passou do limite. IP nulo não tem limite de IP. */
async function registrarPorIp(ip: string | null, soFalhas: boolean) {
  const linha = await prisma.appV3TentativaVinculo.create({ data: { ip, sucesso: false }, select: { id: true } });
  if (!ip) return { id: linha.id, estourou: false };
  const total = await prisma.appV3TentativaVinculo.count({
    where: { ip, criadoEm: desdeUmaHora(), ...(soFalhas ? { sucesso: false } : {}) },
  });
  return { id: linha.id, estourou: total > MAX_TENTATIVAS_IP_HORA };
}

/** Liga a tentativa ao membro e diz se o membro passou do limite. */
async function contarPorMembro(tentativaId: string, memberId: string, soFalhas: boolean) {
  await prisma.appV3TentativaVinculo.update({ where: { id: tentativaId }, data: { memberId } });
  const total = await prisma.appV3TentativaVinculo.count({
    where: { memberId, criadoEm: desdeUmaHora(), ...(soFalhas ? { sucesso: false } : {}) },
  });
  return total > MAX_TENTATIVAS_HORA;
}

async function entrarEnviar(ip: string | null, body: Record<string, unknown>) {
  // Por IP só as falhas contam (a linha fica sucesso=false até o código sair).
  const tentativa = await registrarPorIp(ip, true);
  if (tentativa.estourou) return erro(429, 'LIMITE_TENTATIVAS', MSG_LIMITE);

  const rol = parseInt(String(body.rol ?? '').replace(/\D/g, ''), 10);
  const cpf = String(body.cpf ?? '');
  const telefone = String(body.telefone ?? '');
  const campoEscolhido = String(body.campo_id ?? '');
  const telDigitos = telefone.replace(/\D/g, '');
  if (!Number.isFinite(rol) || rol <= 0 || !validateCpf(cpf) || telDigitos.length < 10 || telDigitos.length > 13 || !UUID_RE.test(campoEscolhido)) {
    return erro(400, 'DADOS_INVALIDOS', 'Confira o ROL, o CPF e o telefone.');
  }
  const cpfDigitos = cpf.replace(/\D/g, '');

  const candidatos = await prisma.member.findMany({
    where: { rol, deletedAt: null },
    select: { id: true, cpf: true, phone: true, mobile: true, membershipStatus: true, deletedAt: true, ...SELECT_CAMPO },
    take: 50,
  });
  const comCpf = candidatos
    .filter((m) => m.cpf && m.cpf.replace(/\D/g, '') === cpfDigitos)
    .map((m) => ({ ...m, ...campoDoMembro(m) }));
  if (comCpf.length === 0) {
    return erro(404, 'MEMBRO_NAO_ENCONTRADO', 'Membro não encontrado. Confira o ROL e o CPF.');
  }
  const membro = comCpf.find((m) => m.campoId === campoEscolhido) ?? comCpf.find((m) => m.campoId) ?? comCpf[0];
  if (!membro.campoId) return erro(422, 'SEM_CAMPO', 'Não foi possível identificar o campo do seu cadastro. Procure a secretaria da sua igreja.');
  if (membro.campoId !== campoEscolhido) {
    const campo = await prisma.campo.findUnique({ where: { id: membro.campoId }, select: { name: true } });
    return erro(409, 'CAMPO_DIFERENTE', `Seu cadastro é do campo ${campo?.name ?? 'de outra igreja'}.`);
  }

  if (await contarPorMembro(tentativa.id, membro.id, false)) return erro(429, 'LIMITE_TENTATIVAS', MSG_LIMITE);

  if (!membroAtivo(membro)) return erro(403, 'MEMBRO_INATIVO', MSG_INATIVO);
  // Destino: só o celular do cadastro (mobile, senão phone). O digitado nunca é destino.
  const destino = [membro.mobile, membro.phone].map((t) => (t || '').replace(/\D/g, '')).find((t) => t.length >= 10);
  if (!destino) {
    return erro(422, 'SEM_TELEFONE', 'Não há celular válido no seu cadastro. Peça à secretaria para atualizar.');
  }
  if (!telefoneConfere(telefone, [destino])) {
    return erro(400, 'TELEFONE_NAO_CONFERE', 'O telefone não confere com o do seu cadastro.');
  }

  // Usuário do sistema entra com e-mail e senha: 409 USAR_SENHA antes de qualquer código.
  const perfilAtual = await prisma.appV3Perfil.findUnique({ where: { memberId: membro.id }, select: { authUserId: true } });
  if (perfilAtual) await exigirContaSemSenha(perfilAtual.authUserId);

  const instancia = await escolherInstanciaWhatsApp();
  if (!instancia) return erro(503, 'SERVICO_INDISPONIVEL', 'Serviço de mensagens temporariamente indisponível.');

  const codigo = gerarCodigoApp();
  const envio = await sendTextViaZApi(instancia, destino, mensagemCodigo(codigo));
  if (envio.status === 'error') {
    console.error('[appv3/membro] entrar-enviar: envio do código falhou');
    return erro(502, 'ENVIO_FALHOU', 'Não foi possível enviar o código. Tente novamente.');
  }
  await marcarSucesso(tentativa.id);
  return ok({ otp_token: criarTokenOtp(ENTRADA_SEM_CONTA, membro.id, codigo), telefone_mascarado: mascararTelefone(destino) });
}

async function entrarConfirmar(ip: string | null, body: Record<string, unknown>) {
  const tentativa = await registrarPorIp(ip, true);
  if (tentativa.estourou) return erro(429, 'LIMITE_TENTATIVAS', MSG_LIMITE);

  const otpToken = String(body.otp_token ?? '');
  // Falhas também contam por membro: o membro vem do token assinado (antes de conferir o código).
  const assinado = verifyTokenDetalhado<{ auth_uid?: string; member_id?: string }>(otpToken);
  if (assinado.ok && assinado.payload.auth_uid === ENTRADA_SEM_CONTA && typeof assinado.payload.member_id === 'string'
    && UUID_RE.test(assinado.payload.member_id)) {
    if (await contarPorMembro(tentativa.id, assinado.payload.member_id, true)) return erro(429, 'LIMITE_TENTATIVAS', MSG_LIMITE);
  }

  const r = codigoConfere(otpToken, String(body.codigo ?? ''), ENTRADA_SEM_CONTA);
  if (!r.ok) {
    return erro(400, r.erro, r.erro === 'CODIGO_EXPIRADO' ? 'O código expirou. Peça um novo.' : 'Código incorreto.');
  }

  // Uso único: o hash do token entra uma vez só.
  try {
    await prisma.appV3CodigoUsado.create({ data: { hash: crypto.createHash('sha256').update(otpToken).digest('hex') } });
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return erro(400, 'CODIGO_USADO', 'Este código já foi usado. Peça um novo.');
    throw e;
  }

  const membro = await prisma.member.findUnique({
    where: { id: r.memberId },
    select: { id: true, fullName: true, mobile: true, phone: true, deletedAt: true, membershipStatus: true, ...SELECT_CAMPO },
  });
  if (!membro || !membroAtivo(membro)) return erro(403, 'MEMBRO_INATIVO', MSG_INATIVO);
  const { regionalId, campoId } = campoDoMembro(membro);
  if (!campoId) return erro(422, 'SEM_CAMPO', 'Não foi possível identificar o campo do seu cadastro. Procure a secretaria da sua igreja.');

  const selectPerfil = { id: true, authUserId: true, acesso: true, excluidoEm: true } as const;
  type PerfilLido = { id: string; authUserId: string; acesso: string; excluidoEm: Date | null };
  const barrado = (p: PerfilLido) => {
    if (p.acesso === 'RECUSADO') return erro(403, 'ACESSO_RECUSADO', MSG_RECUSADO);
    if (p.excluidoEm) return erro(403, 'CONTA_EXCLUIDA', 'Sua conta do app foi excluída. Procure a secretaria da sua igreja.');
    return null;
  };

  const perfil = await prisma.appV3Perfil.findUnique({ where: { memberId: membro.id }, select: selectPerfil });
  if (perfil) {
    const negado = barrado(perfil);
    if (negado) return negado;
  }

  const sessao = await sessaoParaMembro(membro.id, perfil ? { authUserId: perfil.authUserId } : null);
  const agora = new Date();

  if (perfil) {
    if (perfil.acesso !== 'APROVADO') {
      // Condicional: uma recusa ou exclusão feita no meio do caminho prevalece.
      const { count } = await prisma.appV3Perfil.updateMany({
        where: { id: perfil.id, excluidoEm: null, NOT: { acesso: 'RECUSADO' } },
        data: { acesso: 'APROVADO', acessoEm: agora, acessoMotivo: 'Entrou por código no WhatsApp', acessoPor: null, atualizadoEm: agora },
      });
      if (count === 0) return erro(403, 'ACESSO_RECUSADO', MSG_RECUSADO);
    }
  } else {
    const celular = [membro.mobile, membro.phone].find((t) => (t || '').replace(/\D/g, '').length >= 10) ?? null;
    try {
      await prisma.appV3Perfil.create({
        data: {
          authUserId: sessao.authUserId, memberId: membro.id, churchId: membro.churchId, regionalId, campoId,
          nome: membro.fullName.slice(0, 255), celular: celular ? celular.slice(0, 20) : null, email: null,
          acesso: 'APROVADO', acessoEm: agora, acessoMotivo: 'Entrou por código no WhatsApp', acessoPor: null,
          vinculadoEm: agora,
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e;
      // Outra confirmação simultânea criou primeiro: relê e segue só se for a mesma conta.
      const relido = await prisma.appV3Perfil.findUnique({ where: { memberId: membro.id }, select: selectPerfil });
      if (!relido || relido.authUserId !== sessao.authUserId) return erro(409, 'MEMBRO_JA_VINCULADO', MSG_JA_VINCULADO);
      const negado = barrado(relido);
      if (negado) return negado;
    }
  }

  await marcarSucesso(tentativa.id);
  return ok({ access_token: sessao.access_token, refresh_token: sessao.refresh_token, expires_at: sessao.expires_at });
}

export async function POST(req: NextRequest, { params }: P) {
  try {
    const { acao } = await params;
    // Entrada sem conta: antes do uidDoToken (não exige sessão).
    if (acao === 'entrar-enviar' || acao === 'entrar-confirmar') {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const corpo = body && typeof body === 'object' ? body : {};
      const ip = ipDaRequisicao(req);
      return acao === 'entrar-enviar' ? await entrarEnviar(ip, corpo) : await entrarConfirmar(ip, corpo);
    }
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
    if (e instanceof ErroEntrada) return erro(e.status, e.codigo, e.message);
    // Só rótulo fixo, tipo e código: a mensagem do Prisma ecoa os argumentos (nome, telefone).
    const x = e as { code?: string; name?: string };
    console.error('[appv3/membro] erro interno', x?.name ?? '', x?.code ?? '');
    return erro(500, 'ERRO_INTERNO', 'Erro interno.');
  }
}
