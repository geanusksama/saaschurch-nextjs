/**
 * Meta Oficial → Modelos, no padrão das listagens (Membros): busca e situação na linha de filtros,
 * tabela com filtro/ordem por coluna e engrenagem, 25 linhas por página (25/50/100/200),
 * seleção múltipla (imprimir e excluir), Imprimir pelo PrintModal. Atualizar sincroniza com a Meta;
 * criar, duplicar e excluir como antes. "Modelos prontos" abre a tabela do kit inicial.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, FileText, Loader2, Plus, Printer, RefreshCw, Search, Smartphone, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../../components/app-ui/shared/ConfirmDialog';
import { CabecalhoFiltro, EngrenagemColunas, AvisoFiltrosColuna, useTabelaColunas, type ColunaTabela } from '../../../components/app-ui/shared/FiltroColunas';
import { PrintModal } from '../../../components/app-ui/shared/PrintModal';
import { printReport, type PrintOrientation } from '../../../lib/printReport';
import ModelosProntos from './ModelosProntos';
import { apiBase } from '../../../lib/apiBase';
import { cabecalhos, lerErro } from '../../../lib/meta/clienteHttp';
import { ROTULO_STATUS, type RascunhoModelo, type VariavelModelo } from '../../../lib/meta/modelos';
import { Permissao, usePode } from '../../../lib/permissoes/Permissao';
import EditorModelo from './EditorModelo';

type Modelo = {
  id: string;
  nome: string;
  categoria: string;
  status: string;
  motivoRecusa: string | null;
  componentes: unknown;
  variaveis: unknown;
  atualizadoEm: string;
};

const BASE = `${apiBase}/meta/whatsapp/modelos`;
const ROTULO_CATEGORIA: Record<string, string> = { MARKETING: 'Marketing', UTILITY: 'Utilidade', AUTHENTICATION: 'Autenticação' };

const COR_STATUS: Record<string, string> = {
  APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
  PENDING: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300',
  REJECTED: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300',
};
const COR_NEUTRA = 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200';

function Selo({ m }: { m: Modelo }) {
  const dicaRecusa = m.status === 'REJECTED' && m.motivoRecusa ? `Motivo: ${m.motivoRecusa}` : undefined;
  return (
    <span
      title={dicaRecusa}
      className={`inline-flex h-[26px] items-center rounded-full border px-2.5 text-xs font-bold ${COR_STATUS[m.status] ?? COR_NEUTRA}`}
    >
      {ROTULO_STATUS[m.status] ?? m.status}
    </span>
  );
}

function dataCurta(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

type Comp = { type?: string; text?: string; buttons?: { text?: string }[] };

/** Reconstrói o rascunho a partir dos componentes e de `variaveis` (posicao 0 = variável do cabeçalho). */
function rascunhoDe(m: Modelo): RascunhoModelo {
  const comps: Comp[] = Array.isArray(m.componentes) ? (m.componentes as Comp[]) : [];
  const achar = (t: string) => comps.find((c) => c?.type === t);
  const vars: VariavelModelo[] = Array.isArray(m.variaveis) ? (m.variaveis as VariavelModelo[]) : [];
  const cab = vars.find((v) => v.posicao === 0);
  const r: RascunhoModelo = {
    nome: `${m.nome}_copia`.slice(0, 512),
    categoria: m.categoria === 'MARKETING' ? 'MARKETING' : 'UTILITY',
    corpo: achar('BODY')?.text ?? '',
    variaveis: vars.filter((v) => v.posicao > 0),
    botoes: (achar('BUTTONS')?.buttons ?? []).map((b) => ({ texto: b.text ?? '' })),
  };
  const h = achar('HEADER')?.text;
  if (h) {
    r.cabecalho = h;
    if (cab) {
      r.tipoCabecalho = cab.tipo;
      r.exemploCabecalho = cab.exemplo;
    }
  }
  const f = achar('FOOTER')?.text;
  if (f) r.rodape = f;
  return r;
}

const botaoSec = 'inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const botaoSecG = 'inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-[1.5px] border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const campoBusca = 'min-h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-900 focus:shadow-[0_0_0_4px_rgba(15,23,42,.08)] dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300';

const TAMANHOS = [25, 50, 100, 200];
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';
const botaoPaginaCls =
  'h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';

export default function Modelos({ irPara }: { irPara: (aba: string) => void }) {
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'sem-permissao' | 'ok'>('carregando');
  const [erro, setErro] = useState('');
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [conectado, setConectado] = useState(true);
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState('');
  const [atualizando, setAtualizando] = useState(false);
  const [editor, setEditor] = useState<{ inicial: RascunhoModelo | null; titulo?: string } | null>(null);
  const [aviso, setAviso] = useState('');
  const [kitAberto, setKitAberto] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [excluirIds, setExcluirIds] = useState<string[] | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(25);
  const [impressaoAberta, setImpressaoAberta] = useState(false);

  const [recarga, setRecarga] = useState(0);
  const carregar = useCallback(() => setRecarga((n) => n + 1), []);

  // Link do Envio em Massa (?aba=modelos&novo=1): abre o editor de modelo já pronto para criar.
  const pode = usePode();
  const abriuNovo = useRef(false);
  useEffect(() => {
    if (abriuNovo.current || estado !== 'ok' || !conectado) return;
    let pedido = false;
    try {
      pedido = new URLSearchParams(window.location.search).get('novo') === '1';
    } catch {
      /* sem URL: não abre sozinho */
    }
    if (!pedido) return;
    abriuNovo.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre uma vez, a partir do link
    if (pode('whatsapp_oficial.modelos.criar')) setEditor({ inicial: null });
  }, [estado, conectado, pode]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const r = await fetch(BASE, { headers: cabecalhos() });
        if (!vivo) return;
        if (r.status === 403) return setEstado('sem-permissao');
        if (!r.ok) {
          const msg = await lerErro(r);
          if (!vivo) return;
          setErro(msg);
          return setEstado('erro');
        }
        const j = (await r.json()) as { modelos?: Modelo[]; conectado?: boolean };
        if (!vivo) return;
        setModelos(j.modelos ?? []);
        setConectado(j.conectado !== false);
        setEstado('ok');
      } catch {
        if (!vivo) return;
        setErro('Não foi possível falar com o servidor.');
        setEstado('erro');
      }
    })();
    return () => {
      vivo = false;
    };
  }, [recarga]);

  const repetir = () => {
    setEstado('carregando');
    carregar();
  };

  const atualizar = async () => {
    setAtualizando(true);
    setAviso('');
    try {
      const r = await fetch(`${BASE}/sincronizar`, { method: 'POST', headers: cabecalhos() });
      if (!r.ok) setAviso(await lerErro(r));
      else carregar();
    } catch {
      setAviso('Não foi possível falar com o servidor.');
    } finally {
      setAtualizando(false);
    }
  };

  const excluir = async () => {
    if (!excluirIds?.length) return;
    setExcluindo(true);
    setAviso('');
    let ok = 0;
    for (const id of excluirIds) {
      try {
        const r = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: cabecalhos() });
        if (r.ok) ok++;
        else toast.error(await lerErro(r));
      } catch {
        toast.error('Não foi possível falar com o servidor.');
      }
    }
    setExcluindo(false);
    setExcluirIds(null);
    setSel((s) => s.filter((id) => !excluirIds.includes(id)));
    if (ok) toast.success(ok === 1 ? 'Modelo excluído.' : `${ok} modelos excluídos.`);
    carregar();
  };

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return modelos.filter((m) => (!q || m.nome.toLowerCase().includes(q)) && (!situacao || m.status === situacao));
  }, [modelos, busca, situacao]);

  const colunas = useMemo<ColunaTabela<Modelo>[]>(() => [
    { id: 'nome', rotulo: 'Nome', fixa: true, campos: [{ id: 'nome', rotulo: 'Nome', valor: (m) => m.nome, listarValores: false }] },
    { id: 'categoria', rotulo: 'Categoria', campos: [{ id: 'categoria', rotulo: 'Categoria', valor: (m) => ROTULO_CATEGORIA[m.categoria] ?? m.categoria }] },
    { id: 'status', rotulo: 'Situação', campos: [{ id: 'status', rotulo: 'Situação', valor: (m) => ROTULO_STATUS[m.status] ?? m.status }] },
    { id: 'atualizadoEm', rotulo: 'Atualizado em', campos: [{ id: 'atualizadoEm', rotulo: 'Atualizado em', tipo: 'data', valor: (m) => m.atualizadoEm, formatar: (v) => dataCurta(String(v ?? '')) }] },
  ], []);
  const tabela = useTabelaColunas<Modelo>({ chave: 'meta-modelos', colunas, linhas: filtrados });
  const linhas = tabela.linhas;
  const paginas = Math.max(1, Math.ceil(linhas.length / tamanho));
  const paginaAtual = Math.min(pagina, paginas);
  const daPagina = linhas.slice((paginaAtual - 1) * tamanho, paginaAtual * tamanho);
  const todasMarcadas = daPagina.length > 0 && daPagina.every((m) => sel.includes(m.id));

  const imprimir = (orientacao: PrintOrientation, ordem: string, colsEscolhidas: string[], grupo?: boolean | string) => {
    setImpressaoAberta(false);
    let lista = sel.length ? linhas.filter((m) => sel.includes(m.id)) : linhas;
    const textos = (m: Modelo): Record<string, string> => ({
      nome: m.nome,
      categoria: ROTULO_CATEGORIA[m.categoria] ?? m.categoria,
      status: ROTULO_STATUS[m.status] ?? m.status,
      atualizadoEm: dataCurta(m.atualizadoEm),
    });
    if (ordem) lista = [...lista].sort((a, b) => textos(a)[ordem].localeCompare(textos(b)[ordem], 'pt-BR', { numeric: true, sensitivity: 'base' }));
    if (!lista.length) { toast.error('Nada para imprimir com estes filtros.'); return; }
    const grupoCol = typeof grupo === 'string' && grupo ? colunas.find((c) => c.id === grupo) : undefined;
    printReport({
      title: 'Modelos de mensagem — WhatsApp Oficial',
      subtitle: `${lista.length} ${lista.length === 1 ? 'modelo' : 'modelos'}`,
      orientation: orientacao,
      columns: colunas.filter((c) => colsEscolhidas.includes(c.id)).map((c) => ({ key: c.id, label: c.rotulo })),
      rows: lista.map(textos),
      groupByKey: grupoCol?.id,
      groupByLabel: grupoCol?.rotulo,
    });
  };

  if (estado === 'carregando') {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <Loader2 className="size-4 animate-spin" /> Carregando…
      </div>
    );
  }
  if (estado === 'sem-permissao') return <p className="text-sm text-slate-500">Você não tem permissão para ver os modelos.</p>;
  if (estado === 'erro') {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm text-red-700 dark:text-red-300">{erro}</p>
        <button type="button" className={botaoSec} onClick={repetir}>
          <RefreshCw className="size-3.5" /> Repetir
        </button>
      </div>
    );
  }
  if (!conectado) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-[18px] border border-[#e8ecf1] bg-white px-6 py-14 text-center md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
        <span className="mb-2 grid size-12 place-items-center rounded-2xl bg-[#f1f5f9] text-slate-500 dark:bg-slate-700 dark:text-slate-300"><Smartphone className="size-6" strokeWidth={1.8} /></span>
        <p className="text-base font-bold">Nenhum número conectado</p>
        <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">Conecte o número do WhatsApp Oficial para criar e acompanhar os modelos de mensagem.</p>
        <button type="button" onClick={() => irPara('conexao')} className="mt-3 inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
          <Smartphone className="size-4" /> Conectar o número
        </button>
      </div>
    );
  }

  const acoes = (m: Modelo) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Permissao chave="whatsapp_oficial.modelos.criar" rotulo="Criar modelo de mensagem" herda="whatsapp_oficial.modelos.view">
        <button type="button" className={botaoSec} onClick={() => setEditor({ inicial: rascunhoDe(m) })}>
          <Copy className="size-3.5" /> Duplicar
        </button>
      </Permissao>
      <Permissao chave="whatsapp_oficial.modelos.excluir" rotulo="Excluir modelo de mensagem" herda="whatsapp_oficial.modelos.view">
        <button type="button" className={`${botaoSec} !border-red-200 !text-red-600 hover:!bg-red-50 dark:!border-red-900 dark:!text-red-400 dark:hover:!bg-red-950/40`} onClick={() => setExcluirIds([m.id])}>
          <Trash2 className="size-3.5" /> Excluir
        </button>
      </Permissao>
    </div>
  );

  const visiveis = colunas.filter((c) => c.fixa || tabela.visivel(c.id));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-stretch gap-2 md:gap-3">
        <div className="relative min-w-0 flex-[1_1_300px]">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[19px] w-[19px] -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Buscar modelo por nome"
            value={busca}
            onChange={(e) => { setBusca(e.target.value); setPagina(1); }}
            placeholder="Buscar por nome"
            className={`${campoBusca} pl-12 pr-3.5`}
          />
        </div>
        <select
          aria-label="Filtrar por situação"
          value={situacao}
          onChange={(e) => { setSituacao(e.target.value); setPagina(1); }}
          className={`${campoBusca} !w-auto px-3.5`}
        >
          <option value="">Todas as situações</option>
          {Object.entries(ROTULO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" className={botaoSecG} onClick={() => void atualizar()} disabled={atualizando}>
          <RefreshCw className={`h-[19px] w-[19px] ${atualizando ? 'animate-spin' : ''}`} /> {atualizando ? 'Atualizando…' : 'Atualizar'}
        </button>
        <Permissao chave="whatsapp_oficial.modelos.imprimir" rotulo="Imprimir modelos" herda="whatsapp_oficial.modelos.view">
          <button type="button" className={botaoSecG} onClick={() => setImpressaoAberta(true)} disabled={!linhas.length}>
            <Printer className="h-[19px] w-[19px]" /> Imprimir
          </button>
        </Permissao>
        <Permissao chave="whatsapp_oficial.modelos.kit_inicial" rotulo="Modelos prontos (kit inicial)" herda="whatsapp_oficial.modelos.criar">
          <button type="button" className={botaoSecG} onClick={() => setKitAberto((v) => !v)} aria-expanded={kitAberto}>
            <Sparkles className="h-[19px] w-[19px]" /> Modelos prontos
          </button>
        </Permissao>
        <Permissao chave="whatsapp_oficial.modelos.criar" rotulo="Criar modelo de mensagem" herda="whatsapp_oficial.modelos.view">
          <button
            type="button"
            onClick={() => setEditor({ inicial: null })}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-slate-900 px-[18px] text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-[19px] w-[19px]" strokeWidth={2.2} /> Novo modelo
          </button>
        </Permissao>
      </div>

      {aviso && <p role="alert" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm text-red-700 dark:text-red-300">{aviso}</p>}

      {kitAberto && (
        <ModelosProntos
          base={BASE}
          nomesExistentes={modelos.map((m) => m.nome)}
          conectado={conectado}
          onRevisar={(r, titulo) => setEditor({ inicial: r, titulo })}
          onEnviados={carregar}
          onFechar={() => setKitAberto(false)}
        />
      )}

      {sel.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e8ecf1] bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800">
          <span className="font-bold">{sel.length} {sel.length === 1 ? 'selecionado' : 'selecionados'}</span>
          <div className="flex-1" />
          <Permissao chave="whatsapp_oficial.modelos.excluir" rotulo="Excluir modelo de mensagem" herda="whatsapp_oficial.modelos.view">
            <button type="button" onClick={() => setExcluirIds(sel)} className="flex h-10 items-center gap-2 rounded-[10px] bg-red-600 px-3.5 text-sm font-semibold text-white hover:bg-red-700">
              <Trash2 className="size-4" /> Excluir selecionados
            </button>
          </Permissao>
          <button type="button" onClick={() => setSel([])} className="h-10 px-2 text-sm font-semibold text-slate-500 hover:underline">Limpar seleção</button>
        </div>
      )}

      <AvisoFiltrosColuna tabela={tabela} total={filtrados.length} filtradas={linhas.length} />

      <section className="overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-slate-900" title="Selecionar a página" checked={todasMarcadas} disabled={!daPagina.length}
                    onChange={(e) => setSel((s) => (e.target.checked ? [...new Set([...s, ...daPagina.map((m) => m.id)])] : s.filter((id) => !daPagina.some((m) => m.id === id))))} />
                </th>
                {visiveis.map((c) => <th key={c.id} className={thCls}><CabecalhoFiltro tabela={tabela} colunaId={c.id} /></th>)}
                <th className="px-4 py-3 text-right"><EngrenagemColunas tabela={tabela} /></th>
              </tr>
            </thead>
            <tbody>
              {daPagina.length === 0 ? (
                <tr><td colSpan={visiveis.length + 2} className="px-6 py-14 text-center">
                  <span className="mx-auto mb-2 grid size-12 place-items-center rounded-2xl bg-[#f1f5f9] text-slate-500 dark:bg-slate-700 dark:text-slate-300"><FileText className="size-6" strokeWidth={1.8} /></span>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {modelos.length === 0 ? 'Nenhum modelo ainda. Crie um, use Modelos prontos ou Atualizar para trazer os da Meta.' : 'Nenhum modelo com esse filtro.'}
                  </span>
                </td></tr>
              ) : daPagina.map((m) => (
                <tr key={m.id} className="border-t border-[#f1f5f9] align-top transition-colors first:border-t-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
                  <td className="w-10 px-4 py-3.5">
                    <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={sel.includes(m.id)}
                      onChange={(e) => setSel((s) => (e.target.checked ? [...s, m.id] : s.filter((x) => x !== m.id)))} />
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[13px] font-bold text-slate-900 dark:text-slate-100 break-all">{m.nome}</td>
                  {tabela.visivel('categoria') && <td className="px-4 py-3.5 text-[13px] text-slate-700 dark:text-slate-300">{ROTULO_CATEGORIA[m.categoria] ?? m.categoria}</td>}
                  {tabela.visivel('status') && (
                    <td className="px-4 py-3.5">
                      <Selo m={m} />
                      {m.status === 'REJECTED' && m.motivoRecusa && <p className="mt-1 text-xs text-slate-500">{m.motivoRecusa}</p>}
                    </td>
                  )}
                  {tabela.visivel('atualizadoEm') && <td className="px-4 py-3.5 text-[13px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{dataCurta(m.atualizadoEm)}</td>}
                  <td className="px-4 py-3.5">{acoes(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <span>
            {linhas.length} {linhas.length === 1 ? 'modelo' : 'modelos'} · página {paginaAtual} de {paginas}
            {daPagina.length > 0 ? ` · exibindo ${(paginaAtual - 1) * tamanho + 1} a ${(paginaAtual - 1) * tamanho + daPagina.length}` : ''}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="hidden sm:inline">Linhas por página</span>
              <span className="relative">
                <select value={tamanho} onChange={(e) => { setPagina(1); setTamanho(Number(e.target.value)); }} title="Linhas por página"
                  className="h-[34px] appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-semibold text-slate-700 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                  {TAMANHOS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </span>
            </label>
            <button type="button" disabled={paginaAtual <= 1} onClick={() => setPagina(paginaAtual - 1)} className={botaoPaginaCls}>Anterior</button>
            <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">{paginaAtual}</span>
            <span className="text-[13px]">de {paginas}</span>
            <button type="button" disabled={paginaAtual >= paginas} onClick={() => setPagina(paginaAtual + 1)} className={botaoPaginaCls}>Próxima</button>
          </div>
        </div>
      </section>

      {impressaoAberta && (
        <PrintModal
          open
          onClose={() => setImpressaoAberta(false)}
          onPrint={imprimir}
          sortOptions={[{ value: '', label: 'Como está na tela' }, ...colunas.map((c) => ({ value: c.id, label: c.rotulo }))]}
          columnOptions={colunas.map((c) => ({ value: c.id, label: c.rotulo, defaultChecked: c.fixa || tabela.visivel(c.id) }))}
          groupOptions={[{ value: 'categoria', label: 'Categoria' }, { value: 'status', label: 'Situação' }]}
          defaultOrientation="portrait"
        />
      )}

      <ConfirmDialog
        open={!!excluirIds}
        variant="danger"
        loading={excluindo}
        title={excluirIds && excluirIds.length > 1 ? `Excluir ${excluirIds.length} modelos?` : 'Excluir modelo?'}
        message="O modelo é excluído também na Meta. Não dá para desfazer; envios que usam o modelo deixam de funcionar."
        confirmLabel="Excluir"
        onConfirm={() => void excluir()}
        onCancel={() => setExcluirIds(null)}
      />

      {editor && (
        <EditorModelo
          inicial={editor.inicial}
          tituloJanela={editor.titulo}
          onFechar={() => setEditor(null)}
          onCriado={() => {
            setEditor(null);
            carregar();
          }}
        />
      )}
    </div>
  );
}
