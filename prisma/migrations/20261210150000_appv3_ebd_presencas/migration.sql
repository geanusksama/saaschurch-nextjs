-- =============================================================================
-- Diário de classe da EBD (sistema › Mobile › Diário da EBD), 10/12/2026.
-- Uma linha por aluno × turma × domingo. O professor marca no sistema; o app
-- não lê nem grava aqui (o aluno só recebe o aviso de ausência no sino).
-- Idempotente. Vai para TODOS os bancos de igreja das VPS.
-- =============================================================================
create table if not exists public.appv3_ebd_presencas (
  id             uuid primary key default gen_random_uuid(),
  turma_id       uuid not null references public.appv3_ebd_turmas(id) on delete cascade,
  perfil_id      uuid not null references public.appv3_perfis(id) on delete cascade,
  data           date not null,
  presente       boolean not null,
  licao_id       uuid references public.appv3_ebd_licoes(id) on delete set null,
  registrado_por uuid,
  avisado_em     timestamptz,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  constraint appv3_ebd_presencas_turma_perfil_data_key unique (turma_id, perfil_id, data)
);
create index if not exists appv3_ebd_presencas_turma_data_idx on public.appv3_ebd_presencas(turma_id, data);
create index if not exists appv3_ebd_presencas_perfil_idx on public.appv3_ebd_presencas(perfil_id);
-- Só o sistema (service role / Prisma) lê e grava: RLS ligada e nenhuma política para o app.
alter table public.appv3_ebd_presencas enable row level security;

