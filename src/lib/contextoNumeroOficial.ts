/**
 * Agente de IA no número oficial (Meta): ali chegam respostas a parabéns, avisos e listas
 * importadas. O agente agradece e conversa curto; qualquer pedido de atendimento vai para o
 * WhatsApp da secretaria (instância Z-API do campo com a recepção ligada). Pedido do dono, 05/12/2026.
 * O agente só responde logo depois de uma mensagem da pessoa, então fica dentro das 24 h (sem custo).
 */
import { supabaseAdmin } from '@/lib/supabase-admin'
import { lerRecepcao } from '@/lib/recepcaoWhatsapp'

export function formatarTelefoneBr(digitos: string): string {
  const d = String(digitos ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return ''
}

export function textoNumeroOficial(telefoneSecretaria: string | null): string {
  const tel = telefoneSecretaria ? formatarTelefoneBr(telefoneSecretaria) : ''
  const onde = tel ? `pelo WhatsApp da secretaria da igreja, ${tel}` : 'pelo WhatsApp da secretaria da igreja'
  return [
    'NÚMERO OFICIAL: esta conversa acontece no número oficial da igreja, usado para parabéns, avisos e convites.',
    'Responda curto e acolhedor: agradeça a mensagem e, se for resposta a um parabéns, deseje bênçãos.',
    `Se a pessoa pedir qualquer atendimento (oração, visita, cadastro, informação, falar com alguém), diga com carinho que o atendimento é ${onde}, e peça para ela chamar lá.`,
    'Não conduza cadastro nem questionário por aqui e não prometa que alguém vai ligar.',
  ].join('\n')
}

/** A conversa é do número oficial? E qual o WhatsApp da secretaria do mesmo campo? */
export async function carregarNumeroOficial(instanceId: string | null): Promise<{ oficial: boolean; telefoneSecretaria: string | null }> {
  if (!instanceId) return { oficial: false, telefoneSecretaria: null }
  const { data: inst } = await supabaseAdmin.from('whatsapp_instances').select('provider, campo_id').eq('id', instanceId).maybeSingle()
  if (inst?.provider !== 'meta') return { oficial: false, telefoneSecretaria: null }
  let q = supabaseAdmin
    .from('whatsapp_instances')
    .select('phone_number, metadata, created_at')
    .neq('provider', 'meta')
    .eq('is_active', true) // instância desligada não é o WhatsApp da secretaria
    .order('created_at', { ascending: true })
  // instâncias Z-API antigas não têm campo_id (cada igreja tem o próprio banco): entram também
  if (inst.campo_id) q = q.or(`campo_id.eq.${inst.campo_id},campo_id.is.null`)
  const { data: outras } = await q
  const lista = outras ?? []
  const secretaria = lista.find((i) => lerRecepcao(i.metadata).ativo) ?? lista[0] ?? null
  const tel = secretaria ? (lerRecepcao(secretaria.metadata).telefone || String(secretaria.phone_number ?? '')) : ''
  return { oficial: true, telefoneSecretaria: tel.replace(/\D/g, '') || null }
}
