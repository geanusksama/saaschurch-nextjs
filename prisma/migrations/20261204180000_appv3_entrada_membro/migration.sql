-- Copia de appv3/app/supabase/appv3_entrada_membro.sql; manter em sincronia com o original.
-- Deve rodar depois das migrations de schema do appv3 (garantido pelo timestamp).
-- =============================================================================
-- appv3 · entrada de membro (limites por membro/IP e código de uso único)
-- Roda DEPOIS de appv3_schema.sql. Idempotente: pode rodar várias vezes.
-- A tentativa deixa de depender de conta logada: conta por membro e por IP.
-- Só o servidor grava em appv3_codigos_usados (RLS ligado, sem policy).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tentativas: sem conta logada, por membro e por IP
-- -----------------------------------------------------------------------------
alter table public.appv3_tentativas_vinculo alter column auth_user_id drop not null;
alter table public.appv3_tentativas_vinculo add column if not exists member_id uuid;
alter table public.appv3_tentativas_vinculo add column if not exists ip text;

create index if not exists appv3_tentativas_vinculo_membro_idx on public.appv3_tentativas_vinculo(member_id, criado_em);
create index if not exists appv3_tentativas_vinculo_ip_idx on public.appv3_tentativas_vinculo(ip, criado_em);

-- -----------------------------------------------------------------------------
-- 2. Códigos de uso único (sha256 do otp_token já usado)
-- -----------------------------------------------------------------------------
create table if not exists public.appv3_codigos_usados (
  hash     text primary key,
  usado_em timestamptz not null default now()
);

alter table public.appv3_codigos_usados enable row level security;
revoke all on public.appv3_codigos_usados from anon, authenticated;
