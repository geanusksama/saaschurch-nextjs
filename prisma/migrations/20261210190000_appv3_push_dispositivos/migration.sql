-- appv3_2026_12_push_dispositivos.sql — 3 bancos. Idempotente.
-- Push dos avisos com o app fechado (Firebase Cloud Messaging, projeto
-- "ZionByte", gratuito). O app registra o token do celular; o sistema
-- (src/lib/mobile/pushFcm.ts, cron de cada minuto) envia os avisos novos.

-- 1. Celulares de cada pessoa. Sem política: só as funções abaixo e o
--    servidor (dono) leem e gravam.
create table if not exists public.appv3_dispositivos (
  token         text primary key,
  perfil_id     uuid not null references public.appv3_perfis(id) on delete cascade,
  plataforma    varchar(10) not null default 'android',
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists appv3_dispositivos_perfil_idx on public.appv3_dispositivos(perfil_id);
alter table public.appv3_dispositivos enable row level security;

-- 2. Aviso já enviado por push (o cron só pega os que estão sem data).
alter table public.appv3_notificacoes add column if not exists push_enviado_em timestamptz;
create index if not exists appv3_notificacoes_push_pend_idx on public.appv3_notificacoes(criado_em)
  where push_enviado_em is null;
-- Avisos que já existiam não são enviados de novo quando o push começar.
update public.appv3_notificacoes set push_enviado_em = criado_em where push_enviado_em is null and criado_em < now() - interval '30 minutes';

-- 3. O app registra o celular (ao entrar e quando o Google troca o token).
--    Um token muda de dono quando outra pessoa entra no mesmo celular.
create or replace function public.appv3_registrar_dispositivo(p_token text, p_plataforma text default 'android')
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_perfil uuid := public.appv3_exigir_aprovado();
begin
  if v_perfil is null or coalesce(trim(p_token), '') = '' or length(p_token) > 4096 then return; end if;
  insert into public.appv3_dispositivos (token, perfil_id, plataforma)
  values (p_token, v_perfil, left(coalesce(nullif(p_plataforma, ''), 'android'), 10))
  on conflict (token) do update set perfil_id = excluded.perfil_id, plataforma = excluded.plataforma, atualizado_em = now();
end $$;
grant execute on function public.appv3_registrar_dispositivo(text, text) to authenticated;

-- 4. Ao sair da conta: o celular para de receber os avisos dela.
create or replace function public.appv3_remover_dispositivo(p_token text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.appv3_dispositivos where token = p_token and perfil_id = public.appv3_meu_perfil_id();
end $$;
grant execute on function public.appv3_remover_dispositivo(text) to authenticated;
