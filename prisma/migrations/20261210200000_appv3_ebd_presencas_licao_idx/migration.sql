-- appv3_2026_12_ebd_presencas_licao_idx.sql — 3 bancos. Idempotente.
-- FK licao_id (on delete set null) sem índice: apagar uma lição varria todas
-- as presenças (40 ms por lição com 520 mil presenças, medido em 10/12/2026).
create index if not exists appv3_ebd_presencas_licao_idx on public.appv3_ebd_presencas(licao_id) where licao_id is not null;
