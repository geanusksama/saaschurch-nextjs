-- Copia de appv3/app/supabase/appv3_acesso.sql; manter em sincronia com o original.
-- Deve rodar depois das migrations de schema do appv3 (garantido pelo timestamp).
-- =============================================================================
-- appv3 · situação de acesso do perfil (aprovação pela secretaria do campo)
-- Roda DEPOIS de appv3_schema.sql. Idempotente: pode rodar várias vezes.
-- Só quem está APROVADO enxerga appv3_meu_perfil_id()/appv3_meu_campo_id(), que
-- sustentam as políticas RLS e as funções autenticadas.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Colunas
-- -----------------------------------------------------------------------------
alter table public.appv3_perfis add column if not exists acesso text not null default 'PENDENTE';
alter table public.appv3_perfis add column if not exists acesso_por uuid;       -- users.id de quem decidiu
alter table public.appv3_perfis add column if not exists acesso_em timestamptz; -- marca de que o acesso já foi classificado
alter table public.appv3_perfis add column if not exists acesso_motivo text;

alter table public.appv3_perfis drop constraint if exists appv3_perfis_acesso_chk;
alter table public.appv3_perfis add constraint appv3_perfis_acesso_chk
  check (acesso in ('PENDENTE', 'APROVADO', 'RECUSADO'));

-- Fila da secretaria: pendentes por campo
create index if not exists appv3_perfis_acesso_idx on public.appv3_perfis(campo_id, acesso);

-- -----------------------------------------------------------------------------
-- 2. Usuário do sistema (public.users do saaschurch)
-- -----------------------------------------------------------------------------
create or replace function public.appv3_usuario_sistema(p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users u
     where lower(u.email) = lower(p_email)
       and u.is_active is true
       and u.deleted_at is null
       and u.profile_type is distinct from 'pending'
  )
$$;

-- O usuário do sistema vale nesse campo? users.campo_id, user_campos, ou global (master/admin).
create or replace function public.appv3_usuario_sistema_campo(p_email text, p_campo uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users u
     where lower(u.email) = lower(p_email)
       and u.is_active is true
       and u.deleted_at is null
       and u.profile_type is distinct from 'pending'
       and (u.profile_type in ('master', 'admin')
            or u.campo_id = p_campo
            or exists (select 1 from public.user_campos uc where uc.user_id = u.id and uc.campo_id = p_campo))
  )
$$;

-- Consulta de e-mails: só as funções do app (security definer) e o servidor usam.
revoke all on function public.appv3_usuario_sistema(text) from public, anon, authenticated;
revoke all on function public.appv3_usuario_sistema_campo(text, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Funções que sustentam as políticas: só aprovado
-- -----------------------------------------------------------------------------
create or replace function public.appv3_meu_perfil_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.appv3_perfis where auth_user_id = auth.uid() and acesso = 'APROVADO'
$$;

create or replace function public.appv3_meu_campo_id()
returns uuid language sql stable security definer set search_path = public as $$
  select campo_id from public.appv3_perfis where auth_user_id = auth.uid() and acesso = 'APROVADO'
$$;

-- Situação para o app montar a mensagem; nulo se ainda não há perfil.
create or replace function public.appv3_meu_acesso()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('situacao', p.acesso, 'campo_id', p.campo_id, 'campo_nome', c.name, 'motivo', p.acesso_motivo)
    from public.appv3_perfis p
    left join public.campos c on c.id = p.campo_id
   where p.auth_user_id = auth.uid()
$$;
revoke all on function public.appv3_meu_acesso() from public, anon;
grant execute on function public.appv3_meu_acesso() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Criar/atualizar perfil (mesma assinatura)
--    novo: APROVADO se usuário do sistema válido no campo escolhido, senão PENDENTE.
--    existente: atualizar não muda o acesso; trocar de campo volta para PENDENTE
--    (exceto usuário do sistema que tem o campo novo).
-- -----------------------------------------------------------------------------
create or replace function public.appv3_criar_perfil(p_campo uuid, p_regional uuid, p_igreja uuid, p_nome text, p_celular text)
returns public.appv3_perfis language plpgsql security definer set search_path = public as $$
declare
  p public.appv3_perfis; v_email text; v_old public.appv3_perfis;
  v_muda boolean; v_sis_campo boolean;
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADO'; end if;
  if not exists (select 1 from public.churches c join public.regionais r on r.id = c.regional_id
                  where c.id = p_igreja and r.id = p_regional and r.campo_id = p_campo) then
    raise exception 'IGREJA_INVALIDA';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  select * into v_old from public.appv3_perfis where auth_user_id = auth.uid();
  v_sis_campo := public.appv3_usuario_sistema_campo(v_email, p_campo);
  -- o campo só muda em perfil ainda sem vínculo (regra já existente abaixo)
  v_muda := v_old.id is not null and v_old.member_id is null and v_old.campo_id is distinct from p_campo;

  insert into public.appv3_perfis (auth_user_id, campo_id, regional_id, church_id, nome, celular, email, acesso, acesso_em, acesso_motivo)
  values (auth.uid(), p_campo, p_regional, p_igreja, coalesce(nullif(trim(p_nome), ''), split_part(v_email, '@', 1)),
          nullif(trim(p_celular), ''), v_email,
          case when v_sis_campo then 'APROVADO' else 'PENDENTE' end, now(),
          case when v_sis_campo then 'Usuário do sistema' else null end)
  on conflict (auth_user_id) do update
     set campo_id    = case when appv3_perfis.member_id is null then excluded.campo_id else appv3_perfis.campo_id end,
         regional_id = case when appv3_perfis.member_id is null then excluded.regional_id else appv3_perfis.regional_id end,
         church_id   = case when appv3_perfis.member_id is null then excluded.church_id else appv3_perfis.church_id end,
         nome        = case when nullif(trim(p_nome), '') is null then appv3_perfis.nome else excluded.nome end,
         celular     = coalesce(excluded.celular, appv3_perfis.celular),
         email       = excluded.email,
         acesso        = case when not v_muda then appv3_perfis.acesso when v_sis_campo then 'APROVADO' else 'PENDENTE' end,
         acesso_por    = case when v_muda then null else appv3_perfis.acesso_por end,
         acesso_em     = case when v_muda then now() else appv3_perfis.acesso_em end,
         acesso_motivo = case when not v_muda then appv3_perfis.acesso_motivo
                              when v_sis_campo then 'Usuário do sistema'
                              else 'Troca de campo' end,
         atualizado_em = now()
  returning * into p;
  return p;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Contas que já existiam: aprova as vinculadas a membro e as de usuários do
--    sistema. Só toca linhas ainda sem acesso_em, então não roda de novo sobre
--    o que já foi classificado (nem desfaz decisão da secretaria).
-- -----------------------------------------------------------------------------
update public.appv3_perfis
   set acesso = 'APROVADO', acesso_em = now(), acesso_motivo = 'Aprovado na migração'
 where acesso_em is null
   and acesso = 'PENDENTE'
   and (member_id is not null or public.appv3_usuario_sistema_campo(email, campo_id));

-- =============================================================================
-- 6. Conteúdo do campo só para conta aprovada
--    Sem login (anon): só a sede mundial (escopo MUNDIAL e tabelas appv3_mundial_*).
--    Conteúdo de campo: só authenticated aprovado, e só do próprio campo
--    (appv3_meu_campo_id() é nulo para quem não está APROVADO).
-- =============================================================================

-- Campo do ministério (direto ou pela igreja). security definer porque a
-- política roda como quem consulta, sem acesso a ministries/churches.
create or replace function public.appv3_campo_do_ministerio(p_ministry uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(mi.campo_id, r.campo_id)
    from public.ministries mi
    left join public.churches c on c.id = mi.church_id
    left join public.regionais r on r.id = c.regional_id
   where mi.id = p_ministry
$$;
revoke all on function public.appv3_campo_do_ministerio(uuid) from public, anon;
grant execute on function public.appv3_campo_do_ministerio(uuid) to authenticated;

do $$
declare t text;
begin
  -- com escopo: MUNDIAL para todos, CAMPO só para o aprovado do campo
  foreach t in array array['appv3_eventos', 'appv3_noticias'] loop
    execute format('drop policy if exists %I on public.%I', t || '_leitura', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (publicado and escopo = ''MUNDIAL'')', t || '_leitura', t);
    execute format('drop policy if exists %I on public.%I', t || '_campo', t);
    execute format('create policy %I on public.%I for select to authenticated using (publicado and escopo = ''CAMPO'' and campo_id = public.appv3_meu_campo_id())', t || '_campo', t);
  end loop;

  -- só de campo, com publicado
  foreach t in array array['appv3_midias', 'appv3_ebd_licoes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_leitura', t);
    execute format('drop policy if exists %I on public.%I', t || '_campo', t);
    execute format('create policy %I on public.%I for select to authenticated using (publicado and campo_id = public.appv3_meu_campo_id())', t || '_campo', t);
  end loop;

  -- só de campo, com ativo
  foreach t in array array['appv3_lideranca', 'appv3_convite_modelos', 'appv3_produtos', 'appv3_loja_destaques', 'appv3_ebd_turmas'] loop
    execute format('drop policy if exists %I on public.%I', t || '_leitura', t);
    execute format('drop policy if exists %I on public.%I', t || '_campo', t);
    execute format('create policy %I on public.%I for select to authenticated using (ativo and campo_id = public.appv3_meu_campo_id())', t || '_campo', t);
  end loop;
end $$;

-- Pão diário: campo_id nulo vale para todos os campos, mas ainda exige aprovado.
drop policy if exists appv3_pao_diario_leitura on public.appv3_pao_diario;
drop policy if exists appv3_pao_diario_campo on public.appv3_pao_diario;
create policy appv3_pao_diario_campo on public.appv3_pao_diario for select to authenticated
  using (publicado and public.appv3_meu_campo_id() is not null
         and (campo_id is null or campo_id = public.appv3_meu_campo_id()));

-- Jogos: mesma regra (campo_id nulo = conteúdo geral, só para aprovado).
drop policy if exists appv3_jogos_conteudo_leitura on public.appv3_jogos_conteudo;
drop policy if exists appv3_jogos_conteudo_campo on public.appv3_jogos_conteudo;
create policy appv3_jogos_conteudo_campo on public.appv3_jogos_conteudo for select to authenticated
  using (ativo and public.appv3_meu_campo_id() is not null
         and (campo_id is null or campo_id = public.appv3_meu_campo_id()));

-- Pix: MUNDIAL para todos; CAMPO só para o aprovado do campo.
drop policy if exists appv3_pix_config_leitura on public.appv3_pix_config;
create policy appv3_pix_config_leitura on public.appv3_pix_config for select to anon, authenticated
  using (ativo and escopo = 'MUNDIAL');
drop policy if exists appv3_pix_config_campo on public.appv3_pix_config;
create policy appv3_pix_config_campo on public.appv3_pix_config for select to authenticated
  using (ativo and escopo = 'CAMPO' and campo_id = public.appv3_meu_campo_id());

-- Tabelas filhas sem campo_id: seguem a visibilidade da tabela mãe (o exists
-- passa pela RLS da mãe, então valem as mesmas regras acima).
drop policy if exists appv3_evento_opcoes_leitura on public.appv3_evento_opcoes;
create policy appv3_evento_opcoes_leitura on public.appv3_evento_opcoes for select to anon, authenticated
  using (ativo and exists (select 1 from public.appv3_eventos e where e.id = evento_id));
drop policy if exists appv3_produto_cores_leitura on public.appv3_produto_cores;
create policy appv3_produto_cores_leitura on public.appv3_produto_cores for select to authenticated
  using (exists (select 1 from public.appv3_produtos p where p.id = produto_id));
drop policy if exists appv3_produto_imagens_leitura on public.appv3_produto_imagens;
create policy appv3_produto_imagens_leitura on public.appv3_produto_imagens for select to authenticated
  using (exists (select 1 from public.appv3_produtos p where p.id = produto_id));
drop policy if exists appv3_igreja_perfil_leitura on public.appv3_igreja_perfil;
create policy appv3_igreja_perfil_leitura on public.appv3_igreja_perfil for select to authenticated
  using (public.appv3_campo_da_igreja(church_id) = public.appv3_meu_campo_id());
drop policy if exists appv3_ministerio_info_leitura on public.appv3_ministerio_info;
create policy appv3_ministerio_info_leitura on public.appv3_ministerio_info for select to authenticated
  using (public.appv3_campo_do_ministerio(ministry_id) = public.appv3_meu_campo_id());

-- Perfil: a própria linha só para quem está aprovado (o pendente usa appv3_meu_acesso()).
drop policy if exists appv3_perfis_dono on public.appv3_perfis;
create policy appv3_perfis_dono on public.appv3_perfis for all to authenticated
  using (id = public.appv3_meu_perfil_id()) with check (id = public.appv3_meu_perfil_id());

-- -----------------------------------------------------------------------------
-- 7. Seletor de campo e sede mundial (públicos)
-- -----------------------------------------------------------------------------
-- Igual ao appv3_schema.sql, sem os campos de teste "[E2E] …".
create or replace function public.appv3_estrutura_publica()
returns jsonb language sql stable security definer set search_path = public as $$
  with igrejas as (
    select c.id, c.regional_id, c.address_city, c.address_state,
           case when count(*) over (partition by c.regional_id, lower(c.name)) > 1 and c.periodo in ('M','T','N')
                then c.name || ' · ' || case c.periodo when 'M' then 'Manhã' when 'T' then 'Tarde' else 'Noite' end
                else c.name end as nome
      from public.churches c
     where c.deleted_at is null and coalesce(c.status, 'active') <> 'inactive'
  )
  select coalesce(jsonb_agg(x order by x->>'nome'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', ca.id,
      'nome', ca.name,
      'codigo', ca.code,
      'cidade', coalesce(
        (select h.city || coalesce(', ' || h.state, '') from public.headquarters h where h.field_id = ca.id and h.city is not null limit 1),
        (select i.address_city || coalesce(', ' || i.address_state, '') from igrejas i join public.regionais r on r.id = i.regional_id
          where r.campo_id = ca.id and i.address_city is not null group by 1 order by count(*) desc limit 1)),
      'regionais', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', r.id, 'nome', r.name,
                 'igrejas', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'cidade', i.address_city) order by i.nome)
                                        from igrejas i where i.regional_id = r.id), '[]'::jsonb))
               order by r.name)
          from public.regionais r where r.campo_id = ca.id and r.deleted_at is null), '[]'::jsonb)
    ) x
    from public.campos ca where ca.deleted_at is null and coalesce(ca.name, '') not like '[E2E]%'
  ) s
$$;

-- Sempre a sede 'padrao'; p_campo fica só para não quebrar quem já chama com ele.
create or replace function public.appv3_mundial_publico(p_campo uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.appv3_igreja_mundial;
begin
  select * into m from public.appv3_igreja_mundial where chave = 'padrao' and ativo;
  if m.id is null then return null; end if;

  return jsonb_build_object(
    'mundial', to_jsonb(m),
    'lideres', coalesce((select jsonb_agg(to_jsonb(l) order by l.ordem) from public.appv3_mundial_lideres l
                          where l.mundial_id = m.id and l.ativo), '[]'::jsonb),
    'recursos', coalesce((select jsonb_agg(to_jsonb(r) order by r.ordem) from public.appv3_mundial_recursos r
                           where r.mundial_id = m.id and r.ativo), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(to_jsonb(e) order by e.inicio) from public.appv3_eventos e
                          where e.mundial_id = m.id and e.escopo = 'MUNDIAL' and e.publicado
                            and coalesce(e.fim, e.inicio) >= now() - interval '1 day'), '[]'::jsonb),
    'noticias', coalesce((select jsonb_agg(to_jsonb(n) order by n.publicado_em desc) from (
                            select * from public.appv3_noticias
                             where mundial_id = m.id and escopo = 'MUNDIAL' and publicado
                             order by publicado_em desc limit 10) n), '[]'::jsonb),
    'pix', coalesce((select jsonb_agg(to_jsonb(p) order by p.finalidade, p.ordem) from public.appv3_pix_config p
                      where p.mundial_id = m.id and p.escopo = 'MUNDIAL' and p.ativo), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- 8. Vínculo por ROL/CPF/telefone: fechado para o app. Deixava trocar de campo
--    sem voltar para PENDENTE e mostrava dados do membro. Vai ser substituído
--    pelo código no WhatsApp, gravado pelo servidor.
-- -----------------------------------------------------------------------------
revoke all on function public.appv3_buscar_membro(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.appv3_vincular_membro(uuid, text, text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. Funções autenticadas: o perfil vem de appv3_meu_perfil_id() (só aprovado).
--    Corpo igual ao do appv3_schema.sql; muda só a linha que acha o perfil.
--    Ficam de fora, de propósito: appv3_criar_perfil, appv3_meu_acesso e
--    appv3_excluir_conta (o pendente precisa delas).
-- -----------------------------------------------------------------------------
-- Perfil aprovado de quem chama; nulo sem perfil; NAO_APROVADO se há perfil
-- PENDENTE/RECUSADO.
create or replace function public.appv3_exigir_aprovado()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.appv3_meu_perfil_id();
begin
  if v is null and exists (select 1 from public.appv3_perfis where auth_user_id = auth.uid()) then
    raise exception 'NAO_APROVADO';
  end if;
  return v;
end $$;
revoke all on function public.appv3_exigir_aprovado() from public, anon, authenticated;

create or replace function public.appv3_meu_cartao()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis; v jsonb;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return null; end if;

  select jsonb_build_object(
    'perfil_id', p.id,
    'nome', coalesce(m.full_name, p.nome),
    'email', coalesce(p.email, m.email),
    'celular', coalesce(p.celular, m.mobile, m.phone),
    'avatar_url', coalesce(p.avatar_url, m.photo_url),
    'capa_url', coalesce(p.capa_url, m.cover_photo_url),
    'notificacoes', p.notificacoes,
    'publico', p.publico,
    'vinculado', p.member_id is not null,
    'member_id', p.member_id,
    'campo_id', p.campo_id, 'campo', ca.name,
    'regional_id', p.regional_id, 'regional', r.name,
    'church_id', p.church_id, 'igreja', c.name,
    'cidade', nullif(concat_ws(', ', c.address_city, c.address_state), ''),
    'cargo', coalesce(et.name, m.ecclesiastical_title),
    'status', public.appv3_status_membro(m.membership_status),
    'rol', m.rol,
    'membro_desde', extract(year from m.membership_date)::int,
    'nascimento', m.birth_date,
    'estado_civil', m.marital_status,
    'endereco', nullif(concat_ws(', ', nullif(concat_ws(', ', m.address_street, m.address_number), ''), m.address_neighborhood), ''),
    'batismo_data', coalesce(m.baptism_date, (select b.baptism_date from public.baptisms b where b.member_id = m.id and b.deleted_at is null order by b.baptism_date desc limit 1)),
    'batismo_local', (select b.location from public.baptisms b where b.member_id = m.id and b.deleted_at is null order by b.baptism_date desc limit 1),
    'seguidores', (select count(*) from public.appv3_seguidores s where s.seguido_id = p.id),
    'seguindo', (select count(*) from public.appv3_seguidores s where s.seguidor_id = p.id),
    'pedidos', (select count(*) from public.appv3_pedidos x where x.perfil_id = p.id),
    'ingressos_ativos', (select count(*) from public.appv3_ingressos x where x.perfil_id = p.id and x.status in ('ATIVO','AGUARDANDO_PAGAMENTO')),
    'solicitacoes_abertas', (select count(*) from public.appv3_solicitacoes x where x.perfil_id = p.id and x.status in ('EM_ANALISE','AGUARDANDO_LINK')),
    'contribuicoes', (select count(*) from public.appv3_contribuicoes x where x.perfil_id = p.id),
    'pontos', (select coalesce(sum(pontos), 0) from public.appv3_jogos_pontos x where x.perfil_id = p.id),
    'status_24h', (select to_jsonb(s) from public.appv3_status s where s.perfil_id = p.id and s.expira_em > now()))
  into v
  from public.campos ca
  left join public.regionais r on r.id = p.regional_id
  left join public.churches c on c.id = p.church_id
  left join public.members m on m.id = p.member_id
  left join public.ecclesiastical_titles et on et.id = m.ecclesiastical_title_id
  where ca.id = p.campo_id;
  return v;
end $$;

create or replace function public.appv3_minha_igreja()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis; c public.churches; h public.headquarters;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return null; end if;
  select * into c from public.churches where id = p.church_id;
  -- Sede do campo definida no painel (Mobile › Configurações); sem ela, a
  -- sede da igreja da pessoa e, por último, a primeira do campo.
  select hq.* into h from public.appv3_campo_config cc join public.headquarters hq on hq.id = cc.headquarters_id
   where cc.campo_id = p.campo_id;
  if h.id is null then
    select * into h from public.headquarters where id = c.headquarters_id;
  end if;
  if h.id is null then
    select * into h from public.headquarters where field_id = p.campo_id order by created_at limit 1;
  end if;

  return jsonb_build_object(
    'igreja', jsonb_build_object(
      'id', c.id, 'nome', c.name,
      'rua', nullif(concat_ws(', ', c.address_street, c.address_number), ''),
      'bairro', c.address_neighborhood, 'cidade', c.address_city, 'uf', c.address_state,
      'latitude', c.latitude, 'longitude', c.longitude,
      'telefone', coalesce(c.phone, h.contact), 'whatsapp', coalesce(c.whatsapp, h.whatsapp),
      'email', coalesce(c.email, h.email), 'site', coalesce(c.website, h.site),
      'logo_url', c.logo_url),
    'sede', case when h.id is null then null else jsonb_build_object(
      'id', h.id, 'nome', h.name, 'instagram', h.instagram, 'youtube', h.youtube, 'facebook', h.facebook,
      'rua', nullif(concat_ws(', ', h.street, h.number), ''), 'bairro', h.neighborhood, 'cidade', h.city, 'uf', h.state,
      'cnpj', h.cnpj) end,
    'campo', (select jsonb_build_object('id', ca.id, 'nome', ca.name) from public.campos ca where ca.id = p.campo_id),
    'cultos', coalesce((select jsonb_agg(jsonb_build_object('dia', s.day_of_week, 'nome', s.name, 'hora', s.time) order by s."order")
                          from public.church_schedule s where s.headquarters_id = h.id), '[]'::jsonb),
    'perfil', (select to_jsonb(ip) from public.appv3_igreja_perfil ip where ip.church_id = c.id)
  );
end $$;

create or replace function public.appv3_diretorio(p_q text default null, p_regional uuid default null, p_filtro text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare eu public.appv3_perfis;
begin
  select * into eu from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if eu.id is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public.appv3_linha_diretorio(pp.id, eu.id) order by pp.nome)
      from (select pp.* from public.appv3_perfis pp
             where pp.campo_id = eu.campo_id and pp.id <> eu.id and pp.publico
               and (p_regional is null or pp.regional_id = p_regional)
               and (coalesce(trim(p_q), '') = '' or pp.nome ilike '%' || trim(p_q) || '%')
               and (p_filtro is null
                    or (p_filtro = 'SEGUIDORES' and exists (select 1 from public.appv3_seguidores s where s.seguidor_id = pp.id and s.seguido_id = eu.id))
                    or (p_filtro = 'SEGUINDO' and exists (select 1 from public.appv3_seguidores s where s.seguidor_id = eu.id and s.seguido_id = pp.id)))
             order by pp.nome limit 200) pp), '[]'::jsonb);
end $$;

create or replace function public.appv3_perfil_publico(p_perfil uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare eu public.appv3_perfis;
begin
  select * into eu from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if eu.id is null or not exists (select 1 from public.appv3_perfis
                                   where id = p_perfil and campo_id = eu.campo_id and (publico or id = eu.id)) then
    return null;
  end if;
  return public.appv3_linha_diretorio(p_perfil, eu.id);
end $$;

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
        'lider', lm.full_name, 'publico', inf.publico, 'agenda', inf.agenda, 'imagem_url', inf.imagem_url) x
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

create or replace function public.appv3_ebd_turmas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.appv3_perfis;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'nome', t.nome, 'professor', t.professor, 'sala', t.sala,
      'alunos', (select count(*) from public.appv3_ebd_matriculas m where m.turma_id = t.id and m.status <> 'CANCELADA'),
      'minha', exists (select 1 from public.appv3_ebd_matriculas m where m.turma_id = t.id and m.perfil_id = p.id and m.status <> 'CANCELADA'),
      'nomes', coalesce((select jsonb_agg(x.nome) from (
                  select pp.nome from public.appv3_ebd_matriculas m join public.appv3_perfis pp on pp.id = m.perfil_id
                   where m.turma_id = t.id and m.status <> 'CANCELADA' and pp.id <> p.id order by m.criado_em limit 7) x), '[]'::jsonb))
      order by t.ordem, t.nome)
    from public.appv3_ebd_turmas t
    where t.ativo and t.campo_id = p.campo_id and (t.church_id is null or t.church_id = p.church_id)), '[]'::jsonb);
end $$;

create or replace function public.appv3_criar_pedido(p_itens jsonb, p_metodo text, p_parcelas int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p public.appv3_perfis; it jsonb; ped public.appv3_pedidos; v_item uuid;
  prod public.appv3_produtos; op public.appv3_evento_opcoes; ev public.appv3_eventos;
  v_qtd int; v_total numeric(12,2) := 0; v_cor text; v_tam text; v_status text; v_metodo text;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then raise exception 'SEM_PERFIL'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then raise exception 'CARRINHO_VAZIO'; end if;
  v_metodo := upper(coalesce(p_metodo, 'PIX'));
  if v_metodo not in ('PIX','CARTAO') then raise exception 'METODO_INVALIDO'; end if;
  if v_metodo = 'PIX' then p_parcelas := 1; end if;

  insert into public.appv3_pedidos (perfil_id, campo_id, church_id, metodo, parcelas, status)
  values (p.id, p.campo_id, p.church_id, v_metodo, greatest(1, least(coalesce(p_parcelas, 1), 3)), 'AGUARDANDO_PAGAMENTO')
  returning * into ped;

  for it in select * from jsonb_array_elements(p_itens) loop
    v_qtd := greatest(1, coalesce((it->>'quantidade')::int, 1));
    if it->>'tipo' = 'PRODUTO' then
      select * into prod from public.appv3_produtos where id = (it->>'produto_id')::uuid and ativo and campo_id = p.campo_id;
      if prod.id is null then raise exception 'PRODUTO_INDISPONIVEL'; end if;
      v_tam := nullif(it->>'tamanho', '');
      if v_tam is not null and not (v_tam = any(prod.tamanhos)) then raise exception 'TAMANHO_INVALIDO'; end if;
      select nome into v_cor from public.appv3_produto_cores where id = nullif(it->>'cor_id', '')::uuid and produto_id = prod.id;
      insert into public.appv3_pedido_itens (pedido_id, tipo, produto_id, nome, variante, tamanho, cor, quantidade, preco_unit, total)
      values (ped.id, 'PRODUTO', prod.id, prod.nome,
              nullif(concat_ws(' · ', 'Tamanho ' || v_tam, v_cor), ''), v_tam, v_cor, v_qtd, prod.preco, prod.preco * v_qtd);
      v_total := v_total + prod.preco * v_qtd;
    elsif it->>'tipo' = 'INGRESSO' then
      select * into op from public.appv3_evento_opcoes where id = (it->>'opcao_id')::uuid and ativo;
      select * into ev from public.appv3_eventos where id = op.evento_id and publicado and escopo = 'CAMPO' and campo_id = p.campo_id
        for update;
      if op.id is null or ev.id is null then raise exception 'EVENTO_INDISPONIVEL'; end if;
      if ev.capacidade is not null and ev.vendidos + v_qtd > ev.capacidade then raise exception 'EVENTO_ESGOTADO'; end if;
      update public.appv3_eventos set vendidos = vendidos + v_qtd where id = ev.id;
      insert into public.appv3_pedido_itens (pedido_id, tipo, evento_id, opcao_id, nome, variante, quantidade, preco_unit, total)
      values (ped.id, 'INGRESSO', ev.id, op.id, coalesce(ev.titulo_curto, ev.titulo), op.rotulo, v_qtd, op.preco, op.preco * v_qtd)
      returning id into v_item;
      insert into public.appv3_ingressos (pedido_id, item_id, perfil_id, evento_id, opcao_id, codigo, rotulo, quantidade, valor_pago, status, reembolso_ate)
      values (ped.id, v_item, p.id, ev.id, op.id, public.appv3_codigo('ING'),
              op.rotulo || ' · ' || v_qtd || case when v_qtd > 1 then ' ingressos' else ' ingresso' end,
              v_qtd, op.preco * v_qtd,
              case when op.preco = 0 then 'ATIVO' else 'AGUARDANDO_PAGAMENTO' end,
              case when op.preco > 0 then ev.inicio - make_interval(hours => ev.reembolso_ate_horas) end);
      v_total := v_total + op.preco * v_qtd;
    else
      raise exception 'ITEM_INVALIDO';
    end if;
  end loop;

  v_status := case when v_total = 0 then 'PAGO' else 'AGUARDANDO_PAGAMENTO' end;
  update public.appv3_pedidos
     set subtotal = v_total, total = v_total, status = v_status,
         metodo = case when v_total = 0 then 'GRATUITO' else metodo end,
         pix_txid = 'PED' || numero, pago_em = case when v_total = 0 then now() end
   where id = ped.id returning * into ped;
  return to_jsonb(ped);
end $$;

create or replace function public.appv3_registrar_contribuicao(p_tipo text, p_valor numeric, p_descricao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.appv3_perfis; c public.appv3_contribuicoes; v_tipo text := upper(p_tipo);
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then raise exception 'SEM_PERFIL'; end if;
  if v_tipo not in ('DIZIMO','OFERTA') then raise exception 'TIPO_INVALIDO'; end if;
  if p_valor is null or p_valor <= 0 or p_valor > 100000 then raise exception 'VALOR_INVALIDO'; end if;
  insert into public.appv3_contribuicoes (perfil_id, campo_id, church_id, member_id, tipo, valor, descricao, metodo, autenticacao)
  values (p.id, p.campo_id, p.church_id, p.member_id, v_tipo, round(p_valor, 2),
          coalesce(left(nullif(trim(p_descricao), ''), 120),
                   case when v_tipo = 'DIZIMO'
                        then 'Dízimo de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                                                    'setembro','outubro','novembro','dezembro'])[extract(month from now())::int]
                        else 'Oferta voluntária' end),
          'PIX',
          public.appv3_codigo(case when v_tipo = 'DIZIMO' then 'DZ' else 'OF' end))
  returning * into c;
  update public.appv3_contribuicoes set pix_txid = replace(autenticacao, '-', '') where id = c.id returning * into c;
  return to_jsonb(c);
end $$;

create or replace function public.appv3_faceid_cadastrar(p_foto text, p_atualizar boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p public.appv3_perfis;
  m public.members;
  v_batch uuid;
  v_prefixo text;
  v_n int;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if p.id is null then raise exception 'SEM_PERFIL'; end if;
  if p.member_id is null then raise exception 'FACEID_SEM_VINCULO'; end if;
  select * into m from public.members where id = p.member_id;
  if m.rol is null then raise exception 'FACEID_SEM_ROL'; end if;
  if m.church_id is null then raise exception 'FACEID_SEM_IGREJA'; end if;

  -- A foto precisa estar na pasta do próprio membro e já ter sido enviada.
  v_prefixo := 'faceid/enroll/' || m.id::text || '/';
  if p_foto is null or left(p_foto, length(v_prefixo)) <> v_prefixo
     or p_foto !~ '^faceid/enroll/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png)$' then
    raise exception 'FACEID_FOTO_INVALIDA';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'dados' and o.name = p_foto) then
    raise exception 'FACEID_FOTO_INVALIDA';
  end if;
  v_batch := substring(p_foto from '([0-9a-f-]{36})\.(?:jpg|png)$')::uuid;

  -- Leitores: os da Sede + os da igreja do membro (primária ou secundária),
  -- ativos e com host local, sem repetir.
  insert into public.face_enrollment_jobs (id, batch_id, church_id, device_id, member_id, rol, nome, cpf, photo_url, status, allow_update, updated_at)
  select gen_random_uuid(), v_batch, coalesce(d.church_id, m.church_id), d.id, m.id, m.rol, m.full_name, m.cpf, p_foto, 'pending', coalesce(p_atualizar, false), now()
    from public.faceid_devices d
   where d.is_active and nullif(d.local_host, '') is not null
     and (d.is_sede or d.church_id = m.church_id or d.secondary_church_id = m.church_id);
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'FACEID_SEM_LEITOR'; end if;

  return jsonb_build_object('batch_id', v_batch, 'status', 'pending', 'devices', v_n);
end $$;

create or replace function public.appv3_faceid_status(p_batch uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_member uuid; v_batch uuid;
begin
  select member_id into v_member from public.appv3_perfis where id = public.appv3_exigir_aprovado();
  if v_member is null then return jsonb_build_object('batch_id', null, 'jobs', '[]'::jsonb); end if;
  v_batch := coalesce(p_batch, (select j.batch_id from public.face_enrollment_jobs j where j.member_id = v_member order by j.created_at desc limit 1));
  return jsonb_build_object(
    'batch_id', v_batch,
    'foto_perfil', (select photo_url from public.members where id = v_member),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'status', j.status, 'rol', j.rol, 'error_code', j.error_code, 'error_message', j.error_message,
        'match_user_id', j.match_user_id, 'leitor', coalesce(d.name, 'Leitor')) order by j.created_at)
        from public.face_enrollment_jobs j
        left join public.faceid_devices d on d.id = j.device_id
       where j.member_id = v_member and j.batch_id = v_batch), '[]'::jsonb));
end $$;

create or replace function public.appv3_atualizar_contato(p_nome text, p_celular text, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.appv3_perfis;
begin
  select * into p from public.appv3_perfis where id = public.appv3_exigir_aprovado() for update;
  if p.id is null then raise exception 'SEM_PERFIL'; end if;
  update public.appv3_perfis
     set celular = coalesce(nullif(regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'), ''), celular),
         email   = coalesce(nullif(trim(p_email), ''), email),
         nome    = case when member_id is null then coalesce(nullif(trim(p_nome), ''), nome) else nome end,
         atualizado_em = now()
   where id = p.id
  returning * into p;
  return jsonb_build_object('nome', p.nome, 'celular', p.celular, 'email', p.email, 'vinculado', p.member_id is not null);
end $$;

create or replace function public.appv3_familia_cadastro()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.members;
begin
  select mm.* into m from public.members mm
    join public.appv3_perfis p on p.member_id = mm.id
   where p.id = public.appv3_exigir_aprovado();
  if m.id is null then return jsonb_build_object('vinculado', false, 'pessoas', '[]'::jsonb); end if;
  return jsonb_build_object(
    'vinculado', true,
    'pai', nullif(trim(m.father_name), ''),
    'mae', nullif(trim(m.mother_name), ''),
    'conjuge', coalesce((select s.full_name from public.members s where s.id = m.spouse_id), nullif(trim(m.spouse_name), '')),
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'nome', coalesce(o.full_name, r.related_name),
               'tipo', r.relationship_type,
               'nascimento', coalesce(o.birth_date, r.related_birth_date),
               'membro', r.related_member_id is not null,
               'sentido', case when r.member_id = m.id then 'dele' else 'inverso' end)
             order by r.created_at)
        from public.member_family_relationships r
        left join public.members o on o.id = case when r.member_id = m.id then r.related_member_id else r.member_id end
       where (r.member_id = m.id or r.related_member_id = m.id) and r.deleted_at is null), '[]'::jsonb));
end $$;
