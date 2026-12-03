/**
 * Prévia da importação do extrato: nada é gravado até "Confirmar".
 *
 * Mostra cada movimento lido do arquivo ao lado do que já existe no sistema
 * (já importado antes, já lançado no Livro Caixa, igual em outra conta ou
 * novo), com os alertas da conferência por regra e da IA. A pessoa ajusta o
 * que veio errado, escolhe o que fazer com cada linha e confirma:
 *  - Conciliar: importa e liga ao lançamento que já existe no Livro Caixa;
 *  - Lançar: importa e cria o lançamento no Livro Caixa (com o plano escolhido);
 *  - Só importar: fica em Pendentes para tratar depois.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Loader2, Pencil, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { Permissao, usePode } from '../../lib/permissoes/Permissao';
import { apiFin, brl, dataBr, type ContaBanco } from './financeiroApi';

type ParLivro = { id: string; data: string; plano: string | null; favorecido: string | null; conta: string | null };
type ItemPrevia = {
  indice: number; chaveBase: string; data: string; valor: number; tipo: 'C' | 'D'; documento: string | null; historico: string; identificador: string | null;
  jaImportado: boolean; par: ParLivro | null; parOutraConta: ParLivro | null; planoSugerido: string | null; caixaFechado: boolean; alertas: string[];
};
export type Previa = {
  arquivoNome: string; formato: 'OFX' | 'CSV'; dataInicial: string | null; dataFinal: string | null; saldoFinal: number | null;
  avisos: string[]; ignoradas: Array<{ linha: number; texto: string; motivo: string }>; semConta: boolean; itens: ItemPrevia[];
};
type Acao = 'conciliar' | 'lancar' | 'importar';
type Linha = ItemPrevia & { marcado: boolean; acao: Acao; plano: string; planoDaIa: boolean; editado: boolean; ia: string[]; forma: string };

/**
 * Forma de pagamento pelo histórico do banco ("PIX RECEBIDO" → PIX, "TED" →
 * transferência, "TARIFA" → débito em conta...). Só devolve uma forma que
 * exista no cadastro da igreja; sem reconhecer, vale a forma padrão do rodapé.
 */
const REGRAS_FORMA: Array<[RegExp, RegExp]> = [
  [/\bPIX\b/i, /PIX/i],
  [/\b(TED|DOC|TRANSF|TRANSFER[EÊ]NCIA)\b/i, /TED|DOC|TRANSF/i],
  [/\bBOLETO|PAGTO? (DE )?T[IÍ]TULO|PAG(AMENTO)? BOLETO/i, /BOLETO/i],
  [/CART[AÃ]O.*CR[EÉ]D|CR[EÉ]D.*CART[AÃ]O|\bVISA\b|MASTERCARD/i, /CART[AÃ]O DE CR[EÉ]DITO|CR[EÉ]DITO/i],
  [/CART[AÃ]O.*D[EÉ]B|D[EÉ]B.*CART[AÃ]O|\bELO\b|MAESTRO|REDESHOP/i, /CART[AÃ]O DE D[EÉ]BITO/i],
  [/TARIFA|\bTAR\b|PACOTE|\bIOF\b|JUROS|MANUT|ANUIDADE|D[EÉ]B(ITO)? AUT/i, /D[EÉ]BITO (EM CONTA|AUTOM)/i],
  [/CHEQUE|\bCHQ\b|COMPENSA/i, /CHEQUE/i],
  [/DEP[OÓ]SITO|\bDEP\b/i, /DEP[OÓ]SITO/i],
  [/CARTEIRA DIGITAL|PICPAY|MERCADO ?PAGO|PAGBANK|PAGSEGURO/i, /CARTEIRA DIGITAL/i],
];
export function formaPeloHistorico(historico: string, formas: string[]): string {
  for (const [h, f] of REGRAS_FORMA) {
    if (!h.test(historico)) continue;
    const achada = formas.find((x) => f.test(x));
    if (achada) return achada;
  }
  return '';
}
type Filtro = 'todos' | 'novos' | 'livro' | 'outra' | 'importados' | 'alerta';
type EstadoIa = { fase: 'carregando' | 'ok' | 'indisponivel'; motivo?: string };

const POR_PAGINA = 25;

type Pode = { conciliar: boolean; lancar: boolean };
const acaoPermitida = (a: Acao, temPar: boolean, pode: Pode) =>
  a === 'importar' || (a === 'conciliar' && temPar && pode.conciliar) || (a === 'lancar' && pode.lancar);

function linhasDe(previa: Previa, pode: Pode, anteriores?: Linha[]): Linha[] {
  return previa.itens.map((i) => {
    const antes = anteriores?.[i.indice];
    // Igual em outra conta (ex.: o dízimo lançado no Caixa em espécie): não sugere lançar, senão duplica.
    const sugerida: Acao = i.par ? 'conciliar' : i.caixaFechado || i.parOutraConta ? 'importar' : 'lancar';
    const acao: Acao = acaoPermitida(sugerida, !!i.par, pode) ? sugerida : 'importar';
    return {
      ...i,
      // A chave de duplicidade continua a da linha como veio no arquivo, mesmo depois de editada.
      chaveBase: antes?.chaveBase || i.chaveBase,
      marcado: i.jaImportado ? false : antes ? antes.marcado : true,
      acao: antes && acaoPermitida(antes.acao, !!i.par, pode) ? antes.acao : acao,
      plano: antes?.plano || i.planoSugerido || '',
      planoDaIa: antes?.planoDaIa ?? false,
      editado: false,
      ia: antes?.ia ?? [],
      forma: antes?.forma ?? '',
    };
  });
}

export function ExtratoPreviaModal({ churchId, contas, bancoInicial, previaInicial, onFechar, onConcluido }: {
  churchId: string; contas: ContaBanco[]; bancoInicial: string; previaInicial: Previa; onFechar: () => void; onConcluido: () => void;
}) {
  const podeChave = usePode();
  const pode: Pode = { conciliar: podeChave('extrato_bancario.conciliacao.conciliar'), lancar: podeChave('extrato_bancario.conciliacao.lancar') };
  const [previa, setPrevia] = useState(previaInicial);
  const [linhas, setLinhas] = useState<Linha[]>(() => linhasDe(previaInicial, pode));
  const [bancoSel, setBancoId] = useState(bancoInicial);
  // Conta cadastrada em outra aba com a prévia aberta: entra sozinha (a padrão, ou a primeira).
  const bancoId = bancoSel || (contas.find((c) => c.is_default)?.id ?? contas[0]?.id ?? '');
  const [contaMudou, setContaMudou] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [planos, setPlanos] = useState<Array<{ nome: string; tipo: string }>>([]);
  const [formas, setFormas] = useState<string[]>([]);
  const [formaPg, setFormaPg] = useState('');
  const [ia, setIa] = useState<EstadoIa>({ fase: 'carregando' });
  const [conferindo, setConferindo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [abertas, setAbertas] = useState<Set<number>>(new Set());
  const alternar = (indice: number) => setAbertas((s) => { const n = new Set(s); if (n.has(indice)) n.delete(indice); else n.add(indice); return n; });

  useEffect(() => {
    void (async () => {
      const { supabase } = await import('../../lib/supabaseClient');
      const [p, f] = await Promise.all([
        supabase.from('plano_de_contas').select('nome, tipo').eq('ativo', true).order('nome'),
        supabase.from('forma_pagamento').select('nome').eq('mostrar', true).order('nome'),
      ]);
      setPlanos((p.data || []) as Array<{ nome: string; tipo: string }>);
      const fs = ((f.data || []) as Array<{ nome: string }>).map((x) => x.nome);
      setFormas(fs);
      setFormaPg(fs.find((x) => /PIX/i.test(x)) || '');
    })();
  }, []);

  // Conferência por IA: roda depois que a tabela já está na tela (não segura a prévia).
  useEffect(() => {
    let ativo = true;
    const situacao = (i: ItemPrevia) => (i.jaImportado ? 'já importado' : i.par ? 'já no livro caixa' : i.parOutraConta ? 'igual em outra conta' : 'novo');
    apiFin<{ disponivel: boolean; motivo?: string; alertas: Array<{ indice: number; mensagem: string }>; planos: Array<{ indice: number; plano: string }> }>(
      '/finance/extrato/conferir-ia', { method: 'POST', body: JSON.stringify({ churchId, itens: previa.itens.map((i) => ({ indice: i.indice, data: i.data, tipo: i.tipo, valor: i.valor, historico: i.historico, documento: i.documento, situacao: situacao(i), plano: i.planoSugerido })) }) })
      .then((r) => {
        if (!ativo) return;
        if (!r.disponivel) { setIa({ fase: 'indisponivel', motivo: r.motivo }); return; }
        setIa({ fase: 'ok', motivo: r.motivo });
        setLinhas((ls) => ls.map((l) => {
          const alertas = r.alertas.filter((a) => a.indice === l.indice).map((a) => a.mensagem);
          const sugerido = r.planos.find((p) => p.indice === l.indice)?.plano;
          const usaIa = !l.plano && !!sugerido;
          return { ...l, ia: alertas, plano: usaIa ? sugerido! : l.plano, planoDaIa: usaIa || l.planoDaIa };
        }));
      })
      .catch((e) => { if (ativo) setIa({ fase: 'indisponivel', motivo: e instanceof Error ? e.message : 'Falhou.' }); });
    return () => { ativo = false; };
  }, [churchId, previa]);

  const alterar = (indice: number, mud: Partial<Linha>, invalida = false) =>
    setLinhas((ls) => ls.map((l) => (l.indice === indice ? { ...l, ...mud, editado: l.editado || invalida } : l)));

  const resumo = useMemo(() => ({
    total: linhas.length,
    jaImportados: linhas.filter((l) => l.jaImportado).length,
    noLivro: linhas.filter((l) => !l.jaImportado && l.par).length,
    outraConta: linhas.filter((l) => !l.jaImportado && !l.par && l.parOutraConta).length,
    novos: linhas.filter((l) => !l.jaImportado && !l.par && !l.parOutraConta).length,
    comAlerta: linhas.filter((l) => l.alertas.length || l.ia.length).length,
    marcados: linhas.filter((l) => l.marcado).length,
  }), [linhas]);
  const precisaReconferir = contaMudou || linhas.some((l) => l.editado);
  const lancarSemPlano = linhas.filter((l) => l.marcado && l.acao === 'lancar' && !l.plano).length;
  const situacao = (l: Linha): Filtro => (l.jaImportado ? 'importados' : l.par ? 'livro' : l.parOutraConta ? 'outra' : 'novos');
  const filtradas = linhas.filter((l) => filtro === 'todos' || (filtro === 'alerta' ? l.alertas.length > 0 || l.ia.length > 0 : situacao(l) === filtro));
  const formaAuto = (l: Linha) => formaPeloHistorico(l.historico, formas);
  const formaDe = (l: Linha) => l.forma || formaAuto(l) || formaPg;
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const visiveis = filtradas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const vaiFazer = {
    conciliar: linhas.filter((l) => l.marcado && !l.jaImportado && l.acao === 'conciliar').length,
    lancar: linhas.filter((l) => l.marcado && !l.jaImportado && l.acao === 'lancar').length,
    importar: linhas.filter((l) => l.marcado && !l.jaImportado && l.acao === 'importar').length,
  };
  const selecionaveis = linhas.filter((l) => !l.jaImportado);
  const todosMarcados = selecionaveis.length > 0 && selecionaveis.every((l) => l.marcado);

  const corpoItens = (ls: Linha[]) => ls.map((l) => ({ chaveBase: l.chaveBase, data: l.data, valor: l.valor, tipo: l.tipo, historico: l.historico, documento: l.documento, identificador: l.identificador }));

  async function reconferir(conta = bancoId) {
    setConferindo(true);
    try {
      const r = await apiFin<Previa>('/finance/extrato/importar', {
        method: 'POST',
        body: JSON.stringify({ churchId, bancoId: conta || null, previa: true, arquivoNome: previa.arquivoNome, formato: previa.formato, dataInicial: previa.dataInicial, dataFinal: previa.dataFinal, saldoFinal: previa.saldoFinal, itens: corpoItens(linhas) }),
      });
      // Mantém as ignoradas do arquivo original (a reconferência parte da tabela).
      const nova = { ...r, ignoradas: previa.ignoradas, avisos: previa.avisos };
      setLinhas((ant) => linhasDe(nova, pode, ant));
      setPrevia(nova); setContaMudou(false); setIa({ fase: 'carregando' });
      toast.success('Conferido de novo com o que está no sistema.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível conferir.'); } finally { setConferindo(false); }
  }

  async function confirmar() {
    const alvo = linhas.filter((l) => l.marcado && !l.jaImportado);
    if (!alvo.length) { toast.error('Marque ao menos um movimento.'); return; }
    setGravando(true);
    const partes: string[] = [];
    try {
      const imp = await apiFin<{ novos: number; duplicados: number; itemIds: Array<string | null> }>('/finance/extrato/importar', {
        method: 'POST',
        body: JSON.stringify({ churchId, bancoId, arquivoNome: previa.arquivoNome, formato: previa.formato, dataInicial: previa.dataInicial, dataFinal: previa.dataFinal, saldoFinal: previa.saldoFinal, itens: corpoItens(alvo) }),
      });
      partes.push(`${imp.novos} importado(s)${imp.duplicados ? `, ${imp.duplicados} já existiam` : ''}`);
      const comId = alvo.map((l, k) => ({ l, id: imp.itemIds[k] })).filter((x): x is { l: Linha; id: string } => !!x.id);

      const pares = comId.filter((x) => x.l.acao === 'conciliar' && x.l.par).map((x) => ({ itemId: x.id, livroCaixaId: x.l.par!.id }));
      if (pares.length) {
        const r = await apiFin<{ conciliados: number; recusados: number }>('/finance/extrato/acao', { method: 'POST', body: JSON.stringify({ churchId, acao: 'conciliar_pares', pares }) });
        partes.push(`${r.conciliados} conciliado(s)${r.recusados ? ` (${r.recusados} ficaram pendentes)` : ''}`);
      }

      // Um "lançar" por plano de contas (a rota recebe um plano de entradas e um de saídas).
      const grupos = new Map<string, { tipo: 'C' | 'D'; plano: string; forma: string; ids: string[] }>();
      for (const x of comId.filter((y) => y.l.acao === 'lancar' && y.l.plano)) {
        const forma = formaDe(x.l);
        const k = `${x.l.tipo}|${x.l.plano}|${forma}`;
        if (!grupos.has(k)) grupos.set(k, { tipo: x.l.tipo, plano: x.l.plano, forma, ids: [] });
        grupos.get(k)!.ids.push(x.id);
      }
      // Um plano que falha (caixa fechado, plano inválido) não impede os outros.
      let lancados = 0;
      const falhas: string[] = [];
      for (const g of grupos.values()) {
        try {
          const r = await apiFin<{ lancados: number }>('/finance/extrato/acao', {
            method: 'POST',
            body: JSON.stringify({ churchId, acao: 'lancar', itemIds: g.ids, formaPg: g.forma, ...(g.tipo === 'C' ? { planoReceita: g.plano } : { planoDespesa: g.plano }) }),
          });
          lancados += r.lancados ?? 0;
        } catch (e) {
          falhas.push(`${g.plano} (${g.ids.length}): ${e instanceof Error ? e.message : 'falhou'}`);
        }
      }
      if (grupos.size) partes.push(`${lancados} lançado(s) no Livro Caixa`);
      if (falhas.length) {
        toast.warning(`${partes.join(' · ')}. Não lançados, ficaram em Pendentes — ${falhas.join(' · ')}`, { duration: 12000 });
        onConcluido();
        return;
      }
      toast.success(`${partes.join(' · ')}.`);
      onConcluido();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível concluir.';
      if (partes.length) {
        // A importação já gravou: o que faltou fica em Pendentes, nada se perde.
        toast.warning(`${partes.join(' · ')}. Depois disso: ${msg} O restante ficou em Pendentes.`);
        onConcluido();
      } else toast.error(msg);
    } finally { setGravando(false); }
  }

  const campo = 'h-8 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-700 dark:text-white';
  const contagem: Record<Filtro, number> = {
    todos: resumo.total, novos: resumo.novos, livro: resumo.noLivro, outra: resumo.outraConta, importados: resumo.jaImportados, alerta: resumo.comAlerta,
  };
  const FILTROS: Array<[Filtro, string]> = [['todos', 'Todos'], ['novos', 'Novos'], ['livro', 'Já no Livro Caixa'], ['outra', 'Igual em outra conta'], ['importados', 'Já importados'], ['alerta', 'Com alerta']];
  const etiqueta = (l: Linha) => {
    const s = situacao(l);
    const [txt, cor] = s === 'importados' ? ['Já importado', 'bg-slate-100 text-slate-500 dark:bg-slate-700']
      : s === 'livro' ? ['Já no Livro Caixa', 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300']
      : s === 'outra' ? ['Igual em outra conta', 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300']
      : ['Novo', 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'];
    return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{txt}</span>;
  };
  const trocarConta = (id: string) => { setBancoId(id); setContaMudou(false); if (id) void reconferir(id); };

  return (
    <>
      <div className="fixed inset-0 z-[10050] bg-slate-900/50" onClick={gravando ? undefined : onFechar} />
      <div className="fixed left-1/2 top-1/2 z-[10051] flex max-h-[94vh] w-[97%] max-w-[1150px] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-800">
        {/* Cabeçalho: arquivo + conta do extrato */}
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-bold">Conferir antes de importar</h3>
              <p className="text-xs text-slate-500">{previa.arquivoNome} · {dataBr(previa.dataInicial)} a {dataBr(previa.dataFinal)}{previa.saldoFinal != null ? ` · saldo final ${brl(previa.saldoFinal)}` : ''} · nada foi gravado ainda — só grava ao clicar em Gravar no sistema</p>
            </div>
            <button type="button" data-sem-permissao="fechar prévia" onClick={onFechar} disabled={gravando} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Conta do extrato</span>
            {contas.length > 0 ? (
              <select value={bancoId} disabled={conferindo || gravando} onChange={(e) => trocarConta(e.target.value)} className={`${campo} min-w-[220px] ${!bancoId ? 'border-rose-300' : ''}`}>
                <option value="">Escolha…</option>
                {contas.map((c) => <option key={c.id} value={c.id}>{c.codigo ? `${c.codigo} - ` : ''}{c.nome}</option>)}
              </select>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" /> nenhuma conta bancária (Conta Corrente, Poupança ou Aplicação) cadastrada — o Caixa (espécie) não tem extrato. Dá para conferir, mas não para gravar.</span>
                <button type="button" data-sem-permissao="abre Configurações → Bancos em outra aba (a tela de Bancos tem a própria permissão)"
                  onClick={() => window.open('/app-ui/config/bancos', '_blank')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-semibold hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">
                  <Plus className="h-3.5 w-3.5" /> Cadastrar conta <ExternalLink className="h-3 w-3 text-slate-400" />
                </button>
                <span className="text-slate-400">Depois de salvar, volte para esta aba: a conta aparece sozinha.</span>
              </>
            )}
            {conferindo && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {/* Filtros por situação + IA */}
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTROS.filter(([f]) => f === 'todos' || contagem[f] > 0).map(([f, rotulo]) => (
              <button key={f} type="button" data-sem-permissao="filtro da prévia" onClick={() => { setFiltro(f); setPagina(0); }}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${filtro === f ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200'}`}>
                {rotulo} {contagem[f]}
              </button>
            ))}
            <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              {ia.fase === 'carregando' ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> IA conferindo…</>
                : ia.fase === 'ok' ? <><Sparkles className="h-3.5 w-3.5 text-violet-500" /> IA conferiu</>
                : <span title={ia.motivo}><Sparkles className="mr-1 inline h-3.5 w-3.5 text-slate-400" />IA indisponível</span>}
            </span>
          </div>

          {previa.ignoradas.length > 0 && (
            <details className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/10 dark:text-amber-200">
              <summary className="cursor-pointer font-semibold">{previa.ignoradas.length} linha(s) do arquivo não foram lidas — ver motivo</summary>
              <ul className="mt-1 space-y-0.5">
                {previa.ignoradas.slice(0, 100).map((g, k) => <li key={k}><b>Linha {g.linha}:</b> {g.motivo} <span className="text-amber-600/80">— {g.texto}</span></li>)}
              </ul>
            </details>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-900/40">
                <tr>
                  <th className="w-8 px-2 py-2"><input type="checkbox" checked={todosMarcados} onChange={() => setLinhas((ls) => ls.map((l) => (l.jaImportado ? l : { ...l, marcado: !todosMarcados })))} /></th>
                  <th className="px-2 py-2 text-left">Data</th>
                  <th className="px-2 py-2 text-left">Histórico</th>
                  <th className="px-2 py-2 text-right">Valor</th>
                  <th className="px-2 py-2 text-left">Situação</th>
                  <th className="px-2 py-2 text-left">O que fazer</th>
                  <th className="w-16 px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {visiveis.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-400">Nada neste filtro.</td></tr>}
                {visiveis.map((l) => {
                  const desab = l.jaImportado || gravando;
                  const avisos = l.alertas.length + l.ia.length;
                  const aberta = abertas.has(l.indice);
                  return (
                    <Fragment key={l.indice}>
                      <tr className={l.jaImportado ? 'opacity-50' : l.marcado ? '' : 'bg-slate-50/70 dark:bg-slate-900/20'}>
                        <td className="px-2 py-2 align-top"><input type="checkbox" disabled={desab} checked={l.marcado} onChange={() => alterar(l.indice, { marcado: !l.marcado })} /></td>
                        <td className="whitespace-nowrap px-2 py-2 align-top tabular-nums">{dataBr(l.data)}</td>
                        <td className="px-2 py-2 align-top">
                          <div className="max-w-[340px] truncate font-medium text-slate-800 dark:text-slate-100" title={l.historico}>{l.historico}</div>
                          {l.documento && <div className="text-[11px] text-slate-400">Doc. {l.documento}</div>}
                          {l.par && <div className="max-w-[340px] truncate text-[11px] text-slate-400" title={`${l.par.plano || ''} ${l.par.favorecido || ''}`}>lançado em {dataBr(l.par.data)} · {l.par.plano || 'sem plano'}{l.par.favorecido ? ` · ${l.par.favorecido}` : ''}</div>}
                          {l.parOutraConta && !l.par && <div className="max-w-[340px] truncate text-[11px] text-amber-600" title={`${l.parOutraConta.plano || ''} ${l.parOutraConta.favorecido || ''}`}>lançado em {dataBr(l.parOutraConta.data)} na conta {l.parOutraConta.conta || 'sem nome'} · {l.parOutraConta.plano || 'sem plano'}</div>}
                          {l.editado && <div className="text-[11px] font-semibold text-sky-700">alterado — clique em Conferir de novo</div>}
                        </td>
                        <td className={`whitespace-nowrap px-2 py-2 text-right align-top font-semibold tabular-nums ${l.tipo === 'C' ? 'text-[#15803d] dark:text-[#4ade80]' : 'text-[#b91c1c] dark:text-[#f87171]'}`}>
                          {l.tipo === 'C' ? '+' : '−'} {brl(l.valor)}
                        </td>
                        <td className="px-2 py-2 align-top">{etiqueta(l)}</td>
                        <td className="px-2 py-2 align-top">
                          {l.jaImportado ? <span className="text-slate-400">nada (já importado)</span> : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select disabled={desab} value={l.acao} onChange={(e) => alterar(l.indice, { acao: e.target.value as Acao })} className={campo}>
                                {l.par && pode.conciliar && <option value="conciliar">Conciliar (já lançado)</option>}
                                {pode.lancar && <option value="lancar">Lançar no Livro Caixa</option>}
                                <option value="importar">Só importar</option>
                              </select>
                              {l.acao === 'lancar' && (
                                <select disabled={desab} value={l.plano} onChange={(e) => alterar(l.indice, { plano: e.target.value, planoDaIa: false })}
                                  title={l.planoDaIa ? 'Plano sugerido pela IA' : l.plano && l.plano === l.planoSugerido ? 'Plano sugerido pelo histórico de lançamentos' : ''}
                                  className={`${campo} max-w-[210px] ${l.marcado && !l.plano ? 'border-rose-300' : ''}`}>
                                  <option value="">Plano de contas…</option>
                                  {planos.filter((p) => p.tipo === (l.tipo === 'C' ? 'RECEITA' : 'DESPESA')).map((p) => <option key={p.nome} value={p.nome}>{p.nome}</option>)}
                                </select>
                              )}
                              {l.acao === 'lancar' && l.planoDaIa && <Sparkles className="h-3.5 w-3.5 text-violet-500" aria-label="sugerido pela IA" />}
                              {l.acao === 'lancar' && (
                                <select disabled={desab} value={l.forma} onChange={(e) => alterar(l.indice, { forma: e.target.value })}
                                  title={l.forma ? 'Forma escolhida nesta linha' : formaAuto(l) ? 'Reconhecida pelo histórico do banco' : 'Forma padrão do rodapé'}
                                  className={`${campo} max-w-[170px]`}>
                                  <option value="">{formaAuto(l) ? `${formaAuto(l)} (pelo histórico)` : formaPg ? `${formaPg} (padrão)` : 'Forma…'}</option>
                                  {formas.map((f) => <option key={f} value={f}>{f}</option>)}
                                </select>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right align-top">
                          {avisos > 0 && (
                            <button type="button" data-sem-permissao="ver alertas da linha" onClick={() => alternar(l.indice)} title="Ver alertas"
                              className="mr-1 inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5" />{avisos}
                            </button>
                          )}
                          {!l.jaImportado && (
                            <button type="button" data-sem-permissao="editar linha da prévia (só na tela)" onClick={() => alternar(l.indice)} title="Ver detalhes e corrigir data, histórico ou valor"
                              className={`inline-flex rounded-md p-1 hover:bg-slate-100 dark:hover:bg-slate-700 ${aberta ? 'bg-slate-100 dark:bg-slate-700' : ''}`}>
                              <Pencil className="h-3.5 w-3.5 text-slate-500" />
                            </button>
                          )}
                        </td>
                      </tr>
                      {aberta && (
                        <tr className="bg-slate-50/80 dark:bg-slate-900/30">
                          <td />
                          <td colSpan={6} className="px-2 pb-3 pt-1">
                            <dl className="mb-2 grid gap-x-6 gap-y-1 text-[11px] sm:grid-cols-2">
                              <div><dt className="inline font-semibold text-slate-500">Histórico completo: </dt><dd className="inline break-words">{l.historico}</dd></div>
                              <div><dt className="inline font-semibold text-slate-500">Sentido: </dt><dd className="inline">{l.tipo === 'C' ? 'Entrada (crédito)' : 'Saída (débito)'} · {brl(l.valor)} · {dataBr(l.data)}</dd></div>
                              {l.documento && <div><dt className="inline font-semibold text-slate-500">Documento: </dt><dd className="inline">{l.documento}</dd></div>}
                              {l.identificador && <div><dt className="inline font-semibold text-slate-500">Identificador do banco: </dt><dd className="inline break-all">{l.identificador}</dd></div>}
                              {(l.par || l.parOutraConta) && (() => { const p = (l.par || l.parOutraConta)!; return (
                                <div className="sm:col-span-2"><dt className="inline font-semibold text-slate-500">{l.par ? 'Lançamento que já existe: ' : 'Lançamento igual em outra conta: '}</dt>
                                  <dd className="inline">{dataBr(p.data)} · {p.plano || 'sem plano'}{p.favorecido ? ` · ${p.favorecido}` : ''} · conta {p.conta || 'sem conta'}</dd></div>); })()}
                              {l.acao === 'lancar' && <div><dt className="inline font-semibold text-slate-500">Plano: </dt><dd className="inline">{l.plano || '—'}{l.plano ? (l.planoDaIa ? ' (sugerido pela IA)' : l.plano === l.planoSugerido ? ' (pelo histórico de lançamentos parecidos)' : ' (escolhido)') : ''}</dd></div>}
                              {l.acao === 'lancar' && <div><dt className="inline font-semibold text-slate-500">Forma: </dt><dd className="inline">{formaDe(l) || '—'}{l.forma ? ' (escolhida)' : formaAuto(l) ? ' (pelo histórico do banco)' : ' (padrão do rodapé)'}</dd></div>}
                              {l.caixaFechado && <div><dt className="inline font-semibold text-slate-500">Caixa do mês: </dt><dd className="inline">fechado</dd></div>}
                            </dl>
                            {avisos > 0 && (
                              <ul className="mb-2 space-y-0.5">
                                {l.alertas.map((a, k) => <li key={`r${k}`} className="flex gap-1 text-[11px] text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />{a}</li>)}
                                {l.ia.map((a, k) => <li key={`i${k}`} className="flex gap-1 text-[11px] text-violet-700 dark:text-violet-300"><Sparkles className="mt-0.5 h-3 w-3 flex-shrink-0" />{a}</li>)}
                              </ul>
                            )}
                            {!l.jaImportado && (
                              <div className="flex flex-wrap items-end gap-2">
                                <label className="text-[11px] text-slate-500">Data<input type="date" disabled={desab} value={l.data} onChange={(e) => alterar(l.indice, { data: e.target.value }, true)} className={`${campo} block w-[140px]`} /></label>
                                <label className="min-w-[240px] flex-1 text-[11px] text-slate-500">Histórico<input disabled={desab} value={l.historico} onChange={(e) => alterar(l.indice, { historico: e.target.value }, true)} className={`${campo} block w-full`} /></label>
                                <label className="text-[11px] text-slate-500">Doc.<input disabled={desab} value={l.documento ?? ''} onChange={(e) => alterar(l.indice, { documento: e.target.value || null }, true)} className={`${campo} block w-[100px]`} /></label>
                                <label className="text-[11px] text-slate-500">Sentido
                                  <select disabled={desab} value={l.tipo} onChange={(e) => alterar(l.indice, { tipo: e.target.value as 'C' | 'D', plano: '' }, true)} className={`${campo} block`}>
                                    <option value="C">Entrada</option><option value="D">Saída</option>
                                  </select></label>
                                <label className="text-[11px] text-slate-500">Valor<input type="number" step="0.01" min="0.01" disabled={desab} value={l.valor} onChange={(e) => alterar(l.indice, { valor: Number(e.target.value) }, true)} className={`${campo} block w-[110px] text-right`} /></label>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPaginas > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs text-slate-500">
              <span>Página {pagina + 1} de {totalPaginas} · {POR_PAGINA} por página</span>
              <button type="button" data-sem-permissao="paginação" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)} className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-600"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <button type="button" data-sem-permissao="paginação" disabled={pagina >= totalPaginas - 1} onClick={() => setPagina((p) => p + 1)} className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-600"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          )}
        </div>

        {/* Rodapé: o que vai acontecer + confirmar */}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3 dark:border-slate-700">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <b>Ao gravar:</b>{' '}
            {[vaiFazer.conciliar && `${vaiFazer.conciliar} conciliado(s) com o que já está no Livro Caixa`, vaiFazer.lancar && `${vaiFazer.lancar} lançado(s) no Livro Caixa`, vaiFazer.importar && `${vaiFazer.importar} só importado(s)`].filter(Boolean).join(' · ') || 'nada marcado'}
            {lancarSemPlano ? <b className="text-rose-600"> · falta o plano de contas em {lancarSemPlano}</b> : null}
          </div>
          {vaiFazer.lancar > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-slate-500" title="Usada nas linhas em que o histórico do banco não diz a forma">Forma padrão
              <select value={formaPg} onChange={(e) => setFormaPg(e.target.value)} className={campo}>
                <option value="">—</option>{formas.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" data-sem-permissao="cancelar prévia" onClick={onFechar} disabled={gravando} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-600">Cancelar</button>
            {precisaReconferir && (
              <button type="button" data-sem-permissao="conferir a prévia de novo (não grava)" onClick={() => void reconferir()} disabled={conferindo || gravando}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700">
                {conferindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Conferir de novo
              </button>
            )}
            <Permissao chave="extrato_bancario.importacao.importar" rotulo="Importar extrato — Extrato Bancário" herda="extrato_bancario.create">
              <button type="button" onClick={() => void confirmar()}
                disabled={gravando || conferindo || !bancoId || precisaReconferir || lancarSemPlano > 0 || !resumo.marcados}
                title={!bancoId ? 'Escolha a conta do extrato' : precisaReconferir ? 'Há alterações: clique em Conferir de novo' : lancarSemPlano ? 'Escolha o plano de contas das linhas a lançar' : ''}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {gravando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} {!bancoId ? 'Escolha a conta para gravar' : `Gravar no sistema (${resumo.marcados})`}
              </button>
            </Permissao>
          </div>
        </div>
      </div>
    </>
  );
}
