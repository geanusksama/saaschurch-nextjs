/**
 * Menu Mobile › Contas do app, no padrão das telas de consulta (Membros,
 * Quero ser Membro): abas por situação do acesso, filtros que só valem ao
 * clicar em Buscar, tabela paginada com multisseleção e impressão.
 *
 * "Solicitações novas" abre já listando as contas aguardando; Aprovadas e
 * Recusadas abrem vazias. A gravação (aprovar/recusar) é a mesma rota de
 * sempre: POST perfis/acao.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Lock, Printer, Search, Smartphone, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { usePermissions } from '../../lib/usePermissions';
import { PrintModal } from '../../components/app-ui/shared/PrintModal';
import { AvisoDefinaFiltros, BotaoBuscar } from '../../components/app-ui/BotaoBuscar';
import { printReport, type PrintOrientation } from '../../lib/printReport';
import { usePode } from '../../lib/permissoes/Permissao';
import { api, perfilAtual, type Pagina } from './api';
// Mesma chave de Imprimir do MobileRecurso: sem ela aparece com cadeado e só avisa.
import { PERM_IMPRIMIR } from './MobileRecurso';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

type AbaChave = 'PENDENTE' | 'APROVADO' | 'RECUSADO';
const ABAS: { chave: AbaChave; rotulo: string }[] = [
  { chave: 'PENDENTE', rotulo: 'Solicitações novas' },
  { chave: 'APROVADO', rotulo: 'Aprovadas' },
  { chave: 'RECUSADO', rotulo: 'Recusadas' },
];

const TAMANHOS = [25, 50, 100, 200];
const SITUACOES: [string, string][] = [['MEMBRO', 'Membro vinculado'], ['VISITANTE', 'Visitante'], ['EXCLUIDA', 'Conta excluída']];
const ROTULO_SITUACAO = Object.fromEntries(SITUACOES);
const ROTULO_ACESSO: Record<string, string> = { PENDENTE: 'Aguardando', APROVADO: 'Aprovado', RECUSADO: 'Recusado' };

/** Retrato dos filtros no clique em Buscar. */
interface Retrato { q: string; situacao: string; de: string; ate: string }
const RETRATO_VAZIO: Retrato = { q: '', situacao: '', de: '', ate: '' };

const campoCls =
  'h-[46px] rounded-2xl border-[1.5px] border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300';

function dataHoraBr(v: unknown): string {
  if (!v) return '—';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function consultaDe(aba: AbaChave, r: Retrato, pagina: number, tamanho: number): string {
  const p = new URLSearchParams();
  p.set('f_acesso', aba);
  p.set('pagina', String(pagina));
  p.set('pageSize', String(tamanho));
  if (r.q) p.set('q', r.q);
  if (r.situacao) p.set('f_situacao', r.situacao);
  if (r.de) p.set('de', r.de);
  if (r.ate) p.set('ate', r.ate);
  return `perfis?${p}`;
}

export default function ContasApp() {
  const { canView } = usePermissions(perfilAtual());
  const [aba, setAba] = useState<AbaChave>('PENDENTE');
  const [novas, setNovas] = useState<number | null>(null);

  // N = total de PENDENTES, independente da aba aberta.
  const contarNovas = useCallback(() => {
    api<Pagina<Row>>(consultaDe('PENDENTE', RETRATO_VAZIO, 1, 25))
      .then((d) => setNovas(d.total))
      .catch(() => {});
  }, []);
  useEffect(() => { contarNovas(); }, [contarNovas]);

  if (!canView('mobile_membros')) {
    return <div className="p-6 text-sm text-slate-500">Sem acesso a contas do app.</div>;
  }

  return (
    <div className="p-6 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-purple-600 flex items-center justify-center flex-shrink-0">
          <Smartphone className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Contas do app</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Quem criou conta no app e aguarda a sua decisão.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 mb-4 border-b border-slate-200 dark:border-slate-700">
        {ABAS.map((a) => (
          <button key={a.chave} type="button" onClick={() => setAba(a.chave)}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              aba === a.chave ? 'border-purple-600 text-purple-700 dark:text-purple-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}>
            {a.rotulo}{a.chave === 'PENDENTE' && novas !== null ? ` (${novas})` : ''}
          </button>
        ))}
      </div>

      <AbaContas key={aba} aba={aba} onMudou={contarNovas} />
    </div>
  );
}

function AbaContas({ aba, onMudou }: { aba: AbaChave; onMudou: () => void }) {
  const { canEdit } = usePermissions(perfilAtual());
  const podeImprimir = usePode()(PERM_IMPRIMIR);
  const podeAgir = canEdit('mobile_membros');
  const mostraAcesso = aba !== 'PENDENTE';

  // Campos vivos: não consultam nada sozinhos.
  const [q, setQ] = useState('');
  const [situacao, setSituacao] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  // Retrato: o que a tabela realmente consulta. Solicitações novas já abre preenchido.
  const [retrato, setRetrato] = useState<Retrato | null>(aba === 'PENDENTE' ? RETRATO_VAZIO : null);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(25);
  const [versao, setVersao] = useState(0);
  const [dados, setDados] = useState<Pagina<Row>>({ linhas: [], total: 0, pagina: 1, pageSize: 25 });
  const [respondida, setRespondida] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [acaoPendente, setAcaoPendente] = useState<'recusar' | null>(null);
  const [motivo, setMotivo] = useState('');
  const [aplicando, setAplicando] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const [impressaoAberta, setImpressaoAberta] = useState(false);

  const consulta = useMemo(
    () => (retrato ? `${consultaDe(aba, retrato, pagina, tamanho)}#${versao}` : null),
    [aba, retrato, pagina, tamanho, versao],
  );
  const carregando = consulta !== null && respondida !== consulta;

  useEffect(() => {
    if (!consulta) return;
    let vivo = true;
    api<Pagina<Row>>(consulta.split('#')[0])
      .then((d) => { if (vivo) { setDados(d); setErro(null); } })
      .catch((e) => { if (vivo) setErro((e as Error).message); })
      .finally(() => { if (vivo) setRespondida(consulta); });
    return () => { vivo = false; };
  }, [consulta]);

  const buscar = () => {
    setPagina(1);
    setSel([]);
    setRetrato({ q: q.trim(), situacao, de, ate });
    setVersao((v) => v + 1);
  };
  const limpar = () => { setQ(''); setSituacao(''); setDe(''); setAte(''); };

  const linhas = retrato ? dados.linhas : [];
  const paginas = Math.max(1, Math.ceil(dados.total / dados.pageSize));
  const marcadas = linhas.filter((r) => sel.includes(r.id as string)).map((r) => r.id as string);
  const todasMarcadas = linhas.length > 0 && marcadas.length === linhas.length;

  const aplicar = async (acao: 'aprovar' | 'recusar') => {
    setAplicando(true);
    try {
      const r = await api<{ atualizadas: number }>('perfis/acao', { method: 'POST', body: { acao, ids: marcadas, motivo: acao === 'recusar' ? motivo : undefined } });
      toast.success(`${r.atualizadas} ${r.atualizadas === 1 ? 'conta atualizada' : 'contas atualizadas'}.`);
      setAcaoPendente(null);
      setMotivo('');
      setSel([]);
      setVersao((v) => v + 1); // recarrega a aba com o mesmo retrato
      onMudou(); // atualiza o N da aba
      window.dispatchEvent(new Event('mobile-contas-mudou')); // selo do menu
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAplicando(false);
    }
  };

  const pedir = (acao: 'aprovar' | 'recusar') => {
    if (!podeAgir) { toast.error(`Sem permissão para ${acao} contas do app.`); return; }
    if (acao === 'recusar') { setMotivo(''); setAcaoPendente('recusar'); } else void aplicar('aprovar');
  };

  const colunasImp = [
    { value: 'nome', label: 'Nome' },
    { value: 'email', label: 'E-mail' },
    { value: 'igreja', label: 'Igreja' },
    { value: 'situacao', label: 'Situação' },
    { value: 'criadoEm', label: 'Criada em' },
    ...(mostraAcesso ? [{ value: 'acesso', label: 'Acesso' }] : []),
  ];

  const textoLinha = (r: Row): Record<string, string> => ({
    nome: `${r.nome ?? ''}${r.usuarioSistema ? ' (Usuário do sistema)' : ''}`,
    email: r.email ?? '',
    igreja: r.igreja ?? '',
    situacao: ROTULO_SITUACAO[r.situacao] ?? '',
    criadoEm: dataHoraBr(r.criadoEm),
    acesso: `${ROTULO_ACESSO[r.acesso] ?? ''}${r.acessoMotivo ? ` — ${r.acessoMotivo}` : ''}`,
  });

  // Imprimir: todas as páginas da consulta atual (até 200 por vez), com o mesmo retrato.
  const imprimir = async (orientacao: PrintOrientation, ordem: string, colsEscolhidas: string[]) => {
    if (!retrato) return;
    setImpressaoAberta(false);
    setImprimindo(true);
    try {
      const todas: Row[] = [];
      for (let pg = 1; pg <= 100; pg++) {
        const d = await api<Pagina<Row>>(consultaDe(aba, retrato, pg, 200));
        todas.push(...d.linhas);
        if (!d.linhas.length || pg * d.pageSize >= d.total) break;
      }
      const rows = todas.map(textoLinha);
      if (ordem) rows.sort((a, b) => (a[ordem] ?? '').localeCompare(b[ordem] ?? '', 'pt-BR', { numeric: true, sensitivity: 'base' }));
      if (!rows.length) { toast.error('Nada para imprimir com estes filtros.'); return; }
      printReport({
        title: `Contas do app — ${ABAS.find((a) => a.chave === aba)!.rotulo}`,
        subtitle: `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`,
        orientation: orientacao,
        columns: colunasImp.filter((c) => colsEscolhidas.includes(c.value)).map((c) => ({ key: c.value, label: c.label })),
        rows,
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImprimindo(false);
    }
  };

  const colunas = 5 + (mostraAcesso ? 1 : 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative min-w-[220px] flex-[1_1_280px]">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou e-mail..."
            onKeyDown={(e) => { if (e.key === 'Enter') buscar(); }}
            className={`${campoCls} w-full pl-11`} />
        </div>
        <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className={campoCls} title="Situação">
          <option value="">Situação: todas</option>
          {SITUACOES.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
        <div className="flex items-center gap-1 text-xs text-slate-500">
          <span>De</span>
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={campoCls} />
          <span>até</span>
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={campoCls} />
        </div>
        {(q || situacao || de || ate) && (
          <button type="button" onClick={limpar} className="h-9 px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap">
            Limpar filtros
          </button>
        )}
        <BotaoBuscar onClick={buscar} buscando={carregando} />
        <div className="flex-1" />
        <button type="button" data-sem-permissao="bloqueado por usePode(PERM_IMPRIMIR): sem a chave aparece com cadeado e avisa" aria-disabled={!podeImprimir} disabled={imprimindo || !retrato || dados.total === 0}
          title={podeImprimir ? 'Imprimir' : 'Sem permissão para imprimir'}
          onClick={() => { if (!podeImprimir) { toast.error('Sem permissão para imprimir.'); return; } setImpressaoAberta(true); }}
          className={`flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-600 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap ${!podeImprimir ? 'opacity-50 cursor-not-allowed' : ''}`}>
          {imprimindo ? <Loader2 className="w-4 h-4 animate-spin" /> : !podeImprimir ? <Lock className="w-4 h-4" /> : <Printer className="w-4 h-4" />} Imprimir
        </button>
      </div>

      {erro && (
        <div className="flex items-center gap-2 px-4 py-3 mb-3 rounded-lg bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 text-sm">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {erro}
        </div>
      )}

      {marcadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 mb-3 rounded-lg bg-purple-50 dark:bg-purple-900/20 text-sm">
          <span className="font-semibold text-purple-800 dark:text-purple-200">{marcadas.length} {marcadas.length === 1 ? 'selecionada' : 'selecionadas'}</span>
          <div className="flex-1" />
          {(['aprovar', 'recusar'] as const).map((a) => (
            <button key={a} type="button" data-sem-permissao="bloqueado por canEdit(mobile_membros): sem permissão aparece com cadeado e avisa" disabled={aplicando} aria-disabled={!podeAgir} onClick={() => pedir(a)}
              className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-white text-xs font-semibold disabled:opacity-60 ${!podeAgir ? 'opacity-50 cursor-not-allowed ' : ''}${a === 'recusar' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
              {!podeAgir ? <Lock className="w-4 h-4" /> : a === 'recusar' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              {a === 'aprovar' ? 'Aprovar' : 'Recusar'}
            </button>
          ))}
          <button type="button" onClick={() => setSel([])} className="h-8 px-2 text-xs font-semibold text-slate-500 hover:underline">Limpar seleção</button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
        {!retrato ? (
          <AvisoDefinaFiltros />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/40 text-xs text-slate-500">
              <tr>
                <th className="w-9 px-3 py-2">
                  <input type="checkbox" className="w-4 h-4 accent-purple-600" title="Selecionar a página" checked={todasMarcadas}
                    onChange={(e) => setSel(e.target.checked ? linhas.map((r) => r.id as string) : [])} />
                </th>
                <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">Nome</th>
                <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">E-mail</th>
                <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">Igreja</th>
                <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">Situação</th>
                <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">Criada em</th>
                {mostraAcesso && <th className="text-left font-semibold px-3 py-2 whitespace-nowrap">Acesso</th>}
              </tr>
            </thead>
            <tbody>
              {carregando && linhas.length === 0 ? (
                <tr><td colSpan={colunas + 1} className="px-3 py-6 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline" /></td></tr>
              ) : linhas.length === 0 ? (
                <tr><td colSpan={colunas + 1} className="px-3 py-6 text-center text-slate-400">Nenhuma conta nesta situação.</td></tr>
              ) : linhas.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 dark:border-slate-700 hover:bg-purple-50/50 dark:hover:bg-slate-700/40 align-top">
                  <td className="w-9 px-3 py-2">
                    <input type="checkbox" className="w-4 h-4 accent-purple-600" checked={sel.includes(r.id as string)}
                      onChange={(e) => setSel((s) => (e.target.checked ? [...s, r.id as string] : s.filter((x) => x !== r.id)))} />
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-medium">{r.nome || '—'}</span>
                    {r.usuarioSistema && (
                      <span className="ml-2 inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 whitespace-nowrap">Usuário do sistema</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{r.email || <span className="text-slate-400">—</span>}</td>
                  <td className="px-3 py-2">{r.igreja || <span className="text-slate-400">—</span>}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{ROTULO_SITUACAO[r.situacao] ?? '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{dataHoraBr(r.criadoEm)}</td>
                  {mostraAcesso && (
                    <td className="px-3 py-2">
                      <span className="font-semibold">{ROTULO_ACESSO[r.acesso] ?? '—'}</span>
                      {r.acessoMotivo && <span className="block text-xs text-slate-500">{r.acessoMotivo}</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {retrato && (
        <div className="flex flex-wrap items-center justify-end gap-2 mt-3 text-sm text-slate-500">
          <span>{dados.total} {dados.total === 1 ? 'registro' : 'registros'} · página {Math.min(pagina, paginas)} de {paginas}</span>
          <select value={tamanho} onChange={(e) => { setPagina(1); setSel([]); setTamanho(Number(e.target.value)); }}
            className="h-9 px-2.5 border border-slate-200 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-700" title="Linhas por página">
            {TAMANHOS.map((n) => <option key={n} value={n}>{n} por página</option>)}
          </select>
          <button type="button" disabled={pagina <= 1} onClick={() => { setSel([]); setPagina((p) => p - 1); }} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-600 disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" disabled={pagina >= paginas} onClick={() => { setSel([]); setPagina((p) => p + 1); }} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-600 disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
        </div>
      )}

      {impressaoAberta && (
        <PrintModal
          open
          onClose={() => setImpressaoAberta(false)}
          onPrint={(o, ord, cs) => void imprimir(o, ord, cs)}
          sortOptions={[{ value: '', label: 'Como está na tela' }, ...colunasImp.map((c) => ({ value: c.value, label: c.label }))]}
          columnOptions={colunasImp.map((c) => ({ ...c, defaultChecked: true }))}
          defaultOrientation="landscape"
        />
      )}

      {acaoPendente && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={() => !aplicando && setAcaoPendente(null)}>
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-800 p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 dark:text-white">Recusar {marcadas.length} {marcadas.length === 1 ? 'conta' : 'contas'}</h3>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Motivo (obrigatório)
              <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus
                className="mt-1 w-full px-3 py-2 border border-slate-200 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAcaoPendente(null)} disabled={aplicando} className="h-9 px-3 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Cancelar</button>
              <button type="button" data-sem-permissao="confirmação do modal; quem abre já passou pelo botão Recusar bloqueado" onClick={() => void aplicar('recusar')} disabled={aplicando || !motivo.trim()}
                className="flex items-center gap-2 h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold">
                {aplicando && <Loader2 className="w-4 h-4 animate-spin" />} Recusar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
