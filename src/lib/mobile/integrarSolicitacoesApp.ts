/**
 * Ponte App → sistema: o que o membro pede no app entra nas telas de aprovação.
 *
 * O app grava em `appv3_solicitacoes` (Mobile › Secretaria). Isso sozinho não
 * chegava a quem precisa agir, então a cada minuto (cron pastoral-cronograma):
 *
 *   Atendimento pastoral → card "POR FAZER" no Pipeline de Atendimento Pastoral
 *                          da sede do campo (mesmo caminho do portal público)
 *   "Quero ser membro"   → só Secretaria › Quero ser Membro (`new_member_requests`,
 *                          sem card no pipeline, decisão do dono em 09/12/2026)
 *                          + WhatsApp para a pessoa com o link da ficha
 *   Grupo familiar       → WhatsApp para cada líder do GF (a aprovação continua
 *                          em Mobile › Secretaria, que já grava o membro no GF)
 *   Ministério           → WhatsApp para o líder do ministério (idem)
 *
 * Na volta: card concluído/cancelado/excluído, ou pedido de membresia
 * aprovado/reprovado, fecha a solicitação, e o gatilho `appv3_alerta_status`
 * avisa a pessoa no app.
 *
 * O andamento fica em `dados.integracao` da própria solicitação (sem coluna
 * nova). Cada passo é gravado assim que acontece, para uma nova tentativa
 * continuar de onde parou sem repetir card nem mensagem.
 */
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { findLiveAttendance } from '@/lib/pastoralDuplicateCheck';
import { resolveSedeChurchOfCampo } from '@/lib/sedeResolver';
import { publicBaseUrl } from '@/lib/publicUrl';
import { normalizarNumeroBrasil } from '@/lib/numeroBrasil';
import { ensureConversation, persistOutboundMessage, sendTextViaZApi } from '@/lib/whatsappSendService';

/** Rótulo do app → `attendance_type` do pipeline (os mesmos do portal público). */
export const TIPO_ATENDIMENTO: Record<string, string> = {
  'Visita pastoral': 'visita_pastoral',
  'Aconselhamento': 'aconselhamento',
  'Pedido de oração': 'pedido_oracao',
  'Atendimento emergencial': 'emergencial',
  'Reconciliação': 'reconciliacao',
  'Atendimento familiar': 'familiar',
  'Atendimento jovem': 'jovem',
  'Atendimento infantil': 'infantil',
  'Atendimento financeiro': 'financeiro',
  'Atendimento ministerial': 'ministerial',
  'Atendimento online': 'online',
  'Atendimento presencial': 'presencial',
  'Casamento': 'casamento',
  'Apresentação de crianças': 'apresentacao_criancas',
};
const QUERO_SER_MEMBRO = 'Quero ser membro';

const TIPOS_INTEGRADOS = ['Atendimento pastoral', 'Grupo familiar', 'Ministério'];
/** Pedidos mais velhos que isso não são integrados (evita disparar testes antigos). */
const JANELA_DIAS = 7;
const MAX_TENTATIVAS = 3;
/** Teto de avisos a líderes disparados pelo mesmo perfil em 24 h (protege o número da igreja). */
const MAX_AVISOS_DIA = 5;

interface Solicitacao {
  id: string;
  protocolo: number | null;
  tipo: string;
  descricao: string | null;
  dados: Record<string, unknown> | null;
  perfil_id: string;
  campo_id: string | null;
  church_id: string | null;
  member_id: string | null;
  nome: string;
  celular: string | null;
}

type Integracao = Record<string, unknown> & { estado?: 'ok' | 'erro' | 'processando'; tentativas?: number };

const digitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');
const protocoloDe = (s: Solicitacao) => (s.protocolo ? `#SEC-${s.protocolo}` : '');

/**
 * Reserva UMA solicitação. Linha presa em "processando" (execução cortada)
 * volta depois de 10 min contando como tentativa, então não repete para sempre.
 */
async function reservarUma(): Promise<(Solicitacao & { integ: Integracao }) | null> {
  const rows = await prisma.$queryRawUnsafe<Array<Solicitacao & { integ: Integracao | null }>>(
    `
    with alvo as (
      select s.id from public.appv3_solicitacoes s
       where s.status = 'EM_ANALISE'
         and s.tipo = any($1::text[])
         and s.criado_em > now() - ($2 || ' days')::interval
         and coalesce((s.dados->'integracao'->>'tentativas')::int, 0) < $3
         and (
           s.dados->'integracao' is null
           or (s.dados->'integracao'->>'estado' = 'erro' and (s.dados->'integracao'->>'em')::timestamptz < now() - interval '1 minute')
           or (s.dados->'integracao'->>'estado' = 'processando' and (s.dados->'integracao'->>'em')::timestamptz < now() - interval '10 minutes')
         )
       order by s.criado_em
       limit 1
       for update skip locked
    )
    update public.appv3_solicitacoes s
       set dados = coalesce(s.dados, '{}'::jsonb) || jsonb_build_object('integracao',
             coalesce(s.dados->'integracao', '{}'::jsonb) || jsonb_build_object(
               'estado', 'processando', 'em', now(),
               'tentativas', coalesce((s.dados->'integracao'->>'tentativas')::int, 0) + 1))
      from alvo, public.appv3_perfis p
     where s.id = alvo.id and p.id = s.perfil_id
    returning s.id, s.protocolo, s.tipo, s.descricao, s.dados, s.perfil_id, s.campo_id, s.church_id, s.member_id,
              p.nome, p.celular, s.dados->'integracao' as integ
    `,
    TIPOS_INTEGRADOS,
    String(JANELA_DIAS),
    MAX_TENTATIVAS,
  );
  const r = rows[0];
  return r ? { ...r, integ: r.integ ?? {} } : null;
}

/** Junta `parcial` ao andamento gravado (cada passo é salvo na hora). */
async function anotar(id: string, parcial: Integracao) {
  await prisma.$executeRawUnsafe(
    `update public.appv3_solicitacoes
        set dados = coalesce(dados, '{}'::jsonb) || jsonb_build_object('integracao',
              coalesce(dados->'integracao', '{}'::jsonb) || $2::jsonb)
      where id = $1::uuid`,
    id,
    JSON.stringify({ ...parcial, em: new Date().toISOString() }),
  );
}

async function inserir(tabela: string, linhas: Record<string, unknown> | Array<Record<string, unknown>>) {
  const { error } = await supabaseAdmin.from(tabela).insert(linhas);
  if (error) throw error;
}

// ── Pipeline ───────────────────────────────────────────────────────────────
async function colunaPorFazer(churchId: string): Promise<{ pipelineId: string; colunaId: string }> {
  let { data: pipeline } = await supabaseAdmin
    .from('pastoral_pipelines').select('id').eq('church_id', churchId).eq('active', true).limit(1).maybeSingle();
  if (!pipeline) {
    const { data, error } = await supabaseAdmin
      .from('pastoral_pipelines').insert({ church_id: churchId, name: 'Atendimento Pastoral', active: true }).select('id').single();
    if (error) throw error;
    pipeline = data;
  }
  let { data: col } = await supabaseAdmin
    .from('pastoral_pipeline_columns').select('id').eq('pipeline_id', pipeline!.id).eq('column_key', 'todo').limit(1).maybeSingle();
  if (!col) {
    const COLUNAS = [
      { name: 'POR FAZER', position: 0, color: '#94a3b8', column_key: 'todo', icon: 'circle' },
      { name: 'FAZENDO', position: 1, color: '#3b82f6', column_key: 'doing', icon: 'loader' },
      { name: 'CONCLUÍDO', position: 2, color: '#22c55e', column_key: 'done', icon: 'check-circle' },
      { name: 'CANCELADO', position: 3, color: '#ef4444', column_key: 'cancelled', icon: 'x-circle' },
    ];
    const { data, error } = await supabaseAdmin
      .from('pastoral_pipeline_columns')
      .insert(COLUNAS.map((c) => ({ ...c, pipeline_id: pipeline!.id, church_id: churchId, fixed_column: true })))
      .select('id, column_key');
    if (error) throw error;
    col = data?.find((c) => c.column_key === 'todo') ?? data?.[0] ?? null;
  }
  if (!col) throw new Error('Pipeline sem coluna POR FAZER');
  return { pipelineId: pipeline!.id, colunaId: col.id };
}

/** Sede do campo (onde o portal público também cai); sem sede, a igreja da pessoa. */
async function igrejaDaSede(s: Solicitacao): Promise<string> {
  if (s.campo_id) {
    const sede = await resolveSedeChurchOfCampo(s.campo_id);
    if (sede.churchId) return sede.churchId;
  }
  if (s.church_id) return s.church_id;
  throw new Error('Campo sem igreja sede e perfil sem igreja.');
}

/** Primeira instância Z-API conectada (a mesma "instância zero" do portal público). */
async function instanciaZapi() {
  const { data } = await supabaseAdmin
    .from('whatsapp_instances')
    .select('id, provider, instance_id, token, client_token, owner_user_id')
    .eq('is_active', true).eq('status', 'connected').neq('provider', 'meta')
    .order('created_at', { ascending: true }).limit(1).maybeSingle();
  return data;
}

type Instancia = NonNullable<Awaited<ReturnType<typeof instanciaZapi>>>;

/** Envia e registra na Caixa de Entrada. Devolve true se a Z-API aceitou. */
async function enviarWhatsapp(inst: Instancia | null, telefone: string, nome: string, texto: string): Promise<boolean> {
  const numero = normalizarNumeroBrasil(telefone);
  if (!inst || !numero) return false;
  const r = await sendTextViaZApi(inst, numero, texto);
  if (r.status !== 'sent') return false;
  try {
    const conversa = await ensureConversation(inst.id, inst.owner_user_id, numero, nome);
    await persistOutboundMessage(conversa, texto, r.messageId || undefined);
  } catch (e) {
    console.error('[integrarSolicitacoesApp] mensagem enviada mas não registrada na conversa', e);
  }
  return true;
}

// ── Atendimento pastoral → Pipeline ────────────────────────────────────────
async function integrarAtendimento(s: Solicitacao, integ: Integracao): Promise<void> {
  const rotulo = String(s.dados?.atendimento ?? '').trim();
  if (rotulo === QUERO_SER_MEMBRO) return integrarQueroSerMembro(s, integ);
  if (integ.cardId) return anotar(s.id, { estado: 'ok' });

  const tipo = TIPO_ATENDIMENTO[rotulo] ?? null;
  const mensagem = String(s.dados?.mensagem ?? '').trim();
  const telefone = digitos(s.celular);
  const churchId = await igrejaDaSede(s);

  // Mesmo assunto ainda vivo no pipeline para este telefone: liga a solicitação a ele.
  if (telefone) {
    const vivo = await findLiveAttendance({ churchId, phone: telefone, attendanceType: tipo });
    if (vivo) {
      await inserir('pastoral_attendance_timeline', {
        attendance_id: vivo.attendanceId, church_id: churchId, event_type: 'note',
        description: `Pediu de novo pelo app${protocoloDe(s) ? ` (${protocoloDe(s)})` : ''}${mensagem ? `: ${mensagem}` : ''}`,
      });
      return anotar(s.id, { estado: 'ok', cardId: vivo.attendanceId, churchId, reaproveitado: true });
    }
  }

  const { pipelineId, colunaId } = await colunaPorFazer(churchId);
  const notas = [
    `Pedido feito pelo app${protocoloDe(s) ? ` (${protocoloDe(s)})` : ''}: ${rotulo || 'Atendimento pastoral'}.`,
    mensagem ? `Mensagem: ${mensagem}` : null,
    s.member_id ? null : 'Conta do app ainda não vinculada ao rol.',
  ].filter(Boolean).join(' ');

  const { data: card, error } = await supabaseAdmin
    .from('pastoral_attendances')
    .insert({
      church_id: churchId, pipeline_id: pipelineId, column_id: colunaId, member_id: s.member_id,
      visitor_name: s.nome, phone: telefone || null, attendance_type: tipo, notes: notas,
      status: 'open', priority: 'normal', started_at: new Date().toISOString(), tags: [],
    })
    .select('id')
    .single();
  if (error) throw error;
  // Gravado antes de qualquer outro passo: nova tentativa não cria outro card.
  await anotar(s.id, { cardId: card.id, churchId });
  await inserir('pastoral_attendance_timeline', {
    attendance_id: card.id, church_id: churchId, event_type: 'created',
    description: `Atendimento criado pelo app${protocoloDe(s) ? ` · ${protocoloDe(s)}` : ''}`,
  });
  await anotar(s.id, { estado: 'ok' });
}

// ── Quero ser membro → Secretaria › Quero ser Membro ───────────────────────
async function integrarQueroSerMembro(s: Solicitacao, integ: Integracao): Promise<void> {
  const telefone = digitos(s.celular);
  let pedidoId = integ.pedidoMembroId as string | undefined;
  let formToken = integ.formToken as string | undefined;

  if (!pedidoId && telefone.length >= 8) {
    // Pedido pendente do mesmo número: liga a ele (o portal também não duplica).
    const { data: pendente } = await supabaseAdmin
      .from('new_member_requests').select('id, form_token, form_submitted_at')
      .eq('status', 'pending').like('whatsapp', `%${telefone.slice(-8)}`)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (pendente) return anotar(s.id, { estado: 'ok', pedidoMembroId: pendente.id, reaproveitado: true });
  }

  if (!pedidoId) {
    const churchId = await igrejaDaSede(s);
    formToken = randomUUID().replace(/-/g, '');
    const { data: pedido, error } = await supabaseAdmin
      .from('new_member_requests')
      .insert({
        form_token: formToken, form_sent_at: null,
        target_church_id: churchId, church_id: churchId, desired_church_id: s.church_id ?? churchId,
        name: s.nome, whatsapp: telefone, is_married: false, past_churches: '', afro_background: false,
        status: 'pending',
      })
      .select('id')
      .single();
    if (error) throw error;
    pedidoId = pedido.id as string;
    await anotar(s.id, { pedidoMembroId: pedidoId, formToken });
  }

  if (!integ.fichaEnviada && telefone && formToken) {
    const formUrl = `${publicBaseUrl().replace(/\/$/, '')}/membro/formulario/${formToken}`;
    const texto =
      `Olá, *${s.nome}*! 🎉\n\n` +
      `Recebemos pelo app o seu pedido para se tornar membro.\n\n` +
      `Antes da entrevista, preencha sua ficha de cadastro e tire uma foto do seu rosto pelo próprio formulário.\n\n` +
      `📝 É rapidinho, por aqui:\n${formUrl}\n\n` +
      `Em breve a secretaria entra em contato. Deus te abençoe!`;
    let enviada = false;
    try {
      enviada = await enviarWhatsapp(await instanciaZapi(), telefone, s.nome, texto);
    } catch (e) {
      console.error('[integrarSolicitacoesApp] ficha de adesão não enviada', e);
    }
    if (enviada) {
      await supabaseAdmin.from('new_member_requests').update({ form_sent_at: new Date().toISOString() }).eq('id', pedidoId);
      await anotar(s.id, { fichaEnviada: true });
    }
    // Sem envio, a secretaria reenvia o link pela própria tela (Enviar ficha).
  }
  await anotar(s.id, { estado: 'ok' });
}

// ── Grupo familiar / Ministério: avisa o líder ─────────────────────────────
interface Lider { nome: string; telefone: string | null }

/** Líderes do GF, só se o GF for do mesmo campo do perfil. */
async function lideresDoGf(id: string, campoId: string | null): Promise<{ nome: string; lideres: Lider[] } | null> {
  const grupo = await prisma.$queryRawUnsafe<Array<{ nome: string; lider: string | null; tel: string | null }>>(
    `select g.name as nome, m.full_name as lider, coalesce(nullif(m.mobile, ''), m.phone) as tel
       from public.cell_groups g
       join public.churches c on c.id = g.church_id
       join public.regionais r on r.id = c.regional_id
       left join public.members m on m.id = g.leader_id and m.deleted_at is null
      where g.id = $1::uuid and g.deleted_at is null and r.campo_id = $2::uuid`,
    id, campoId,
  );
  if (!grupo.length) return null;
  const lista = await prisma.$queryRawUnsafe<Array<{ nome: string; telefone: string | null }>>(
    `select m.full_name as nome, coalesce(nullif(m.mobile, ''), m.phone) as telefone
       from public.cell_group_leaders gl join public.members m on m.id = gl.member_id and m.deleted_at is null
      where gl.cell_group_id = $1::uuid order by gl.position`,
    id,
  );
  const lideres = lista.length ? lista : grupo[0].lider ? [{ nome: grupo[0].lider, telefone: grupo[0].tel }] : [];
  return { nome: grupo[0].nome, lideres };
}

/** Líder do ministério (ou o telefone do ministério), só se for do mesmo campo. */
async function liderDoMinisterio(id: string, campoId: string | null): Promise<{ nome: string; lideres: Lider[] } | null> {
  const rows = await prisma.$queryRawUnsafe<Array<{ ministerio: string; nome: string | null; telefone: string | null; fone_min: string | null }>>(
    // Telefone vazio ('') conta como ausente: cai para o do ministério. Mesma
    // regra do 'lider_contato' de appv3_ministerios() (o app promete o WhatsApp).
    `select mi.name as ministerio, m.full_name as nome, coalesce(nullif(m.mobile, ''), nullif(m.phone, '')) as telefone, nullif(mi.phone, '') as fone_min
       from public.ministries mi
       left join public.churches c on c.id = mi.church_id
       left join public.regionais r on r.id = c.regional_id
       left join public.members m on m.id = mi.leader_id and m.deleted_at is null
      where mi.id = $1::uuid and mi.deleted_at is null and coalesce(mi.campo_id, r.campo_id) = $2::uuid`,
    id, campoId,
  );
  const r = rows[0];
  if (!r) return null;
  if (r.nome) return { nome: r.ministerio, lideres: [{ nome: r.nome, telefone: r.telefone ?? r.fone_min }] };
  return { nome: r.ministerio, lideres: r.fone_min ? [{ nome: `Liderança do ${r.ministerio}`, telefone: r.fone_min }] : [] };
}

async function avisosDoPerfilHoje(perfilId: string, menosId: string): Promise<number> {
  const r = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
    `select count(*)::int as n from public.appv3_solicitacoes
      where perfil_id = $1::uuid and id <> $2::uuid and criado_em > now() - interval '24 hours'
        and jsonb_array_length(coalesce(dados->'integracao'->'avisados', '[]'::jsonb)) > 0`,
    perfilId, menosId,
  );
  return r[0]?.n ?? 0;
}

async function avisarLider(s: Solicitacao, integ: Integracao): Promise<void> {
  const gf = s.tipo === 'Grupo familiar';
  const id = String((gf ? s.dados?.cell_group_id : s.dados?.ministry_id) ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return anotar(s.id, { estado: 'ok', avisados: [], motivo: 'pedido sem grupo/ministério' });
  const alvo = gf ? await lideresDoGf(id, s.campo_id) : await liderDoMinisterio(id, s.campo_id);
  if (!alvo) return anotar(s.id, { estado: 'ok', avisados: [], motivo: 'grupo/ministério de outro campo ou excluído' });

  const jaAvisados = new Set(Array.isArray(integ.avisados) ? (integ.avisados as string[]) : []);
  const pendentes = alvo.lideres.filter((l) => normalizarNumeroBrasil(l.telefone ?? '') && !jaAvisados.has(l.nome));
  if (!pendentes.length) {
    return anotar(s.id, { estado: 'ok', avisados: [...jaAvisados], ...(jaAvisados.size ? {} : { motivo: 'líder sem celular cadastrado' }) });
  }
  if (!jaAvisados.size && (await avisosDoPerfilHoje(s.perfil_id, s.id)) >= MAX_AVISOS_DIA) {
    return anotar(s.id, { estado: 'ok', avisados: [], motivo: `limite de ${MAX_AVISOS_DIA} avisos por dia deste perfil` });
  }

  const inst = await instanciaZapi();
  if (!inst) throw new Error('Nenhuma instância Z-API conectada para avisar o líder.');
  const contato = s.celular ? `\nContato: ${s.celular}` : '';
  for (const l of pendentes) {
    const texto =
      `Olá, *${l.nome.split(' ')[0]}*! 🙌\n\n` +
      `*${s.nome}* pediu pelo app para participar ${gf ? 'do GF' : 'do ministério'} *${alvo.nome}*.${contato}\n\n` +
      `A aprovação fica no sistema em Mobile › Secretaria${protocoloDe(s) ? ` (protocolo ${protocoloDe(s)})` : ''}. Deus abençoe!`;
    if (await enviarWhatsapp(inst, l.telefone!, l.nome, texto)) {
      jaAvisados.add(l.nome);
      // Salvo a cada envio: se a próxima falhar, a nova tentativa não repete este líder.
      await anotar(s.id, { avisados: [...jaAvisados] });
    }
  }
  if (!jaAvisados.size) throw new Error('A Z-API não aceitou o aviso ao líder.');
  await anotar(s.id, { estado: 'ok', avisados: [...jaAvisados] });
}

// ── Volta: o que a secretaria decidiu fecha a solicitação do app ───────────
async function sincronizarVolta(): Promise<number> {
  const cards = await prisma.$executeRawUnsafe(`
    update public.appv3_solicitacoes s
       set status = case when a.deleted_at is null and pc.column_key = 'done' then 'CONCLUIDA' else 'CANCELADA' end,
           resposta = coalesce(nullif(trim(s.resposta), ''),
             case when a.deleted_at is null and pc.column_key = 'done'
                  then 'Atendimento concluído pela secretaria.' else 'Atendimento cancelado pela secretaria.' end),
           atualizado_em = now()
      from public.pastoral_attendances a
      left join public.pastoral_pipeline_columns pc on pc.id = a.column_id
     where s.status = 'EM_ANALISE'
       and s.tipo = 'Atendimento pastoral'
       and s.dados->'integracao'->>'cardId' is not null
       and a.id = (s.dados->'integracao'->>'cardId')::uuid
       and (a.deleted_at is not null or pc.column_key in ('done', 'cancelled'))
  `);
  const membresia = await prisma.$executeRawUnsafe(`
    update public.appv3_solicitacoes s
       set status = case when r.status = 'approved' then 'CONCLUIDA' else 'RECUSADA' end,
           resposta = coalesce(nullif(trim(s.resposta), ''),
             case when r.status = 'approved' then 'Pedido de membresia aprovado. Seja bem-vindo(a)!'
                  else coalesce(nullif(trim(r.review_notes), ''), 'Pedido de membresia não aprovado. Procure a secretaria.') end),
           atualizado_em = now()
      from public.new_member_requests r
     where s.status = 'EM_ANALISE'
       and s.tipo = 'Atendimento pastoral'
       and s.dados->'integracao'->>'pedidoMembroId' is not null
       and r.id = (s.dados->'integracao'->>'pedidoMembroId')::uuid
       and r.status in ('approved', 'rejected')
  `);
  return cards + membresia;
}

/**
 * Uma rodada. `orcamentoMs` limita o tempo para não roubar o minuto do resto
 * do cron: o que não couber fica para a próxima execução, sem reserva presa.
 */
export async function integrarSolicitacoesApp(orcamentoMs = 15_000) {
  const fim = Date.now() + orcamentoMs;
  const resumo = { integradas: 0, erros: 0, fechadas: 0 };
  while (Date.now() < fim) {
    const s = await reservarUma();
    if (!s) break;
    try {
      if (s.tipo === 'Atendimento pastoral') await integrarAtendimento(s, s.integ);
      else await avisarLider(s, s.integ);
      resumo.integradas++;
    } catch (e) {
      resumo.erros++;
      console.error('[integrarSolicitacoesApp]', s.id, e);
      await anotar(s.id, { estado: 'erro', erro: e instanceof Error ? e.message : String(e) }).catch(() => undefined);
    }
  }
  try {
    resumo.fechadas = await sincronizarVolta();
  } catch (e) {
    console.error('[integrarSolicitacoesApp] volta', e);
  }
  return resumo;
}
