-- =============================================================================
-- App Igreja v3 — 10/12/2026
-- Shorts, pão diário gravado no app, galeria da igreja, imagem e tempo real
-- nos avisos, líder com foto/contato nos ministérios.
--
-- Idempotente. Vai para TODOS os bancos de igreja das VPS (Campinas, Ibirité,
-- Vila Solange e os que existirem), um de cada vez, com conferência no fim.
-- Depois: Prisma (saaschurch) + baseline regerado (AGENTS.md, Regra nº 1).
-- A troca da CHECK de appv3_midias.tipo é afrouxamento: o baseline não
-- replica sozinho, por isso também vai em baseline/98_patches.sql.
-- =============================================================================

-- 1. Shorts na aba Cultos ------------------------------------------------------
alter table public.appv3_midias drop constraint if exists appv3_midias_tipo_check;
alter table public.appv3_midias add constraint appv3_midias_tipo_check
  check (tipo in ('VIDEO', 'AUDIO', 'SHORT'));

-- 2. Pão diário gravado no app por autores autorizados pelo pastor ------------
alter table public.appv3_pao_diario
  add column if not exists video_url text,
  add column if not exists duracao_seg integer not null default 0,
  add column if not exists autor_perfil_id uuid references public.appv3_perfis(id) on delete set null;

create table if not exists public.appv3_pao_autores (
  id         uuid primary key default gen_random_uuid(),
  campo_id   uuid not null references public.campos(id) on delete cascade,
  perfil_id  uuid not null references public.appv3_perfis(id) on delete cascade,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now(),
  constraint appv3_pao_autores_campo_perfil_key unique (campo_id, perfil_id)
);
create index if not exists appv3_pao_autores_perfil_idx on public.appv3_pao_autores(perfil_id);
alter table public.appv3_pao_autores enable row level security;
grant select on public.appv3_pao_autores to authenticated;
-- A pessoa só enxerga a própria autorização (o app usa para mostrar o botão "Gravar").
drop policy if exists appv3_pao_autores_proprio on public.appv3_pao_autores;
create policy appv3_pao_autores_proprio on public.appv3_pao_autores for select to authenticated
  using (perfil_id = public.appv3_meu_perfil_id());

-- 3. Galeria da igreja (as mesmas fotos do Instagram, com link do post) --------
create table if not exists public.appv3_galeria (
  id          uuid primary key default gen_random_uuid(),
  campo_id    uuid not null references public.campos(id) on delete cascade,
  imagem_url  text not null,
  link        text,
  legenda     varchar(500),
  ordem       integer not null default 0,
  publicado   boolean not null default true,
  criado_em   timestamptz not null default now()
);
create index if not exists appv3_galeria_campo_idx on public.appv3_galeria(campo_id, ordem);
alter table public.appv3_galeria enable row level security;
grant select on public.appv3_galeria to authenticated;
drop policy if exists appv3_galeria_leitura on public.appv3_galeria;
create policy appv3_galeria_leitura on public.appv3_galeria for select to authenticated
  using (publicado and campo_id = public.appv3_meu_campo_id());

-- 4. Avisos: imagem (modelo "convite para o culto") e tempo real -----------------
alter table public.appv3_notificacoes add column if not exists imagem_url text;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appv3_notificacoes') then
    alter publication supabase_realtime add table public.appv3_notificacoes;
  end if;
end $$;

-- 5. Ministérios: foto do líder e se ele tem telefone (recebe o WhatsApp) -------
create or replace function public.appv3_ministerios()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'nome') from (
      select distinct on (lower(mi.name)) jsonb_build_object(
        'id', mi.id, 'nome', mi.name, 'descricao', mi.description, 'cor', mi.color, 'icone', mi.icon,
        'lider', lm.full_name, 'lider_foto', lm.photo_url,
        'lider_contato', length(regexp_replace(coalesce(nullif(lm.mobile, ''), nullif(lm.phone, ''), mi.phone, ''), '\D', '', 'g')) >= 10,
        'publico', inf.publico, 'agenda', inf.agenda, 'imagem_url', inf.imagem_url) x
      from public.ministries mi
      left join public.churches c on c.id = mi.church_id
      left join public.regionais r on r.id = c.regional_id
      left join public.members lm on lm.id = mi.leader_id
      left join public.appv3_ministerio_info inf on inf.ministry_id = mi.id
      where mi.is_active and mi.deleted_at is null
        and (mi.campo_id = p.campo_id or r.campo_id = p.campo_id)
      order by lower(mi.name), (mi.church_id = p.church_id) desc nulls last, mi.created_at
    ) s), '[]'::jsonb);
end $$;
grant execute on function public.appv3_ministerios() to authenticated;

-- 6. Cartões convite no padrão 1140 x 718: fundo sem texto + texto do app ----------
-- (sem cruz e sem número de cartão). cor = bolinha do modelo no app.
alter table public.appv3_convite_modelos
  add column if not exists fundo_url text,
  add column if not exists cor_fundo varchar(9),
  add column if not exists cor_texto varchar(9),
  add column if not exists cor_suave varchar(9),
  add column if not exists fonte_titulo varchar(60),
  add column if not exists titulo_tamanho smallint not null default 104,
  add column if not exists titulo_peso smallint not null default 700,
  add column if not exists titulo_linha numeric(4,2) not null default 1,
  add column if not exists data_fixa date;
alter table public.appv3_convite_modelos alter column titulo type varchar(160);
