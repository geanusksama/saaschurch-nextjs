-- appv3_2026_12_midias_curtidas.sql — 3 bancos. Idempotente.
-- Aba Cultos do app: curtidas (coração) em shorts, vídeos e devocionais; lista
-- por tipo carregada aos poucos; fileiras por série (campo "Série" do cadastro
-- em Mobile › Cultos). Sem comentários (decisão do dono, 10/12/2026).

-- 1. Curtidas: uma por pessoa por mídia. Sem política: só as funções abaixo
--    (security definer) leem e gravam.
create table if not exists public.appv3_midia_curtidas (
  midia_id  uuid not null references public.appv3_midias(id) on delete cascade,
  perfil_id uuid not null references public.appv3_perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (midia_id, perfil_id)
);
create index if not exists appv3_midia_curtidas_perfil_idx on public.appv3_midia_curtidas(perfil_id);
alter table public.appv3_midia_curtidas enable row level security;

-- Lista por tipo (e série) em ordem de publicação.
create index if not exists appv3_midias_campo_tipo_idx on public.appv3_midias(campo_id, tipo, publicado_em desc);

-- 2. Mídia + curtidas, no formato que o app lê.
create or replace function public.appv3__midia_json(m public.appv3_midias, p_perfil uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(m) || jsonb_build_object(
    'curtidas', (select count(*) from public.appv3_midia_curtidas c where c.midia_id = m.id),
    'curti', exists (select 1 from public.appv3_midia_curtidas c where c.midia_id = m.id and c.perfil_id = p_perfil))
$$;
revoke all on function public.appv3__midia_json(public.appv3_midias, uuid) from public, anon, authenticated;

-- 3. Uma página da aba (p_serie nula = todas as séries).
create or replace function public.appv3_midias_lista(p_tipo text, p_serie text default null, p_limite int default 12, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public.appv3__midia_json(m, p.id) order by m.publicado_em desc, m.criado_em desc, m.id)
      from (select * from public.appv3_midias m
             where m.campo_id = p.campo_id and m.publicado and m.tipo = upper(p_tipo)
               and (p_serie is null or m.serie = p_serie)
             order by m.publicado_em desc, m.criado_em desc, m.id
             limit least(greatest(coalesce(p_limite, 12), 1), 50) offset greatest(coalesce(p_offset, 0), 0)) m
  ), '[]'::jsonb);
end $$;
grant execute on function public.appv3_midias_lista(text, text, int, int) to authenticated;

-- 4. Fileiras por série (as 8 com publicação mais recente), cada uma com as
--    primeiras mídias e o total para o "Ver tudo".
create or replace function public.appv3_midias_series(p_tipo text, p_por_serie int default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('serie', s.serie, 'total', s.total, 'itens', (
             select coalesce(jsonb_agg(public.appv3__midia_json(m, p.id) order by m.publicado_em desc, m.criado_em desc, m.id), '[]'::jsonb)
               from (select * from public.appv3_midias m
                      where m.campo_id = p.campo_id and m.publicado and m.tipo = upper(p_tipo) and m.serie = s.serie
                      order by m.publicado_em desc, m.criado_em desc, m.id
                      limit least(greatest(coalesce(p_por_serie, 10), 1), 20)) m))
           order by s.ultima desc)
      from (select m.serie, count(*) total, max(m.publicado_em) ultima
              from public.appv3_midias m
             where m.campo_id = p.campo_id and m.publicado and m.tipo = upper(p_tipo) and nullif(trim(m.serie), '') is not null
             group by m.serie order by max(m.publicado_em) desc limit 8) s
  ), '[]'::jsonb);
end $$;
grant execute on function public.appv3_midias_series(text, int) to authenticated;

-- 5. Curtir / descurtir (alterna). Devolve o estado novo e o total.
create or replace function public.appv3_curtir_midia(p_midia uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare p public.appv3_perfis; v_curti boolean;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then raise exception 'NAO_APROVADO'; end if;
  if not exists (select 1 from public.appv3_midias where id = p_midia and campo_id = p.campo_id and publicado) then
    raise exception 'Mídia não encontrada';
  end if;
  delete from public.appv3_midia_curtidas where midia_id = p_midia and perfil_id = p.id;
  v_curti := not found;
  if v_curti then
    insert into public.appv3_midia_curtidas (midia_id, perfil_id) values (p_midia, p.id) on conflict do nothing;
  end if;
  return jsonb_build_object('curti', v_curti,
    'curtidas', (select count(*) from public.appv3_midia_curtidas where midia_id = p_midia));
end $$;
grant execute on function public.appv3_curtir_midia(uuid) to authenticated;
