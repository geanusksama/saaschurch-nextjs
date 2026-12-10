/**
 * Push dos avisos do app (Firebase Cloud Messaging, API HTTP v1) — gratuito.
 *
 * O app grava o token de cada celular em `appv3_dispositivos`. Todo aviso em
 * `appv3_notificacoes` (painel Mobile › Avisos, secretaria, EBD, pagamentos,
 * triggers do banco) ainda sem `push_enviado_em` é enviado aqui pelo cron
 * de cada minuto (api/cron/pastoral-cronograma) e marcado como enviado:
 * - perfil_id nulo → todos os celulares do campo;
 * - perfil_id → só os celulares da pessoa.
 * Quem desligou as notificações no perfil do app não recebe.
 *
 * Credencial: conta de serviço do projeto Firebase "ZionByte" na variável
 * FCM_SERVICE_ACCOUNT (JSON puro ou em base64). Sem ela, nada é enviado (os
 * avisos continuam no sino e no socket do app aberto).
 */
import { createSign } from 'node:crypto';
import { prisma } from '@/lib/prisma';

interface ContaServico { project_id: string; client_email: string; private_key: string; token_uri?: string }

function contaServico(): ContaServico | null {
  const bruto = process.env.FCM_SERVICE_ACCOUNT?.trim();
  if (!bruto) return null;
  try {
    const json = bruto.startsWith('{') ? bruto : Buffer.from(bruto, 'base64').toString('utf8');
    const c = JSON.parse(json) as ContaServico;
    return c.project_id && c.client_email && c.private_key ? c : null;
  } catch {
    return null;
  }
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');
let cache: { token: string; expira: number } | null = null;

/** Token OAuth de acesso ao FCM (assinatura RS256 da conta de serviço; vale 1 h). */
async function tokenAcesso(c: ContaServico): Promise<string> {
  if (cache && cache.expira > Date.now() + 60_000) return cache.token;
  const agora = Math.floor(Date.now() / 1000);
  const uri = c.token_uri ?? 'https://oauth2.googleapis.com/token';
  const corpo = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({
    iss: c.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: uri, iat: agora, exp: agora + 3600,
  }))}`;
  const assinatura = createSign('RSA-SHA256').update(corpo).sign(c.private_key);
  const r = await fetch(uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${corpo}.${b64url(assinatura)}` }),
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`FCM: token de acesso recusado (${j.error_description ?? r.status})`);
  cache = { token: j.access_token, expira: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

export interface MensagemPush { id: string; titulo: string; corpo?: string | null; imagem?: string | null; tipo?: string | null }

/** Envia a um celular. Devolve 'ok', 'invalido' (token velho: apagar) ou 'erro'. */
export async function enviarParaToken(token: string, m: MensagemPush, opcoes: { validar?: boolean } = {}): Promise<'ok' | 'invalido' | 'erro'> {
  const c = contaServico();
  if (!c) return 'erro';
  const acesso = await tokenAcesso(c);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${c.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      validate_only: opcoes.validar === true,
      message: {
        token,
        notification: { title: m.titulo.slice(0, 120), body: (m.corpo ?? '').slice(0, 500) || undefined, image: m.imagem || undefined },
        data: { id: m.id, tipo: m.tipo ?? '' },
        android: {
          priority: 'high',
          // tag = id do aviso: se o app aberto também mostrar, um substitui o outro.
          notification: { channel_id: 'avisos_igreja', tag: m.id },
        },
      },
    }),
  });
  if (r.ok) return 'ok';
  const txt = await r.text();
  // Token que o Google não reconhece mais (app desinstalado, token trocado): apagar.
  if (r.status === 404 || /UNREGISTERED|registration-token-not-registered|not a valid FCM registration token/i.test(txt)) return 'invalido';
  console.error('[push] FCM recusou:', r.status, txt.slice(0, 300));
  return 'erro';
}

export const pushConfigurado = () => contaServico() !== null;

/**
 * Envia os avisos pendentes (últimos 30 min). Cada aviso é reservado antes
 * (push_enviado_em) para dois crons simultâneos não mandarem duas vezes.
 */
export async function enviarPushPendentes(limite = 30): Promise<{ avisos: number; enviados: number; invalidos: number }> {
  const res = { avisos: 0, enviados: 0, invalidos: 0 };
  if (!pushConfigurado()) return res;
  const reservados = await prisma.$queryRaw<Array<{ id: string; campo_id: string; perfil_id: string | null; titulo: string; corpo: string | null; imagem_url: string | null; tipo: string | null }>>`
    update public.appv3_notificacoes n set push_enviado_em = now()
     where n.id in (select id from public.appv3_notificacoes
                     where push_enviado_em is null and criado_em > now() - interval '30 minutes'
                     order by criado_em limit ${limite} for update skip locked)
    returning n.id, n.campo_id, n.perfil_id, n.titulo, n.corpo, n.imagem_url, n.tipo`;
  for (const a of reservados) {
    res.avisos++;
    const destinos = await prisma.$queryRaw<Array<{ token: string }>>`
      select d.token from public.appv3_dispositivos d
        join public.appv3_perfis p on p.id = d.perfil_id
       where p.campo_id = ${a.campo_id}::uuid and p.acesso = 'APROVADO' and p.excluido_em is null
         and coalesce(p.notificacoes, true)
         and (${a.perfil_id}::uuid is null or p.id = ${a.perfil_id}::uuid)
       limit 20000`;
    const msg: MensagemPush = { id: a.id, titulo: a.titulo, corpo: a.corpo, imagem: a.imagem_url, tipo: a.tipo };
    // 10 envios em paralelo por vez.
    for (let i = 0; i < destinos.length; i += 10) {
      const lote = destinos.slice(i, i + 10);
      const r = await Promise.all(lote.map((d) => enviarParaToken(d.token, msg).catch(() => 'erro' as const)));
      const velhos = lote.filter((_, k) => r[k] === 'invalido').map((d) => d.token);
      res.enviados += r.filter((x) => x === 'ok').length;
      if (velhos.length) {
        res.invalidos += velhos.length;
        await prisma.$executeRaw`delete from public.appv3_dispositivos where token = any(${velhos}::text[])`;
      }
    }
  }
  return res;
}
