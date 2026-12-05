/**
 * De que número veio uma conversa da Caixa do WhatsApp: Z-API ou número oficial (Meta).
 * Só exibição/filtro na lista de Conversas — o envio decide pela instância no servidor.
 */
export type OrigemConversa = 'zapi' | 'oficial' | 'desconhecida'

type ComProvider = { provider?: string | null }

export function origemDaConversa(
  conv: { instance_id: string | null; instance?: ComProvider | null },
  instancias: Array<{ id: string } & ComProvider>,
): OrigemConversa {
  const embutida = conv.instance && 'provider' in conv.instance ? conv.instance : null
  const inst = embutida ?? instancias.find((i) => i.id === conv.instance_id) ?? null
  if (!inst) return 'desconhecida'
  return inst.provider === 'meta' ? 'oficial' : 'zapi'
}
