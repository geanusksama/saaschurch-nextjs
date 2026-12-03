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
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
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
type Linha = ItemPrevia & { marcado: boolean; acao: Acao; plano: string; planoDaIa: boolean; editado: boolean; ia: string[] };
type EstadoIa = { fase: 'carregando' | 'ok' | 'indisponivel'; motivo?: string };

const POR_PAGINA = 25;

type Pode = { conciliar: boolean; lancar: boolean };
const acaoPermitida = (a: Acao, temPar: boolean, pode: Pode) =>
  a === 'importar' || (a === 'conciliar' && temPar && pode.conciliar) || (a === 'lancar' && pode.lancar);

function linhasDe(previa: Previa, pode: Pode, anteriores?: Linha[]): Linha[] {
  return previa.itens.map((i) => {
    const antes = anteriores?.[i.indice];
    const sugerida: Acao = i.par ? 'conciliar' : i.caixaFechado ? 'importar' : 'lancar';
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
  const [bancoId, setBancoId] = useState(bancoInicial);
  const [contaMudou, setContaMudou] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [planos, setPlanos] = useState<Array<{ nome: string; tipo: string }>>([]);
  const [formas, setFormas] = useState<string[]>([]);
  const [formaPg, setFormaPg] = useState('');
  const [ia, setIa] = useState<EstadoIa>({ fase: 'carregando' });
  const [conferindo, setConferindo] = useState(false);
  const [gravando, setGravando] = useState(false);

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
  const totalPaginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
  const visiveis = linhas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const selecionaveis = linhas.filter((l) => !l.jaImportado);
  const todosMarcados = selecionaveis.length > 0 && selecionaveis.every((l) => l.marcado);

  const corpoItens = (ls: Linha[]) => ls.map((l) => ({ chaveBase: l.chaveBase, data: l.data, valor: l.valor, tipo: l.tipo, historico: l.historico, documento: l.documento, identificador: l.identificador }));

  async function reconferir() {
    setConferindo(true);
    try {
      const r = await apiFin<Previa>('/finance/extrato/importar', {
        method: 'POST',
        body: JSON.stringify({ churchId, bancoId: bancoId || null, previa: true, arquivoNome: previa.arquivoNome, formato: previa.formato, dataInicial: previa.dataInicial, dataFinal: previa.dataFinal, saldoFinal: previa.saldoFinal, itens: corpoItens(linhas) }),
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
      const grupos = new Map<string, { tipo: 'C' | 'D'; plano: string; ids: string[] }>();
      for (const x of comId.filter((y) => y.l.acao === 'lancar' && y.l.plano)) {
        const k = `${x.l.tipo}|${x.l.plano}`;
        if (!grupos.has(k)) grupos.set(k, { tipo: x.l.tipo, plano: x.l.plano, ids: [] });
        grupos.get(k)!.ids.push(x.id);
      }
      // Um plano que falha (caixa fechado, plano inválido) não impede os outros.
      let lancados = 0;
      const falhas: string[] = [];
      for (const g of grupos.values()) {
        try {
          const r = await apiFin<{ lancados: number }>('/finance/extrato/acao', {
            method: 'POST',
            body: JSON.stringify({ churchId, acao: 'lancar', itemIds: g.ids, formaPg, ...(g.tipo === 'C' ? { planoReceita: g.plano } : { planoDespesa: g.plano }) }),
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
  const chip = (rotulo: string, n: number, cor: string) => <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cor}`}>{rotulo}: {n}</span>;

  return (
    <>
      <div className="fixed inset-0 z-[10050] bg-slate-900/50" onClick={gravando ? undefined : onFechar} />
      <div className="fixed left-1/2 top-1/2 z-[10051] flex max-h-[94vh] w-[97%] max-w-[1400px] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-800">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div className="min-w-0">
            <h3 className="text-base font-bold">Conferir antes de importar</h3>
            <p className="text-xs text-slate-500">{previa.arquivoNome} · {previa.formato} · {dataBr(previa.dataInicial)} a {dataBr(previa.dataFinal)}{previa.saldoFinal != null ? ` · saldo final no arquivo ${brl(previa.saldoFinal)}` : ''}. Nada foi gravado ainda.</p>
          </div>
          <button type="button" data-sem-permissao="fechar prévia" onClick={onFechar} disabled={gravando} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {chip('Movimentos', resumo.total, 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200')}
            {chip('Novos', resumo.novos, 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300')}
            {chip('Já no Livro Caixa', resumo.noLivro, 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300')}
            {resumo.outraConta > 0 && chip('Igual em outra conta', resumo.outraConta, 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300')}
            {resumo.jaImportados > 0 && chip('Já importados antes', resumo.jaImportados, 'bg-slate-100 text-slate-500 dark:bg-slate-700')}
            {chip('Com alerta', resumo.comAlerta, resumo.comAlerta ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700')}
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-500">
              {ia.fase === 'carregando' ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Conferindo com IA…</>
                : ia.fase === 'ok' ? <><Sparkles className="h-3.5 w-3.5 text-violet-500" /> IA conferiu{ia.motivo ? ` (${ia.motivo})` : ''}</>
                : <><Sparkles className="h-3.5 w-3.5 text-slate-400" /> Conferência por IA indisponível: {ia.motivo}</>}
            </span>
          </div>

          {(previa.semConta || !bancoId || contaMudou) && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4" />
              {contas.length === 0
                ? <>Nenhuma conta bancária cadastrada. Cadastre em <b>Configurações → Bancos</b> para poder confirmar; a conferência abaixo já vale.</>
                : <>Escolha a conta do extrato{contaMudou ? ' e clique em Conferir de novo' : ''}:</>}
              {contas.length > 0 && (
                <select value={bancoId} onChange={(e) => { setBancoId(e.target.value); setContaMudou(true); }} className={campo}>
                  <option value="">Escolha…</option>
                  {contas.map((c) => <option key={c.id} value={c.id}>{c.codigo ? `${c.codigo} - ` : ''}{c.nome}</option>)}
                </select>
              )}
            </div>
          )}

          {previa.ignoradas.length > 0 && (
            <details className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/10 dark:text-amber-200">
              <summary className="cursor-pointer font-semibold">{previa.ignoradas.length} linha(s) do arquivo não viraram movimento — confira</summary>
              <ul className="mt-1 space-y-0.5">
                {previa.ignoradas.slice(0, 100).map((g, k) => <li key={k}><b>Linha {g.linha}:</b> {g.motivo} <span className="text-amber-600/80">— {g.texto}</span></li>)}
              </ul>
            </details>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full min-w-[1250px] text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-900/40">
                <tr>
                  <th className="w-8 px-2 py-2"><input type="checkbox" checked={todosMarcados} onChange={() => setLinhas((ls) => ls.map((l) => (l.jaImportado ? l : { ...l, marcado: !todosMarcados })))} /></th>
                  <th className="px-2 py-2 text-left">No sistema</th>
                  <th className="px-2 py-2 text-left">Data</th>
                  <th className="px-2 py-2 text-left">Histórico</th>
                  <th className="px-2 py-2 text-left">Doc.</th>
                  <th className="px-2 py-2 text-left">Sentido</th>
                  <th className="px-2 py-2 text-right">Valor</th>
                  <th className="px-2 py-2 text-left">O que fazer</th>
                  <th className="px-2 py-2 text-left">Plano de contas</th>
                  <th className="px-2 py-2 text-left">Conferência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {visiveis.map((l) => {
                  const desab = l.jaImportado || gravando;
                  return (
                    <tr key={l.indice} className={l.jaImportado ? 'opacity-50' : l.marcado ? '' : 'bg-slate-50/70 dark:bg-slate-900/20'}>
                      <td className="px-2 py-1.5"><input type="checkbox" disabled={desab} checked={l.marcado} onChange={() => alterar(l.indice, { marcado: !l.marcado })} /></td>
                      <td className="px-2 py-1.5">
                        {l.jaImportado ? <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500 dark:bg-slate-700">Já importado</span>
                          : l.par ? (<div><span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">Já no Livro Caixa</span>
                              <div className="mt-0.5 text-[11px] text-slate-500">{dataBr(l.par.data)} · {l.par.plano || 'Sem plano'}{l.par.favorecido ? ` · ${l.par.favorecido}` : ''}</div></div>)
                          : l.parOutraConta ? <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">Igual em outra conta</span>
                          : <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">Novo</span>}
                      </td>
                      <td className="px-2 py-1.5"><input type="date" disabled={desab} value={l.data} onChange={(e) => alterar(l.indice, { data: e.target.value }, true)} className={`${campo} w-[130px]`} /></td>
                      <td className="px-2 py-1.5"><input disabled={desab} value={l.historico} onChange={(e) => alterar(l.indice, { historico: e.target.value }, true)} className={`${campo} w-full min-w-[220px]`} /></td>
                      <td className="px-2 py-1.5"><input disabled={desab} value={l.documento ?? ''} onChange={(e) => alterar(l.indice, { documento: e.target.value || null }, true)} className={`${campo} w-[90px]`} /></td>
                      <td className="px-2 py-1.5">
                        <select disabled={desab} value={l.tipo} onChange={(e) => alterar(l.indice, { tipo: e.target.value as 'C' | 'D', plano: '' }, true)} className={campo}>
                          <option value="C">Entrada</option><option value="D">Saída</option>
                        </select>
                      </td>
                      <td className={`whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums ${l.tipo === 'C' ? 'text-[#15803d] dark:text-[#4ade80]' : 'text-[#b91c1c] dark:text-[#f87171]'}`}>
                        {l.tipo === 'C' ? <ArrowUpCircle className="mr-1 inline h-3.5 w-3.5" /> : <ArrowDownCircle className="mr-1 inline h-3.5 w-3.5" />}
                        <input type="number" step="0.01" min="0.01" disabled={desab} value={l.valor} onChange={(e) => alterar(l.indice, { valor: Number(e.target.value) }, true)} className={`${campo} w-[100px] text-right`} />
                      </td>
                      <td className="px-2 py-1.5">
                        <select disabled={desab} value={l.acao} onChange={(e) => alterar(l.indice, { acao: e.target.value as Acao })} className={campo}>
                          {l.par && pode.conciliar && <option value="conciliar">Conciliar com o lançamento</option>}
                          {pode.lancar && <option value="lancar">Lançar no Livro Caixa</option>}
                          <option value="importar">Só importar (fica pendente)</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        {l.acao === 'lancar' ? (
                          <div>
                            <select disabled={desab} value={l.plano} onChange={(e) => alterar(l.indice, { plano: e.target.value, planoDaIa: false })} className={`${campo} max-w-[220px] ${l.marcado && !l.plano ? 'border-rose-300' : ''}`}>
                              <option value="">Escolha…</option>
                              {planos.filter((p) => p.tipo === (l.tipo === 'C' ? 'RECEITA' : 'DESPESA')).map((p) => <option key={p.nome} value={p.nome}>{p.nome}</option>)}
                            </select>
                            {l.plano && (l.planoDaIa ? <div className="text-[10px] text-violet-600">sugerido pela IA</div> : l.plano === l.planoSugerido ? <div className="text-[10px] text-slate-400">pelo histórico de lançamentos</div> : null)}
                          </div>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-2 py-1.5">
                        {l.editado && <div className="text-[11px] font-semibold text-sky-700">Alterado: clique em Conferir de novo</div>}
                        {l.alertas.map((a, k) => <div key={`r${k}`} className="flex gap-1 text-[11px] text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />{a}</div>)}
                        {l.ia.map((a, k) => <div key={`i${k}`} className="flex gap-1 text-[11px] text-violet-700 dark:text-violet-300"><Sparkles className="mt-0.5 h-3 w-3 flex-shrink-0" />{a}</div>)}
                        {!l.editado && !l.alertas.length && !l.ia.length && <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600"><CheckCircle2 className="h-3 w-3" /> ok</span>}
                      </td>
                    </tr>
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

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-700">
          <label className="flex items-center gap-1.5 text-xs text-slate-500">Forma de pagamento dos lançamentos
            <select value={formaPg} onChange={(e) => setFormaPg(e.target.value)} className={campo}>
              <option value="">—</option>{formas.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <span className="text-xs text-slate-500">{resumo.marcados} marcado(s){lancarSemPlano ? <b className="text-rose-600"> · {lancarSemPlano} sem plano de contas</b> : null}</span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" data-sem-permissao="cancelar prévia" onClick={onFechar} disabled={gravando} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-600">Cancelar</button>
            <button type="button" data-sem-permissao="conferir a prévia de novo (não grava)" onClick={() => void reconferir()} disabled={conferindo || gravando}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold ${precisaReconferir ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-200 dark:border-slate-600'}`}>
              {conferindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Conferir de novo
            </button>
            <Permissao chave="extrato_bancario.importacao.importar" rotulo="Importar extrato — Extrato Bancário" herda="extrato_bancario.create">
              <button type="button" onClick={() => void confirmar()}
                disabled={gravando || conferindo || !bancoId || precisaReconferir || lancarSemPlano > 0 || !resumo.marcados}
                title={!bancoId ? 'Escolha a conta do extrato' : precisaReconferir ? 'Há alterações: clique em Conferir de novo' : lancarSemPlano ? 'Escolha o plano de contas das linhas a lançar' : ''}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {gravando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Confirmar importação ({resumo.marcados})
              </button>
            </Permissao>
          </div>
        </div>
      </div>
    </>
  );
}
