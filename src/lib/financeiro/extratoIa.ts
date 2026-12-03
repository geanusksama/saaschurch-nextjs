import { getAiConfig } from '@/lib/aiConfig';

/**
 * Conferência por IA da prévia do extrato: usa o provedor configurado no
 * campo (Configurações de IA). Só lê e aponta; quem decide é a pessoa na tabela.
 * Sem IA configurada, a prévia segue só com as conferências por regra.
 */

export type LinhaParaIa = { indice: number; data: string; tipo: 'C' | 'D'; valor: number; historico: string; documento: string | null; situacao: string; plano: string | null };
export type RespostaIa = { disponivel: boolean; motivo?: string; alertas: Array<{ indice: number; mensagem: string }>; planos: Array<{ indice: number; plano: string }> };

const MAX_LINHAS = 150;

const INSTRUCOES = `Você confere a importação de um extrato bancário de uma igreja antes de ela ser gravada.
Recebe as linhas lidas do arquivo (C = entrada, D = saída), a situação de cada uma e a lista de planos de contas da igreja.
Responda APENAS um objeto JSON válido, sem markdown:
{"alertas":[{"indice":0,"mensagem":"..."}],"planos":[{"indice":0,"plano":"..."}]}
- alertas: só o que parecer errado ou merecer conferência: histórico que não combina com o sentido (ex.: "TARIFA" como entrada, "PIX RECEBIDO" como saída), valor com cara de erro de leitura (centavos trocados, valor absurdo para o histórico), data improvável, documento estranho, linha que parece saldo/total e não movimento. Mensagem curta, em português, dizendo o que conferir. Não repita o que já está na situação.
- planos: para linhas com situação "novo", o plano de contas mais provável, escolhido EXATAMENTE da lista do mesmo tipo (RECEITA para C, DESPESA para D). Se não houver um razoável, não inclua.
Não invente índices. Se estiver tudo certo, devolva listas vazias.`;

function extrairJson(txt: string): unknown {
  const ini = txt.indexOf('{'), fim = txt.lastIndexOf('}');
  if (ini < 0 || fim <= ini) throw new Error('Resposta da IA sem JSON.');
  return JSON.parse(txt.slice(ini, fim + 1));
}

export async function conferirComIa(campoId: string | null, linhas: LinhaParaIa[], planos: Array<{ nome: string; tipo: string }>): Promise<RespostaIa> {
  const vazio = (motivo: string): RespostaIa => ({ disponivel: false, motivo, alertas: [], planos: [] });
  const config = await getAiConfig(campoId);
  if (!config.aiEnabled) return vazio('A IA está desligada nas Configurações de IA.');
  const anthropic = config.aiProvider === 'anthropic';
  const chave = anthropic ? config.anthropicApiKey : config.openaiApiKey;
  if (!chave) return vazio('Nenhuma chave de IA cadastrada nas Configurações de IA.');

  const amostra = linhas.slice(0, MAX_LINHAS);
  const entrada = JSON.stringify({
    linhas: amostra.map((l) => ({ i: l.indice, data: l.data, tipo: l.tipo, valor: l.valor, historico: l.historico, doc: l.documento, situacao: l.situacao, planoAtual: l.plano })),
    planos: planos.map((p) => ({ nome: p.nome, tipo: p.tipo })),
  });

  const ctrl = new AbortController();
  const tempo = setTimeout(() => ctrl.abort(), 45000);
  let texto: string;
  try {
    if (anthropic) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-api-key': chave, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: config.aiModel.includes('claude') ? config.aiModel : 'claude-haiku-5-5',
          max_tokens: 4000, system: INSTRUCOES,
          messages: [{ role: 'user', content: entrada }],
        }),
      });
      if (!r.ok) return vazio(`A IA respondeu com erro (${r.status}).`);
      const j = await r.json() as { content?: Array<{ type: string; text?: string }> };
      texto = (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
    } else {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
        body: JSON.stringify({
          model: config.aiModel.includes('gpt') ? config.aiModel : 'gpt-4o-mini',
          max_tokens: 4000, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: INSTRUCOES }, { role: 'user', content: entrada }],
        }),
      });
      if (!r.ok) return vazio(`A IA respondeu com erro (${r.status}).`);
      const j = await r.json() as { choices?: Array<{ message?: { content?: string } }> };
      texto = j.choices?.[0]?.message?.content ?? '';
    }
  } catch (e) {
    return vazio(e instanceof Error && e.name === 'AbortError' ? 'A IA demorou demais para responder.' : 'Não foi possível falar com a IA.');
  } finally {
    clearTimeout(tempo);
  }

  let bruto: { alertas?: unknown; planos?: unknown };
  try { bruto = extrairJson(texto) as typeof bruto; } catch { return vazio('A IA devolveu uma resposta que não deu para ler.'); }

  // Só aceita o que bate com a entrada: índice existente e plano da lista, do tipo certo.
  const porIndice = new Map(amostra.map((l) => [l.indice, l]));
  const planoOk = new Map(planos.map((p) => [p.nome, p.tipo]));
  const alertas = (Array.isArray(bruto.alertas) ? bruto.alertas : [])
    .map((a) => a as { indice?: unknown; i?: unknown; mensagem?: unknown })
    .map((a) => ({ indice: Number(a.indice ?? a.i), mensagem: String(a.mensagem ?? '').trim().slice(0, 300) }))
    .filter((a) => porIndice.has(a.indice) && a.mensagem);
  const sugeridos = (Array.isArray(bruto.planos) ? bruto.planos : [])
    .map((p) => p as { indice?: unknown; i?: unknown; plano?: unknown })
    .map((p) => ({ indice: Number(p.indice ?? p.i), plano: String(p.plano ?? '') }))
    .filter((p) => {
      const l = porIndice.get(p.indice);
      return l && planoOk.get(p.plano) === (l.tipo === 'C' ? 'RECEITA' : 'DESPESA');
    });
  return {
    disponivel: true,
    motivo: linhas.length > MAX_LINHAS ? `A IA conferiu as primeiras ${MAX_LINHAS} linhas.` : undefined,
    alertas, planos: sugeridos,
  };
}
