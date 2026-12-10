-- Liderança local: apresentação (texto) e trajetória (linha do tempo) — 10/12/2026.
-- Colunas vão para TODOS os bancos; o conteúdo do Pr. Manoel vai em
-- appv3_2026_12_lideranca_manoel.sql (só Campinas). Idempotente.
alter table public.appv3_lideranca
  add column if not exists bio text,
  add column if not exists marcos jsonb not null default '[]'::jsonb;
