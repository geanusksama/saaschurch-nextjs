/**
 * Extrato Bancário — importa o arquivo do banco (OFX ou CSV) e concilia com o
 * Livro Caixa, para não lançar movimento por movimento.
 *
 * Cada linha do extrato fica PENDENTE até:
 *  - ser CONCILIADA com um lançamento que já existe (o sistema sugere o de
 *    mesmo valor e sentido, até 3 dias de diferença);
 *  - virar LANÇAMENTO novo no Livro Caixa (escolhendo o plano de contas);
 *  - ser REMOVIDA (tarifa já lançada de outro jeito, transferência entre contas...).
 * Importar o mesmo arquivo de novo não duplica nada.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CheckCheck, Download, FileUp, Link2, Loader2, Lock, Plus, RotateCcw, Search, Trash2, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { usePermissions } from '../../lib/usePermissions';
import { Permissao } from '../../lib/permissoes/Permissao';
import type { ChurchOption } from './ChurchPickerModal';
import { SeletorIgrejaFinanceiro, igrejaInicial } from './SeletorIgrejaFinanceiro';
import { apiFin, brl, carregarContas, dataBr, usuarioSalvo, type ContaBanco } from './financeiroApi';
import { apiBase } from '../../lib/apiBase';
import { ExtratoPreviaModal, type Previa } from './ExtratoPreviaModal';

const PERM = 'extrato_bancario';
type Aba = 'PENDENTE' | 'CONCILIADO' | 'LANCADO' | 'REMOVIDO' | 'IMPORTACOES';
type Lanc = { id: string; data: string; valor: number; tipo: string; plano: string | null; favorecido: string | null; forma: string | null };
type Item = { id: string; data: string; valor: number; tipo: 'C' | 'D'; documento: string | null; historico: string; situacao: string; conta: string; tratadoPor: string | null; lancamento: Lanc | null; sugestao: Lanc | null };
type Totais = { pendentes: number; conciliados: number; lancados: number; removidos: number };
type Importacao = { id: string; arquivo: string; formato: string; dataInicial: string | null; dataFinal: string | null; saldoFinal: number | null; qtdItens: number; qtdDuplicados: number; totalCreditos: number; totalDebitos: number; conta: string; importadoPor: string; importadoEm: string; pendentes: number };

const ABAS: Array<[Aba, string]> = [['PENDENTE', 'Pendentes'], ['CONCILIADO', 'Conciliados'], ['LANCADO', 'Lançados'], ['REMOVIDO', 'Removidos'], ['IMPORTACOES', 'Importações']];

export default function ExtratoBancario() {
  const { canView } = usePermissions(usuarioSalvo().profileType || 'church');
  const navigate = useNavigate();
  const [igreja, setIgreja] = useState<ChurchOption | null>(igrejaInicial);
  const [contas, setContas] = useState<ContaBanco[]>([]);
  const [bancoId, setBancoId] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [importando, setImportando] = useState(false);
  const [aba, setAba] = useState<Aba>('PENDENTE');
  const [itens, setItens] = useState<Item[]>([]);
  const [totais, setTotais] = useState<Totais | null>(null);
  const [importacoes, setImportacoes] = useState<Importacao[]>([]);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [acaoEmCurso, setAcaoEmCurso] = useState(false);
  const [lancarAberto, setLancarAberto] = useState(false);
  const [manual, setManual] = useState<Item | null>(null);
  const [filtroConta, setFiltroConta] = useState('');
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [baixandoModelo, setBaixandoModelo] = useState(false);

  useEffect(() => {
    const recarregar = () => void carregarContas().then((c) => {
      // Caixa em espécie não tem extrato: só contas bancárias.
      const bancarias = c.filter((x) => x.tipo_conta !== 'CAIXA_ESPECIE');
      setContas(bancarias);
      const p = bancarias.find((x) => x.is_default) ?? bancarias[0];
      setBancoId((atual) => (atual && bancarias.some((x) => x.id === atual) ? atual : p?.id ?? ''));
    });
    recarregar();
    // Conta cadastrada em outra aba (Configurações → Bancos) aparece ao voltar para esta.
    window.addEventListener('focus', recarregar);
    return () => window.removeEventListener('focus', recarregar);
  }, []);

  const buscar = useCallback(async (qual: Aba = aba) => {
    if (!igreja) return;
    setErro(''); setCarregando(true); setSelecionados(new Set());
    try {
      if (qual === 'IMPORTACOES') {
        const r = await apiFin<{ importacoes: Importacao[] }>(`/finance/extrato/importar?churchId=${igreja.id}`);
        setImportacoes(r.importacoes);
      } else {
        const qs = new URLSearchParams({ churchId: igreja.id, situacao: qual });
        if (filtroConta) qs.set('bancoId', filtroConta);
        const r = await apiFin<{ itens: Item[]; totais: Totais }>(`/finance/extrato/itens?${qs}`);
        setItens(r.itens); setTotais(r.totais);
      }
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao consultar.'); } finally { setCarregando(false); }
  }, [igreja, aba, filtroConta]);

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- recarrega ao trocar igreja/aba
  useEffect(() => { if (igreja) void buscar(aba); }, [igreja?.id, aba]);

  // Importar abre a prévia (nada é gravado até confirmar nela). Conta é opcional
  // para conferir; para confirmar, a prévia pede.
  async function importar() {
    if (!igreja) { toast.error('Escolha primeiro a igreja (campo Igreja, à esquerda).'); return; }
    if (!arquivo) { toast.error('Escolha o arquivo do extrato (.ofx, .csv ou .txt).'); return; }
    setImportando(true);
    try {
      const fd = new FormData();
      fd.append('arquivo', arquivo); fd.append('churchId', igreja.id); fd.append('bancoId', bancoId); fd.append('previa', '1');
      setPrevia(await apiFin<Previa>('/finance/extrato/importar', { method: 'POST', body: fd }));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.'); } finally { setImportando(false); }
  }

  // Modelo preenchido com 5 lançamentos reais da igreja + 2 novos, para testar a prévia.
  async function baixarModelo() {
    if (!igreja) { toast.error('Escolha primeiro a igreja (campo Igreja, à esquerda): o modelo usa os lançamentos dela.'); return; }
    setBaixandoModelo(true);
    try {
      const token = localStorage.getItem('mrm_token');
      const qs = new URLSearchParams({ churchId: igreja.id, ...(bancoId ? { bancoId } : {}) });
      const res = await fetch(`${apiBase}/finance/extrato/modelo?${qs}`, { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error || `Erro ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a'); a.href = url; a.download = 'modelo-extrato.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível baixar o modelo.'); } finally { setBaixandoModelo(false); }
  }

  async function executar(acao: string, extra: Record<string, unknown> = {}, ids: string[] = [...selecionados]) {
    if (!igreja) return;
    setAcaoEmCurso(true);
    try {
      const r = await apiFin<Record<string, number>>('/finance/extrato/acao', { method: 'POST', body: JSON.stringify({ churchId: igreja.id, acao, itemIds: ids, ...extra }) });
      const msg: Record<string, string> = {
        conciliar_sugestoes: `${r.conciliados ?? 0} conciliado(s)${r.semPar ? `, ${r.semPar} sem lançamento correspondente` : ''}.`,
        lancar: `${r.lancados ?? 0} lançamento(s) criado(s) no Livro Caixa.`,
        remover: `${r.alterados ?? 0} removido(s) da conciliação.`, restaurar: `${r.alterados ?? 0} devolvido(s) para pendentes.`,
        desfazer: `${r.desfeitos ?? 0} voltaram para pendentes${r.lancamentosExcluidos ? ` (${r.lancamentosExcluidos} lançamento(s) criado(s) aqui foram excluídos)` : ''}.`,
        conciliar: 'Conciliado.',
      };
      toast.success(msg[acao] || 'Feito.');
      setLancarAberto(false); setManual(null);
      void buscar();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.'); } finally { setAcaoEmCurso(false); }
  }

  const todosMarcados = itens.length > 0 && itens.every((i) => selecionados.has(i.id));
  const marcar = (id: string) => setSelecionados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selecionadosComSugestao = useMemo(() => itens.filter((i) => selecionados.has(i.id) && i.sugestao).length, [itens, selecionados]);
  const soma = useMemo(() => itens.reduce((s, i) => s + (i.tipo === 'C' ? i.valor : -i.valor), 0), [itens]);

  if (!canView(PERM)) {
    return (
      <div className="p-6">
        <div className="flex max-w-lg items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-800">
          <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-slate-400" />
          <div><h2 className="text-sm font-bold text-slate-800 dark:text-white">Sem acesso a esta tela</h2>
            <p className="mt-1 text-xs text-slate-500">Peça ao administrador a permissão &ldquo;Extrato Bancário&rdquo;.</p></div>
        </div>
      </div>
    );
  }

  const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50';
  return (
    <div className="p-6 text-slate-900 dark:text-slate-100">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-600"><FileUp className="h-5 w-5 text-white" /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Extrato Bancário</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Importe o extrato do banco (OFX ou CSV) e concilie com o Livro Caixa, sem lançar um a um.</p>
        </div>
      </div>

      {/* Importar */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-end gap-2">
          <div><span className="mb-1 block text-[11px] font-semibold text-slate-500">Igreja</span>
            <SeletorIgrejaFinanceiro igreja={igreja} onChange={(c) => { setIgreja(c); setItens([]); setTotais(null); }} /></div>
          <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Conta do extrato</span>
            <select value={bancoId} onChange={(e) => setBancoId(e.target.value)} className="h-10 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white">
              {contas.length === 0 && <option value="">Nenhuma conta bancária cadastrada</option>}
              {contas.map((c) => <option key={c.id} value={c.id}>{c.codigo ? `${c.codigo} - ` : ''}{c.nome}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Arquivo (.ofx, .csv, .txt)</span>
            <input type="file" accept=".ofx,.OFX,.csv,.CSV,.txt,.TXT" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              className="block h-10 w-[260px] text-xs file:mr-2 file:h-10 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-xs file:font-semibold dark:file:bg-slate-700 dark:file:text-white" /></label>
          <Permissao chave="extrato_bancario.importacao.importar" rotulo="Importar extrato — Extrato Bancário" herda="extrato_bancario.create">
            <button onClick={() => void importar()} disabled={importando} className={`${btn} h-10 bg-emerald-600 text-white hover:bg-emerald-700`}>
              {importando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />} Importar
            </button>
          </Permissao>
          <Permissao chave="extrato_bancario.importacao.modelo" rotulo="Baixar arquivo modelo — Extrato Bancário" herda="extrato_bancario.importacao.importar">
            <button onClick={() => void baixarModelo()} disabled={baixandoModelo} title="CSV de exemplo com 5 lançamentos desta igreja e 2 novos, para testar a conferência" className={`${btn} h-10 border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700`}>
              {baixandoModelo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar modelo
            </button>
          </Permissao>
        </div>
        {igreja && contas.length === 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            <span>Nenhuma conta bancária cadastrada. O &ldquo;Caixa (espécie)&rdquo; não aparece aqui porque dinheiro em espécie não tem extrato: crie em Bancos um <b>Novo item</b> com tipo <b>Conta Corrente</b> (código 02, por exemplo). Sem ela dá para baixar o modelo e conferir, mas não para confirmar.</span>
            <button type="button" data-sem-permissao="atalho para Configurações → Bancos"
              onClick={() => (canView('settings_bancos') ? navigate('/app-ui/config/bancos') : toast.error('Você não tem permissão para cadastrar contas (Configurações → Bancos). Peça ao administrador.'))}
              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-slate-800 dark:text-amber-200 dark:ring-amber-800">
              {canView('settings_bancos') ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} Cadastrar conta bancária
            </button>
          </div>
        )}
        <p className="mt-2 text-[11px] text-slate-400">No internet banking, procure &ldquo;Exportar extrato&rdquo; e escolha OFX (Money). CSV também serve: precisa das colunas Data e Valor (ou Crédito e Débito). Antes de gravar, o sistema mostra a conferência com o que já existe.</p>
      </div>

      {/* Abas */}
      <div className="mb-3 flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-700">
        {ABAS.map(([k, rotulo]) => {
          const n = totais && k !== 'IMPORTACOES' ? ({ PENDENTE: totais.pendentes, CONCILIADO: totais.conciliados, LANCADO: totais.lancados, REMOVIDO: totais.removidos } as Record<string, number>)[k] : null;
          return (
            <button key={k} onClick={() => setAba(k)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${aba === k ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
              {rotulo}{n != null && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[11px] dark:bg-slate-700">{n}</span>}
            </button>
          );
        })}
        {aba !== 'IMPORTACOES' && (
          <div className="ml-auto flex items-center gap-2 pb-1">
            <select value={filtroConta} onChange={(e) => setFiltroConta(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-700">
              <option value="">Todas as contas</option>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <button onClick={() => void buscar()} disabled={!igreja || carregando} className={`${btn} border border-slate-200 dark:border-slate-600`}>
              {carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />} Consultar
            </button>
          </div>
        )}
      </div>

      {erro && <div className="mb-4 flex items-center gap-2 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-900/20 dark:text-rose-300"><AlertTriangle className="h-4 w-4" /> {erro}</div>}

      {!igreja ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-600 dark:bg-slate-800">Escolha a igreja.</div>
      ) : aba === 'IMPORTACOES' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/40">
              <tr><th className="px-3 py-2 text-left">Importado em</th><th className="px-3 py-2 text-left">Arquivo</th><th className="px-3 py-2 text-left">Conta</th><th className="px-3 py-2 text-left">Período</th>
                <th className="px-3 py-2 text-right">Créditos</th><th className="px-3 py-2 text-right">Débitos</th><th className="px-3 py-2 text-right">Saldo final</th><th className="px-3 py-2 text-right">Movimentos</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {importacoes.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">Nenhuma importação.</td></tr>}
              {importacoes.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2">{dataBr(i.importadoEm)}<div className="text-[11px] text-slate-400">{i.importadoPor}</div></td>
                  <td className="px-3 py-2">{i.arquivo}<span className="ml-1 text-[11px] text-slate-400">{i.formato}</span></td>
                  <td className="px-3 py-2">{i.conta}</td>
                  <td className="px-3 py-2">{dataBr(i.dataInicial)} a {dataBr(i.dataFinal)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#15803d]">{brl(i.totalCreditos)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#b91c1c]">{brl(i.totalDebitos)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{i.saldoFinal == null ? '—' : brl(i.saldoFinal)}</td>
                  <td className="px-3 py-2 text-right">{i.qtdItens}{i.qtdDuplicados ? <span className="text-[11px] text-slate-400"> (+{i.qtdDuplicados} repetidos)</span> : null}{i.pendentes ? <div className="text-[11px] text-amber-600">{i.pendentes} pendente(s)</div> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {/* Ações em lote */}
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">{selecionados.size} selecionado(s) · {itens.length} na lista · saldo da lista {brl(soma)}</span>
            {aba === 'PENDENTE' && (
              <>
                <Permissao chave="extrato_bancario.conciliacao.conciliar" rotulo="Conciliar — Extrato Bancário" herda="extrato_bancario.edit">
                  <button disabled={acaoEmCurso || !selecionadosComSugestao} onClick={() => void executar('conciliar_sugestoes')} className={`${btn} bg-sky-600 text-white hover:bg-sky-700`}>
                    <CheckCheck className="h-4 w-4" /> Conciliar sugeridos ({selecionadosComSugestao})
                  </button>
                </Permissao>
                <Permissao chave="extrato_bancario.conciliacao.lancar" rotulo="Lançar no Livro Caixa — Extrato Bancário" herda="extrato_bancario.create">
                  <button disabled={acaoEmCurso || !selecionados.size} onClick={() => setLancarAberto(true)} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
                    <Plus className="h-4 w-4" /> Lançar no Livro Caixa
                  </button>
                </Permissao>
                <Permissao chave="extrato_bancario.conciliacao.remover" rotulo="Remover da conciliação — Extrato Bancário" herda="extrato_bancario.edit">
                  <button disabled={acaoEmCurso || !selecionados.size} onClick={() => void executar('remover')} className={`${btn} border border-rose-200 text-rose-700 hover:bg-rose-50`}>
                    <Trash2 className="h-4 w-4" /> Remover
                  </button>
                </Permissao>
              </>
            )}
            {(aba === 'CONCILIADO' || aba === 'LANCADO') && (
              <Permissao chave="extrato_bancario.conciliacao.desfazer" rotulo="Desfazer conciliação — Extrato Bancário" herda="extrato_bancario.edit">
                <button disabled={acaoEmCurso || !selecionados.size} onClick={() => void executar('desfazer')} className={`${btn} border border-slate-200 hover:bg-slate-50 dark:border-slate-600`}>
                  <Undo2 className="h-4 w-4" /> Desfazer {aba === 'LANCADO' ? '(exclui o lançamento criado)' : ''}
                </button>
              </Permissao>
            )}
            {aba === 'REMOVIDO' && (
              <Permissao chave="extrato_bancario.conciliacao.remover" rotulo="Remover da conciliação — Extrato Bancário" herda="extrato_bancario.edit">
                <button disabled={acaoEmCurso || !selecionados.size} onClick={() => void executar('restaurar')} className={`${btn} border border-slate-200 hover:bg-slate-50 dark:border-slate-600`}>
                  <RotateCcw className="h-4 w-4" /> Devolver para pendentes
                </button>
              </Permissao>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/40">
                <tr>
                  <th className="w-8 px-3 py-2"><input type="checkbox" checked={todosMarcados} onChange={() => setSelecionados(todosMarcados ? new Set() : new Set(itens.map((i) => i.id)))} /></th>
                  <th className="px-3 py-2 text-left">Data</th><th className="px-3 py-2 text-left">Histórico do banco</th><th className="px-3 py-2 text-left">Doc.</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                  <th className="px-3 py-2 text-left">{aba === 'PENDENTE' ? 'Lançamento sugerido' : aba === 'REMOVIDO' ? 'Removido por' : 'Lançamento no Livro Caixa'}</th>
                  {aba === 'PENDENTE' && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {!carregando && itens.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-500">Nada aqui.</td></tr>}
                {itens.map((i) => {
                  const l = aba === 'PENDENTE' ? i.sugestao : i.lancamento;
                  return (
                    <tr key={i.id} className={selecionados.has(i.id) ? 'bg-emerald-50/60 dark:bg-emerald-900/10' : ''}>
                      <td className="px-3 py-2"><input type="checkbox" checked={selecionados.has(i.id)} onChange={() => marcar(i.id)} /></td>
                      <td className="whitespace-nowrap px-3 py-2">{dataBr(i.data)}</td>
                      <td className="px-3 py-2">{i.historico}<div className="text-[11px] text-slate-400">{i.conta}</div></td>
                      <td className="px-3 py-2 text-slate-500">{i.documento || '—'}</td>
                      <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums ${i.tipo === 'C' ? 'text-[#15803d] dark:text-[#4ade80]' : 'text-[#b91c1c] dark:text-[#f87171]'}`}>
                        {i.tipo === 'C' ? <ArrowUpCircle className="mr-1 inline h-3.5 w-3.5" /> : <ArrowDownCircle className="mr-1 inline h-3.5 w-3.5" />}
                        {i.tipo === 'D' ? '−' : ''}{brl(i.valor)}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {aba === 'REMOVIDO' ? <span className="text-slate-500">{i.tratadoPor || '—'}</span>
                          : l ? (<div><b>{dataBr(l.data)}</b> · {l.plano || 'Sem plano'}<div className="text-slate-500">{l.favorecido || ''}{l.forma ? ` · ${l.forma}` : ''}</div></div>)
                          : <span className="text-slate-400">{aba === 'PENDENTE' ? 'Nenhum lançamento igual no Livro Caixa' : '—'}</span>}
                      </td>
                      {aba === 'PENDENTE' && (
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {i.sugestao ? (
                            <Permissao chave="extrato_bancario.conciliacao.conciliar" rotulo="Conciliar — Extrato Bancário" herda="extrato_bancario.edit">
                              <button disabled={acaoEmCurso} onClick={() => void executar('conciliar', { itemId: i.id, livroCaixaId: i.sugestao!.id }, [])} className={`${btn} bg-sky-600 py-1 text-white hover:bg-sky-700`}><CheckCheck className="h-3.5 w-3.5" /> Conciliar</button>
                            </Permissao>
                          ) : (
                            <Permissao chave="extrato_bancario.conciliacao.conciliar" rotulo="Conciliar — Extrato Bancário" herda="extrato_bancario.edit">
                              <button disabled={acaoEmCurso} onClick={() => setManual(i)} className={`${btn} border border-slate-200 py-1 hover:bg-slate-50 dark:border-slate-600`}><Link2 className="h-3.5 w-3.5" /> Escolher</button>
                            </Permissao>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {previa && igreja && (
        <ExtratoPreviaModal churchId={igreja.id} contas={contas} bancoInicial={bancoId} previaInicial={previa}
          onFechar={() => setPrevia(null)}
          onConcluido={() => { setPrevia(null); setArquivo(null); setAba('PENDENTE'); void buscar('PENDENTE'); }} />
      )}
      {lancarAberto && igreja && (
        <LancarModal itens={itens.filter((i) => selecionados.has(i.id))} carregando={acaoEmCurso} onClose={() => setLancarAberto(false)}
          onConfirmar={(extra) => void executar('lancar', extra)} />
      )}
      {manual && igreja && (
        <EscolherLancamentoModal churchId={igreja.id} item={manual} carregando={acaoEmCurso} onClose={() => setManual(null)}
          onEscolher={(lcId) => void executar('conciliar', { itemId: manual.id, livroCaixaId: lcId }, [])} />
      )}
    </div>
  );
}

function Modal({ titulo, onClose, children, largura = 'max-w-lg' }: { titulo: string; onClose: () => void; children: React.ReactNode; largura?: string }) {
  return (
    <>
      <div className="fixed inset-0 z-[10050] bg-slate-900/50" onClick={onClose} />
      <div className={`fixed left-1/2 top-1/2 z-[10051] max-h-[90vh] w-[94%] ${largura} -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-800`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">{titulo}</h3>
          <button onClick={onClose} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </>
  );
}

function LancarModal({ itens, carregando, onClose, onConfirmar }: { itens: Item[]; carregando: boolean; onClose: () => void; onConfirmar: (extra: Record<string, unknown>) => void }) {
  const [planos, setPlanos] = useState<Array<{ nome: string; tipo: string }>>([]);
  const [formas, setFormas] = useState<string[]>([]);
  const [deptos, setDeptos] = useState<Array<{ id: string; nome: string }>>([]);
  const [planoReceita, setPlanoReceita] = useState('');
  const [planoDespesa, setPlanoDespesa] = useState('');
  const [formaPg, setFormaPg] = useState('');
  const [departamentoId, setDepartamentoId] = useState('');
  const temC = itens.some((i) => i.tipo === 'C'), temD = itens.some((i) => i.tipo === 'D');

  useEffect(() => {
    void (async () => {
      const { supabase } = await import('../../lib/supabaseClient');
      let campo: string | null = localStorage.getItem('mrm_active_field_id');
      if (!campo) { try { campo = JSON.parse(localStorage.getItem('mrm_user') || '{}').campoId || null; } catch { campo = null; } }
      let dq = supabase.from('departamentos').select('id, nome').eq('ativo', true).order('nome');
      if (campo) dq = dq.eq('campo_id', campo);
      const [p, f, d] = await Promise.all([
        supabase.from('plano_de_contas').select('nome, tipo').eq('ativo', true).order('nome'),
        supabase.from('forma_pagamento').select('nome').eq('mostrar', true).order('nome'),
        dq,
      ]);
      setPlanos((p.data || []) as Array<{ nome: string; tipo: string }>);
      const fs = ((f.data || []) as Array<{ nome: string }>).map((x) => x.nome);
      setFormas(fs);
      // Movimento de banco: transferência/PIX é o mais comum; deixa escolhido se existir.
      setFormaPg(fs.find((x) => /PIX/i.test(x)) || '');
      setDeptos((d.data || []) as Array<{ id: string; nome: string }>);
    })();
  }, []);

  const campo = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white';
  const total = (t: 'C' | 'D') => itens.filter((i) => i.tipo === t).reduce((s, i) => s + i.valor, 0);
  return (
    <Modal titulo={`Lançar ${itens.length} movimento(s) no Livro Caixa`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-xs text-slate-500">Cada movimento vira um lançamento com a data, o valor e o histórico do banco, na conta do extrato.</p>
        {temC && (
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Plano de contas das entradas ({itens.filter((i) => i.tipo === 'C').length} · {brl(total('C'))})</span>
            <select value={planoReceita} onChange={(e) => setPlanoReceita(e.target.value)} className={campo}>
              <option value="">Escolha...</option>
              {planos.filter((p) => p.tipo === 'RECEITA').map((p) => <option key={p.nome} value={p.nome}>{p.nome}</option>)}
            </select></label>
        )}
        {temD && (
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Plano de contas das saídas ({itens.filter((i) => i.tipo === 'D').length} · {brl(total('D'))})</span>
            <select value={planoDespesa} onChange={(e) => setPlanoDespesa(e.target.value)} className={campo}>
              <option value="">Escolha...</option>
              {planos.filter((p) => p.tipo === 'DESPESA').map((p) => <option key={p.nome} value={p.nome}>{p.nome}</option>)}
            </select></label>
        )}
        <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Forma de pagamento</span>
          <select value={formaPg} onChange={(e) => setFormaPg(e.target.value)} className={campo}>
            <option value="">—</option>{formas.map((f) => <option key={f} value={f}>{f}</option>)}
          </select></label>
        {deptos.length > 0 && (
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Departamento</span>
            <select value={departamentoId} onChange={(e) => setDepartamentoId(e.target.value)} className={campo}>
              <option value="">—</option>{deptos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </select></label>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-600">Cancelar</button>
        <Permissao chave="extrato_bancario.conciliacao.lancar" rotulo="Lançar no Livro Caixa — Extrato Bancário" herda="extrato_bancario.create">
          <button disabled={carregando || (temC && !planoReceita) || (temD && !planoDespesa)} onClick={() => onConfirmar({ planoReceita, planoDespesa, formaPg, departamentoId: departamentoId || null })}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
            {carregando && <Loader2 className="h-4 w-4 animate-spin" />} Lançar
          </button>
        </Permissao>
      </div>
    </Modal>
  );
}

/** Conciliação manual: lançamentos de mesmo valor e sentido em até 30 dias, ainda sem par. */
function EscolherLancamentoModal({ churchId, item, carregando, onClose, onEscolher }: { churchId: string; item: Item; carregando: boolean; onClose: () => void; onEscolher: (id: string) => void }) {
  const [lista, setLista] = useState<Array<{ id: string; data_lancamento: string; plano_de_conta: string | null; favorecido: string | null; forma_pg: string | null }> | null>(null);
  useEffect(() => {
    void (async () => {
      const { supabase } = await import('../../lib/supabaseClient');
      const d = new Date(`${item.data}T12:00:00`);
      const f = (x: Date) => x.toISOString().slice(0, 10);
      const de = new Date(d); de.setDate(de.getDate() - 30);
      const ate = new Date(d); ate.setDate(ate.getDate() + 30);
      const { data } = await supabase.from('livro_caixa').select('id, data_lancamento, plano_de_conta, favorecido, forma_pg')
        .eq('church_id', churchId).is('deleted_at', null).eq('valor', item.valor).eq('tipo', item.tipo === 'C' ? 'RECEITA' : 'DESPESA')
        .gte('data_lancamento', f(de)).lte('data_lancamento', f(ate)).order('data_lancamento').limit(50);
      setLista((data || []) as never);
    })();
  }, [churchId, item]);
  return (
    <Modal titulo="Escolher o lançamento deste movimento" onClose={onClose}>
      <p className="mb-3 text-sm">{dataBr(item.data)} · {item.historico} · <b>{brl(item.valor)}</b></p>
      {!lista ? <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
        : lista.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Nenhum lançamento de {brl(item.valor)} em 30 dias. Use &ldquo;Lançar no Livro Caixa&rdquo;.</p>
        : (
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {lista.map((l) => (
              <button key={l.id} disabled={carregando} onClick={() => onEscolher(l.id)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700">
                <span><b>{dataBr(l.data_lancamento)}</b> · {l.plano_de_conta || 'Sem plano'}<span className="block text-xs text-slate-500">{l.favorecido || ''}{l.forma_pg ? ` · ${l.forma_pg}` : ''}</span></span>
                <Link2 className="h-4 w-4 text-sky-600" />
              </button>
            ))}
          </div>
        )}
      <p className="mt-2 text-[11px] text-slate-400">Lançamento que já está ligado a outro movimento é recusado na gravação.</p>
    </Modal>
  );
}
