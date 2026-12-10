/**
 * Lista + formulário genéricos de um recurso do App Igreja v3.
 *
 * Tudo que aparece aqui vem de src/lib/mobile/definicoes.ts: colunas da
 * tabela (`lista`), campos do formulário, o que é só leitura, filtro e busca.
 * Para mudar o que o painel mostra de um recurso, mude a definição — esta
 * tela não conhece nenhum recurso pelo nome.
 *
 * Registros-filhos (ingressos de um evento, cores e fotos de um produto,
 * alunos de uma turma) aparecem dentro do formulário do pai, com esta mesma
 * tela em modo compacto.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { AlertTriangle, CheckCircle2, ChevronDown, FilterX, ImagePlus, Info, Loader2, Plus, Lock, Printer, Search, SlidersHorizontal, Trash2, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../components/app-ui/shared/ConfirmDialog';
import { usePermissions } from '../../lib/usePermissions';
import { CabecalhoFiltro, EngrenagemColunas, AvisoFiltrosColuna, useTabelaColunas, type ColunaTabela } from '../../components/app-ui/shared/FiltroColunas';
import { PrintModal } from '../../components/app-ui/shared/PrintModal';
import { printReport, type PrintOrientation } from '../../lib/printReport';
import { RECURSOS, type AcaoDef, type CampoDef, type RecursoDef } from '../../lib/mobile/definicoes';
import { api, enviarImagem, perfilAtual, type Pagina } from './api';
import { JogoEditor } from './JogoEditor';
import { PreviaConvite } from './PreviaConvite';
import { Permissao, usePode } from '../../lib/permissoes/Permissao';
import { definirPermissao } from '../../lib/permissoes/definir';

/** Imprimir aparece sempre; sem a chave fica bloqueado (cadeado) e só avisa. Herda o "Ver" da tela. */
export const PERM_IMPRIMIR = definirPermissao({ chave: 'tela_mobile_recursos.mobile_recurso.imprimir', rotulo: 'Imprimir — Mobile Recurso', herda: 'tela_mobile_recursos.view' });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const inputCls =
  'w-full px-3 py-2 border-[1.5px] border-slate-200 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-white outline-none focus:border-slate-900 dark:focus:border-slate-300';

/** Visual das telas de consulta (Contas do app, Membros): botões de página e cabeçalho da tabela. */
const botaoPaginaCls =
  'h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';

/** Primeiro e último dia do mês corrente (AAAA-MM-DD, fuso do navegador). */
function mesCorrente(): [string, string] {
  const hoje = new Date();
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return [f(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), f(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0))];
}

// ── formatação ─────────────────────────────────────────────────────────────
const brl = (v: unknown) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v ?? 0));

function dataBr(v: unknown, comHora: boolean): string {
  if (!v) return '—';
  const s = String(v);
  if (!comHora) {
    const [a, m, d] = s.slice(0, 10).split('-');
    return d ? `${d}/${m}/${a}` : s;
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? s : dt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** ISO → valor do <input type="datetime-local"> no fuso do navegador. */
function paraLocal(v: unknown): string {
  if (!v) return '';
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Tamanhos de página do padrão do sistema (o servidor aceita os mesmos em ?pageSize=). */
const TAMANHOS = [25, 50, 100, 200];

/** Texto puro de uma célula: base do filtro por coluna, da ordenação e da impressão. */
function textoCampo(c: CampoDef, v: unknown, r?: Row): string {
  if (c.tipo === 'ministerio') return String(r?.[`${c.col}Rotulo`] ?? '');
  if (v === null || v === undefined || v === '') return '';
  switch (c.tipo) {
    case 'bool': return v ? 'Sim' : 'Não';
    case 'dinheiro': return brl(v);
    case 'data': return dataBr(v, false);
    case 'dataHora': return dataBr(v, true);
    case 'opcoes': return rotuloOpcao(c, v);
    case 'tags': return Array.isArray(v) ? v.join(', ') : String(v);
    case 'imagem': case 'json': case 'jogo': return '';
    default: return String(v);
  }
}

/** Valor bruto usado para filtrar e ordenar a coluna (número, data AAAA-MM-DD ou texto). */
function valorCampo(c: CampoDef, r: Row): string | number | null {
  const v = r[c.col];
  if (c.tipo === 'numero' || c.tipo === 'dinheiro') return v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v);
  if (c.tipo === 'data' || c.tipo === 'dataHora') return v ? String(v).slice(0, 10) : null;
  const t = textoCampo(c, v, r);
  return t === '' ? null : t;
}

function rotuloOpcao(c: CampoDef, v: unknown): string {
  return c.opcoes?.find(([k]) => k === String(v))?.[1] ?? (v == null ? '—' : String(v));
}

function celula(c: CampoDef, v: unknown, r?: Row) {
  if (c.tipo === 'ministerio') v = r?.[`${c.col}Rotulo`] ?? (v ? '…' : null);
  if (v === null || v === undefined || v === '') return <span className="text-slate-400">—</span>;
  switch (c.tipo) {
    case 'bool':
      return v ? (
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Sim</span>
      ) : (
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300">Não</span>
      );
    case 'dinheiro': return brl(v);
    case 'data': return dataBr(v, false);
    case 'dataHora': return dataBr(v, true);
    case 'opcoes': return rotuloOpcao(c, v);
    case 'imagem': return <img src={String(v)} alt="" className="w-12 h-12 rounded-lg object-cover bg-slate-100" />;
    case 'cor': return <span className="inline-flex items-center gap-2"><span className="w-4 h-4 rounded border" style={{ background: String(v) }} />{String(v)}</span>;
    case 'tags': return (v as string[]).join(', ');
    case 'json': case 'jogo': return <span className="text-slate-400">—</span>;
    default: {
      const s = String(v);
      return <span className="whitespace-pre-line">{s.length > 90 ? `${s.slice(0, 90)}…` : s}</span>;
    }
  }
}

// ── opções de igreja/relação (carregadas uma vez por tela) ──────────────────
let igrejasCache: Promise<{ id: string; nome: string }[]> | null = null;
function igrejasDoCampo() {
  igrejasCache ??= api<{ id: string; nome: string }[]>('igrejas').catch((e) => {
    igrejasCache = null;
    throw e;
  });
  return igrejasCache;
}

function useOpcoesRelacao(c: CampoDef, paiId: string | null) {
  const [opcoes, setOpcoes] = useState<[string, string][]>([]);
  useEffect(() => {
    let vivo = true;
    if (c.tipo === 'igreja') {
      igrejasDoCampo().then((l) => vivo && setOpcoes(l.map((i) => [i.id, i.nome]))).catch(() => {});
    } else if (c.tipo === 'ministerio') {
      api<{ id: string; nome: string }[]>('ministerios').then((l) => vivo && setOpcoes(l.map((i) => [i.id, i.nome]))).catch(() => {});
    } else if (c.tipo === 'categoria' && c.categoria) {
      // só as ativas; a atual (mesmo desativada) entra pelo Campo
      api<Pagina<Row>>(`categorias-${c.categoria === 'EVENTO' ? 'evento' : 'produto'}?tudo=1&f_ativo=true`)
        .then((p) => vivo && setOpcoes(p.linhas.map((r) => [r.nome, r.nome])))
        .catch(() => {});
    } else if (c.tipo === 'relacao' && c.relacao) {
      const def = RECURSOS[c.relacao];
      const rotulo = def.campos.find((x) => x.lista)?.col ?? 'id';
      const extra = def.pai ? (paiId ? `&pai=${paiId}` : null) : '';
      if (extra === null) return;
      api<Pagina<Row>>(`${c.relacao}?tudo=1${extra}`)
        .then((p) => vivo && setOpcoes(p.linhas.map((r) => [r.id, `${r[rotulo] ?? r.id}${r.numero && rotulo !== 'numero' ? ` (${r.numero})` : ''}`])))
        .catch(() => {});
    }
    return () => { vivo = false; };
  }, [c, paiId]);
  return opcoes;
}

/**
 * Conta do app do campo. Abre com a lista dos pastores e ministros que têm
 * conta no app (escolher clicando); digitar filtra por nome ou ROL.
 */
type PerfilOpcao = { id: string; nome: string; igreja: string | null; rol: number | null; titulo: string | null };
function rotuloPerfil(p: PerfilOpcao) {
  return [p.titulo ? `${p.titulo.charAt(0)}${p.titulo.slice(1).toLowerCase()} ${p.nome}` : p.nome, p.rol ? `ROL ${p.rol}` : null, p.igreja].filter(Boolean).join(' · ');
}
function BuscaPerfil({ valor, rotuloAtual, onChange, desab }: { valor: unknown; rotuloAtual?: string | null; onChange: (v: unknown) => void; desab: boolean }) {
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<PerfilOpcao[] | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(rotuloAtual ?? null);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      api<Pagina<PerfilOpcao>>(`pao-autores?buscarPerfil=${encodeURIComponent(q.trim())}`)
        .then((p) => vivo && setLista(p.linhas))
        .catch(() => vivo && setLista([]));
    }, q ? 300 : 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);
  if (valor && escolhido) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-sm font-semibold">{escolhido}</span>
        {!desab && <button type="button" className="text-xs font-semibold underline" onClick={() => { onChange(''); setEscolhido(null); }}>Trocar</button>}
      </div>
    );
  }
  return (
    <div>
      <input className={inputCls} placeholder="Filtrar por nome ou ROL (opcional)" value={q} disabled={desab} onChange={(e) => setQ(e.target.value)} />
      <p className="mt-2 mb-1 text-xs font-semibold text-slate-500">{q.trim() ? 'Contas aprovadas encontradas' : 'Pastores e ministros com conta no app'}</p>
      {lista === null ? (
        <p className="text-xs text-slate-500">Carregando…</p>
      ) : lista.length === 0 ? (
        <p className="text-xs text-slate-500">{q.trim() ? 'Nenhuma conta aprovada com esse nome ou ROL.' : 'Nenhum pastor ou ministro tem conta aprovada no app. Filtre pelo nome para escolher outra pessoa.'}</p>
      ) : (
        <ul className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800">
          {lista.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={desab} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700 last:border-0"
                onClick={() => { onChange(p.id); setEscolhido(rotuloPerfil(p)); }}>
                {rotuloPerfil(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── campo do formulário ────────────────────────────────────────────────────
function Campo({ c, valor, onChange, pasta, paiId, travado, valores }: {
  c: CampoDef; valor: unknown; onChange: (v: unknown) => void; pasta: string; paiId: string | null; travado: boolean; valores: Row;
}) {
  const opcoesRel = useOpcoesRelacao(c, paiId);
  const [enviando, setEnviando] = useState(false);
  const desab = travado || c.leitura;

  if (c.leitura) {
    let mostra: React.ReactNode = celula(c, valor, valores);
    if (c.tipo === 'json' && valor != null) mostra = <pre className="text-xs whitespace-pre-wrap bg-slate-50 dark:bg-slate-900 rounded-lg p-2 max-h-60 overflow-auto">{JSON.stringify(valor, null, 2)}</pre>;
    if (c.tipo === 'url' && valor) mostra = <a href={String(valor)} target="_blank" rel="noreferrer" className="text-slate-900 dark:text-white underline break-all">Abrir</a>;
    if (c.tipo === 'textoLongo' && valor) mostra = <span className="whitespace-pre-line">{String(valor)}</span>;
    return (
      <div>
        <p className="text-xs font-semibold text-slate-500 mb-1">{c.rotulo}</p>
        <div className="text-sm text-slate-800 dark:text-slate-100">{mostra}</div>
      </div>
    );
  }

  let entrada: React.ReactNode;
  switch (c.tipo) {
    case 'textoLongo':
      entrada = <textarea rows={5} className={inputCls} value={String(valor ?? '')} disabled={desab} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'json':
      entrada = (
        <textarea rows={6} className={`${inputCls} font-mono text-xs`} disabled={desab}
          value={typeof valor === 'string' ? valor : valor == null ? '' : JSON.stringify(valor, null, 2)}
          onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case 'numero':
      entrada = <input type="number" className={inputCls} value={valor == null ? '' : String(valor)} disabled={desab} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'dinheiro':
      entrada = <CampoDinheiro valor={valor} disabled={desab} className={inputCls} onChange={onChange} />;
      break;
    case 'bool':
      entrada = (
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-slate-900" checked={Boolean(valor)} disabled={desab} onChange={(e) => onChange(e.target.checked)} />
          {c.rotulo}
        </label>
      );
      break;
    case 'data':
      entrada = <input type="date" className={inputCls} value={valor ? String(valor).slice(0, 10) : ''} disabled={desab} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'dataHora':
      entrada = (
        <input type="datetime-local" className={inputCls} value={paraLocal(valor)} disabled={desab}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />
      );
      break;
    case 'opcoes':
      entrada = (
        <select className={inputCls} value={valor == null ? '' : String(valor)} disabled={desab} onChange={(e) => onChange(e.target.value)}>
          {!c.obrigatorio && <option value="">—</option>}
          {c.opcoes?.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      );
      break;
    case 'jogo':
      entrada = <JogoEditor jogo={String(valores.jogo ?? '')} valor={valor} onChange={onChange} travado={Boolean(desab)} />;
      break;
    case 'categoria': {
      const lista = valor && !opcoesRel.some(([k]) => k === valor) ? [[String(valor), `${valor} (desativada)`] as [string, string], ...opcoesRel] : opcoesRel;
      entrada = (
        <select className={inputCls} value={valor == null ? '' : String(valor)} disabled={desab} onChange={(e) => onChange(e.target.value)}>
          <option value="">{lista.length ? '— escolha —' : 'Nenhuma categoria cadastrada'}</option>
          {lista.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      );
      break;
    }
    case 'ministerio':
    case 'igreja':
    case 'relacao':
      entrada = (
        <select className={inputCls} value={valor == null ? '' : String(valor)} disabled={desab} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {opcoesRel.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      );
      break;
    case 'perfil':
      entrada = <BuscaPerfil valor={valor} rotuloAtual={valor ? String(valores.pessoa ?? valor) : null} onChange={onChange} desab={Boolean(desab)} />;
      break;
    case 'cor':
      entrada = (
        <div className="flex items-center gap-2">
          <input type="color" className="w-10 h-10 rounded border border-slate-200" value={String(valor || '#000000').slice(0, 7)} disabled={desab} onChange={(e) => onChange(e.target.value)} />
          <input className={inputCls} value={String(valor ?? '')} disabled={desab} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
      break;
    case 'tags':
      entrada = (
        <input className={inputCls} disabled={desab} value={Array.isArray(valor) ? valor.join(', ') : String(valor ?? '')}
          onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case 'imagem':
      entrada = (
        <div className="flex items-start gap-3">
          {valor ? <img src={String(valor)} alt="" className="w-20 h-20 rounded-lg object-cover bg-slate-100 flex-shrink-0" /> : null}
          <div className="flex-1 space-y-2">
            <input className={inputCls} placeholder="https://…" value={String(valor ?? '')} disabled={desab} onChange={(e) => onChange(e.target.value)} />
            {!desab && (
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700">
                {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                {enviando ? 'Enviando…' : 'Enviar imagem'}
                <input type="file" accept="image/*" className="hidden" disabled={enviando}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setEnviando(true);
                    try {
                      onChange(await enviarImagem(f, pasta));
                    } catch (err) {
                      toast.error((err as Error).message);
                    } finally {
                      setEnviando(false);
                    }
                  }} />
              </label>
            )}
          </div>
        </div>
      );
      break;
    default:
      entrada = <input className={inputCls} value={String(valor ?? '')} disabled={desab} onChange={(e) => onChange(e.target.value)} />;
  }

  return (
    <div>
      {c.tipo !== 'bool' && (
        <p className="text-xs font-semibold text-slate-500 mb-1">
          {c.rotulo}{c.obrigatorio && <span className="text-rose-500"> *</span>}
        </p>
      )}
      {entrada}
      {c.ajuda && <p className="text-[11px] text-slate-400 mt-1">{c.ajuda}</p>}
    </div>
  );
}

// ── aprovar e executar (solicitações) ─────────────────────────────────────
interface Execucao {
  executavel: boolean;
  mudancas: { rotulo: string; de: string | null; para: string }[];
  manual: string[];
}

/**
 * "Atender solicitação": conclui, avisa a pessoa no app (com a resposta ou uma
 * padrão) e, quando o sistema sabe, grava o pedido no cadastro. O que vai ser
 * gravado vem do servidor, calculado com o mesmo código que executa. Sem nada
 * a gravar, mostra antes o que a secretaria precisa fazer.
 */
function PainelExecucao({ ex, podeEditar, executando, onExecutar }: {
  ex: Execucao; podeEditar: boolean; executando: boolean; onExecutar: () => void;
}) {
  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/20 p-4 space-y-3">
      <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
        {ex.executavel ? 'Ao atender, o sistema grava no cadastro' : 'Antes de atender'}
      </p>
      {ex.mudancas.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {ex.mudancas.map((m) => (
            <li key={m.rotulo} className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold">{m.rotulo}:</span>{' '}
              <span className="text-slate-400 line-through">{m.de ?? '—'}</span>{' → '}
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">{m.para}</span>
            </li>
          ))}
        </ul>
      )}
      {ex.manual.map((t) => <p key={t} className="text-sm text-slate-600 dark:text-slate-300">{t}</p>)}
      {podeEditar && (
        <Permissao chave="tela_mobile_recursos.mobile_recurso.aprovar_e_executar" rotulo="Atender solicitação — Mobile Recurso" herda="tela_mobile_recursos.view">
          <button onClick={onExecutar} disabled={executando}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold">
            {executando ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Atender solicitação
          </button>
        </Permissao>
      )}
      <p className="text-[11px] text-slate-500">
        {ex.executavel
          ? 'Grava os dados acima, muda o status para Concluída e avisa a pessoa no app.'
          : 'Muda o status para Concluída e avisa a pessoa no app. Nada é gravado no cadastro: faça antes o que está acima.'}
        {' '}A resposta para a pessoa vai junto; em branco, vai uma resposta padrão.
      </p>
    </div>
  );
}

// ── formulário (painel lateral) ────────────────────────────────────────────
function Editor({ def, inicial, paiId, podeEditar, podeExcluir, onFechar, onSalvo, onExcluir }: {
  def: RecursoDef; inicial: Row | null; paiId: string | null; podeEditar: boolean; podeExcluir: boolean;
  onFechar: () => void; onSalvo: (r: Row) => void; onExcluir: (r: Row) => void;
}) {
  const novo = inicial === null;
  const [valores, setValores] = useState<Row>(() => {
    if (!novo) return { ...inicial };
    return Object.fromEntries(def.campos.filter((c) => !c.leitura).map((c) => [c.col, c.padrao ?? (c.tipo === 'bool' ? false : '')]));
  });
  const [salvando, setSalvando] = useState(false);

  // Detalhe completo (solicitação traz o link assinado do anexo).
  useEffect(() => {
    if (novo || !inicial?.id) return;
    let vivo = true;
    api<Row>(`${def.chave}/${inicial.id}`).then((r) => vivo && setValores((v) => ({ ...r, ...pendentes(v, inicial) })) ).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def.chave, inicial?.id]);

  const salvar = async () => {
    const corpo: Row = {};
    for (const c of def.campos) if (!c.leitura) corpo[c.col] = valores[c.col];
    setSalvando(true);
    try {
      const r = novo
        ? await api<Row>(def.chave, { method: 'POST', body: { ...corpo, ...(paiId ? { __pai: paiId } : {}) } })
        : await api<Row>(`${def.chave}/${inicial!.id}`, { method: 'PATCH', body: corpo });
      toast.success(novo ? `${cap(def.item)} criado(a)` : 'Alterações salvas');
      onSalvo(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  const [executando, setExecutando] = useState(false);
  const executar = async () => {
    setExecutando(true);
    try {
      const r = await api<Row>(`${def.chave}/${inicial!.id}/executar`, { method: 'POST', body: { resposta: valores.resposta ?? '' } });
      toast.success('Solicitação atendida. A pessoa foi avisada no app.');
      onSalvo(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExecutando(false);
    }
  };

  const travado = !podeEditar && !novo;
  const idAtual = novo ? null : (inicial!.id as string);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onFechar}>
      <div className="w-full max-w-xl h-full bg-white dark:bg-slate-800 shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-[22px] py-5 border-b border-[#eef2f6] dark:border-slate-700">
          <h2 className="flex-1 text-lg font-extrabold text-slate-900 dark:text-white">{novo ? `Novo(a) ${def.item}` : cap(def.item)}</h2>
          <button onClick={onFechar} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" title="Fechar"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {def.chave === 'convites' && <PreviaConvite v={valores} />}
          {def.campos.filter((c) => !(novo && c.leitura)).map((c) => (
            <Campo key={c.col} c={c} valor={valores[c.col]} valores={valores} pasta={def.chave} travado={travado}
              paiId={def.pai ? paiId : idAtual}
              onChange={(v) => setValores((s) => ({ ...s, [c.col]: v }))} />
          ))}
          {!novo && def.execucao && valores.execucao && (
            <PainelExecucao ex={valores.execucao as Execucao} podeEditar={podeEditar} executando={executando} onExecutar={executar} />
          )}
          {!novo && def.filhos?.map((f) => (
            <div key={f} className="pt-2 border-t border-slate-200 dark:border-slate-700">
              <MobileRecurso recurso={f} paiId={idAtual} compacto />
            </div>
          ))}
          {novo && def.filhos?.length ? (
            <p className="text-xs text-slate-400">Salve primeiro para cadastrar {def.filhos.map((f) => RECURSOS[f].titulo.toLowerCase()).join(' e ')}.</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-700">
          {!novo && def.excluir && podeExcluir && (
            <Permissao chave="tela_mobile_recursos.mobile_recurso.excluir" rotulo="Excluir — Mobile Recurso" herda="tela_mobile_recursos.view">
              <button onClick={() => onExcluir(inicial!)} className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20">
                <Trash2 className="w-4 h-4" /> Excluir
              </button>
            </Permissao>
          )}
          <div className="flex-1" />
          <button onClick={onFechar} className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Fechar</button>
          {(novo || podeEditar) && def.campos.some((c) => !c.leitura) && (
            <Permissao chave="tela_mobile_recursos.mobile_recurso.salvar" rotulo="Salvar — Mobile Recurso" herda="tela_mobile_recursos.view">
              <button onClick={salvar} disabled={salvando} className="flex items-center gap-2 h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                {salvando && <Loader2 className="w-4 h-4 animate-spin" />} Salvar
              </button>
            </Permissao>
          )}
        </div>
      </div>
    </div>
  );
}

/** Mantém o que a pessoa já digitou se o detalhe chegar depois. */
function pendentes(atual: Row, inicial: Row): Row {
  return Object.fromEntries(Object.entries(atual).filter(([k, v]) => v !== inicial[k]));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Filtro da lista: opções do campo, Sim/Não ou categorias cadastradas. */
function FiltroSelect({ c, valor, onChange }: { c: CampoDef; valor: string; onChange: (v: string) => void }) {
  const opcoesCat = useOpcoesRelacao(c, null);
  const opcoes: [string, string][] =
    c.tipo === 'bool' ? [['true', 'Sim'], ['false', 'Não']] : c.tipo === 'categoria' ? opcoesCat : c.opcoes ?? [];
  // Mesmo visual dos selects da gaveta de Filtros de Membros.
  return (
      <label className="flex flex-col gap-2.5 text-xs font-bold uppercase tracking-[.06em] text-slate-500 dark:text-slate-400">
        {c.rotulo}
        <span className="relative min-w-0">
          <select value={valor} onChange={(e) => onChange(e.target.value)} title={c.rotulo}
            className="h-[50px] w-full appearance-none rounded-[14px] border-[1.5px] border-slate-200 bg-white pl-3.5 pr-10 text-[15px] font-medium normal-case tracking-normal text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
            <option value="">Todos</option>
            {opcoes.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        </span>
      </label>
  );
}

// ── lista ──────────────────────────────────────────────────────────────────
export function MobileRecurso({ recurso, paiId = null, compacto = false }: { recurso: string; paiId?: string | null; compacto?: boolean }) {
  const def = RECURSOS[recurso];
  const { canView, canCreate, canEdit, canDelete } = usePermissions(perfilAtual());
  const podeImprimir = usePode()(PERM_IMPRIMIR);
  const colunas = useMemo(() => def.campos.filter((c) => c.lista), [def]);
  const camposFiltro = useMemo(() => (def.filtros ?? []).map((f) => def.campos.find((c) => c.col === f)).filter(Boolean) as CampoDef[], [def]);

  const [dados, setDados] = useState<Pagina<Row>>({ linhas: [], total: 0, pagina: 1, pageSize: 25 });
  const [pagina, setPagina] = useState(1);
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [filtros, setFiltros] = useState<Record<string, string>>(def.filtroPadrao ?? {});
  // Com data, a lista abre no mês corrente (1º ao último dia).
  const [mesIni, mesFim] = useMemo((): [string, string] => (def.filtroPadrao ? ['', ''] : mesCorrente()), [def]);
  // Vindo de um cartão do Painel Mobile (?pendentes=1): só o que está esperando
  // alguém, de qualquer data — o mesmo que o cartão contou.
  const [params] = useSearchParams();
  const [soPendentes, setSoPendentes] = useState(() => !compacto && !!def.pendentes && params.get('pendentes') === '1');
  const [de, setDe] = useState(def.data && !soPendentes ? mesIni : '');
  const [ate, setAte] = useState(def.data && !soPendentes ? mesFim : '');
  const filtrado = soPendentes || Object.values(filtros).some(Boolean) || !!buscaAplicada || (def.data ? de !== mesIni || ate !== mesFim : false);
  const [tamanho, setTamanho] = useState(25);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<Row | null | undefined>(undefined); // undefined = fechado, null = novo
  const [excluirAlvo, setExcluirAlvo] = useState<Row | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  // Ações em lote (def.acoes): multisseleção das linhas da página atual.
  const [sel, setSel] = useState<string[]>([]);
  const [acaoPendente, setAcaoPendente] = useState<AcaoDef | null>(null);
  const [motivo, setMotivo] = useState('');
  const [aplicando, setAplicando] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const [impressaoAberta, setImpressaoAberta] = useState(false);

  // A consulta é função dos filtros; "carregando" é a consulta atual ainda
  // não ter voltado. O estado só muda quando a resposta chega.
  const consulta = useMemo(() => {
    const p = new URLSearchParams();
    if (compacto) p.set('tudo', '1'); else p.set('pagina', String(pagina));
    if (paiId) p.set('pai', paiId);
    if (!compacto) p.set('pageSize', String(tamanho));
    if (buscaAplicada) p.set('q', buscaAplicada);
    for (const [k, v] of Object.entries(filtros)) if (v) p.set(`f_${k}`, v);
    if (de) p.set('de', de);
    if (ate) p.set('ate', ate);
    if (soPendentes) p.set('pendentes', '1');
    return `${recurso}?${p}#${versao}`;
  }, [recurso, paiId, compacto, pagina, tamanho, buscaAplicada, filtros, de, ate, soPendentes, versao]);
  const [respondida, setRespondida] = useState<string | null>(null);
  const carregando = respondida !== consulta;
  const carregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    api<Pagina<Row>>(consulta.split('#')[0])
      .then((d) => { if (vivo) { setDados(d); setErro(null); } })
      .catch((e) => { if (vivo) setErro((e as Error).message); })
      .finally(() => { if (vivo) setRespondida(consulta); });
    return () => { vivo = false; };
  }, [consulta]);

  // Filtro/ordem por coluna agem nas linhas da página carregada (a paginação é do servidor).
  const colunasTabela = useMemo<ColunaTabela<Row>[]>(() => colunas.map((c, i) => ({
    id: c.col, rotulo: c.rotulo, fixa: i === 0,
    campos: [{
      id: c.col, rotulo: c.rotulo,
      tipo: c.tipo === 'numero' || c.tipo === 'dinheiro' ? 'numero' : c.tipo === 'data' || c.tipo === 'dataHora' ? 'data' : 'texto',
      valor: (r: Row) => valorCampo(c, r),
      formatar: c.tipo === 'dinheiro' ? (v) => brl(v) : c.tipo === 'data' || c.tipo === 'dataHora' ? (v) => dataBr(v, false) : undefined,
      listarValores: !['imagem', 'json', 'jogo', 'cor'].includes(c.tipo),
    }],
  })), [colunas]);
  const tabela = useTabelaColunas<Row>({ chave: `app-recurso:${recurso}`, colunas: colunasTabela, linhas: dados.linhas });
  const visiveis = colunas.filter((c, i) => i === 0 || tabela.visivel(c.col));
  const linhasVisiveis = tabela.linhas;

  // Layout no padrão de Membros: gaveta de Filtros e botões no cabeçalho da tela
  // (CabecalhoMobile deixa o espaço #mobile-acoes-cabecalho; sem ele, ficam acima da tabela).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // undefined = ainda não procurado (não desenha nada, para os botões não piscarem acima da tabela);
  // null = a tela não tem o espaço no cabeçalho (ex.: Loja em Pagamentos), então ficam acima da tabela.
  const [espacoCabecalho, setEspacoCabecalho] = useState<HTMLElement | null | undefined>(undefined);
  useEffect(() => {
    if (compacto) return;
    const q = requestAnimationFrame(() => setEspacoCabecalho(document.getElementById('mobile-acoes-cabecalho')));
    return () => cancelAnimationFrame(q);
  }, [compacto]);

  if (!canView(def.permKey)) {
    return <p className="text-sm text-slate-500">Sem acesso a {def.titulo.toLowerCase()}.</p>;
  }

  const paginas = Math.max(1, Math.ceil(dados.total / dados.pageSize));
  const podeCriar = def.criar && canCreate(def.permKey) && (!def.pai || paiId);

  const excluir = async () => {
    if (!excluirAlvo) return;
    setExcluindo(true);
    try {
      await api(`${recurso}/${excluirAlvo.id}`, { method: 'DELETE' });
      toast.success('Excluído');
      setExcluirAlvo(null);
      setEditando(undefined);
      void carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExcluindo(false);
    }
  };

  const comLote = !compacto && !!def.acoes?.length;
  // Sem permissão de edição os botões aparecem bloqueados (cadeado) e só avisam; o servidor confere de novo.
  const podeAgir = canEdit(def.permKey);
  const marcadas = linhasVisiveis.filter((r) => sel.includes(r.id as string)).map((r) => r.id as string);
  const todasMarcadas = linhasVisiveis.length > 0 && marcadas.length === linhasVisiveis.length;

  const aplicar = async (a: AcaoDef) => {
    setAplicando(true);
    try {
      const r = await api<{ atualizadas: number }>(`${recurso}/acao`, { method: 'POST', body: { acao: a.chave, ids: marcadas, motivo: a.pedeMotivo ? motivo : undefined } });
      toast.success(`${r.atualizadas} ${r.atualizadas === 1 ? 'conta atualizada' : 'contas atualizadas'}.`);
      setAcaoPendente(null);
      setMotivo('');
      setSel([]);
      void carregar();
      window.dispatchEvent(new Event('mobile-contas-mudou'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAplicando(false);
    }
  };

  // Imprimir: busca todas as páginas da consulta atual (mesmos filtros do servidor) e aplica os filtros de coluna.
  const imprimir = async (orientacao: PrintOrientation, ordem: string, colsEscolhidas: string[], grupo?: boolean | string) => {
    setImpressaoAberta(false);
    setImprimindo(true);
    try {
      const base = new URLSearchParams(consulta.split('#')[0].split('?')[1] ?? '');
      base.delete('pagina');
      base.set('pageSize', '200');
      const todas: Row[] = [];
      for (let pg = 1; pg <= 100; pg++) {
        base.set('pagina', String(pg));
        const d = await api<Pagina<Row>>(`${recurso}?${base}`);
        todas.push(...d.linhas);
        if (!d.linhas.length || pg * d.pageSize >= d.total) break;
      }
      let linhas = tabela.aplicarFiltros(todas);
      const ord = colunas.find((c) => c.col === ordem);
      if (ord) {
        linhas = [...linhas].sort((a, b) => {
          const va = valorCampo(ord, a), vb = valorCampo(ord, b);
          if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
          return typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' });
        });
      }
      const campoGrupo = typeof grupo === 'string' && grupo ? def.campos.find((c) => c.col === grupo) : undefined;
      const colsImp = colunas.filter((c) => colsEscolhidas.includes(c.col));
      const cols = colsImp.map((c) => ({ key: c.col, label: c.rotulo }));
      const rows = linhas.map((r) => {
        const o: Record<string, string> = {};
        for (const c of def.campos) if (c.lista || c.col === campoGrupo?.col) o[c.col] = textoCampo(c, r[c.col], r);
        return o;
      });
      if (!rows.length) { toast.error('Nada para imprimir com estes filtros.'); return; }
      printReport({
        title: def.titulo,
        subtitle: `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`,
        orientation: orientacao,
        columns: cols,
        rows,
        groupByKey: campoGrupo?.col,
        groupByLabel: campoGrupo?.rotulo,
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImprimindo(false);
    }
  };

  return (
    <div>
      {compacto ? (
        <div className="flex items-center gap-2 mb-2">
          <h3 className="flex-1 text-sm font-bold text-slate-700 dark:text-slate-200">{def.titulo} <span className="text-slate-400 font-normal">({dados.total})</span></h3>
          {podeCriar && (
            <Permissao chave="tela_mobile_recursos.mobile_recurso.adicionar" rotulo="Adicionar — Mobile Recurso" herda="tela_mobile_recursos.view">
              <button onClick={() => setEditando(null)}
                className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold shrink-0 whitespace-nowrap dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 rounded-lg px-2.5 py-1 text-xs">
                <Plus className="w-4 h-4" /> Adicionar
              </button>
            </Permissao>
          )}
        </div>
      ) : (
        <>
          {/* Imprimir e Novo: no cabeçalho da tela, como em Membros. */}
          {(() => {
            const acoes = (
              <>
                <button type="button" data-sem-permissao="bloqueado por usePode(PERM_IMPRIMIR): sem a chave aparece com cadeado e avisa" aria-disabled={!podeImprimir} disabled={imprimindo || dados.total === 0} title={podeImprimir ? 'Imprimir' : 'Sem permissão para imprimir'}
                  onClick={() => { if (!podeImprimir) { toast.error('Sem permissão para imprimir.'); return; } setImpressaoAberta(true); }}
                  className={`flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 md:px-3.5 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 ${!podeImprimir ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  {imprimindo ? <Loader2 className="h-4 w-4 animate-spin" /> : !podeImprimir ? <Lock className="h-4 w-4" /> : <Printer className="h-4 w-4" strokeWidth={2} />}
                  <span className="hidden md:inline">Imprimir</span>
                </button>
                {podeCriar && (
                  <Permissao chave="tela_mobile_recursos.mobile_recurso.adicionar" rotulo="Adicionar — Mobile Recurso" herda="tela_mobile_recursos.view">
                    <button onClick={() => setEditando(null)}
                      className="flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] bg-slate-900 pl-3 pr-3.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                      <Plus className="h-4 w-4" strokeWidth={2.2} />
                      <span className="md:hidden">Novo</span>
                      <span className="hidden md:inline">Novo(a) {def.item}</span>
                    </button>
                  </Permissao>
                )}
              </>
            );
            if (espacoCabecalho === undefined) return null;
            return espacoCabecalho ? createPortal(acoes, espacoCabecalho) : <div className="mb-3 flex justify-end gap-2">{acoes}</div>;
          })()}

          {/* Busca + Filtros + Buscar, como em Membros. Os filtros valem na hora, como antes. */}
          <div className="mb-3 flex min-w-0 gap-2">
            {def.busca?.length ? (
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={2} />
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar… (Enter)"
                  onKeyDown={(e) => { if (e.key === 'Enter') { setPagina(1); setBuscaAplicada(busca.trim()); } }}
                  className="h-full min-h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white pl-12 pr-3.5 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-900 focus:shadow-[0_0_0_4px_rgba(15,23,42,.08)] dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300" />
              </div>
            ) : <div className="flex-1" />}
            {(camposFiltro.length > 0 || def.data) && (() => {
              const n = Object.values(filtros).filter(Boolean).length + (def.data && (de !== mesIni || ate !== mesFim) ? 1 : 0);
              return (
                <button type="button" onClick={() => setFiltrosAbertos(true)} title="Filtros"
                  className={`flex min-h-[52px] flex-none items-center gap-2 rounded-2xl border-[1.5px] bg-white px-[15px] text-sm font-semibold text-slate-900 hover:border-slate-900 md:px-[18px] dark:bg-slate-800 dark:text-white ${n ? 'border-slate-900 dark:border-slate-300' : 'border-slate-200 dark:border-slate-600'}`}>
                  <SlidersHorizontal className="h-[19px] w-[19px]" strokeWidth={2} />
                  <span className="hidden md:inline">Filtros</span>
                  {n > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1.5 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">{n}</span>
                  )}
                </button>
              );
            })()}
            {filtrado && (
              <button type="button" onClick={() => { setSoPendentes(false); setFiltros({}); setDe(def.data ? mesIni : ''); setAte(def.data ? mesFim : ''); setBusca(''); setBuscaAplicada(''); setPagina(1); }}
                title="Limpar filtros" aria-label="Limpar filtros"
                className="grid min-h-[52px] w-[52px] flex-none place-items-center rounded-2xl border-[1.5px] border-slate-200 bg-white text-slate-600 hover:border-slate-900 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white">
                <FilterX className="h-[19px] w-[19px]" strokeWidth={2} />
              </button>
            )}
            {def.busca?.length ? (
              <button type="button" onClick={() => { setPagina(1); setBuscaAplicada(busca.trim()); carregar(); }} title="Buscar"
                className="flex min-h-[52px] flex-none items-center gap-2 rounded-2xl bg-slate-900 px-[15px] text-sm font-bold text-white hover:bg-slate-800 md:px-[18px] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                {carregando ? <Loader2 className="h-[19px] w-[19px] animate-spin" /> : <Search className="h-[19px] w-[19px]" strokeWidth={2.2} />}
                <span className="hidden md:inline">Buscar</span>
              </button>
            ) : null}
          </div>
        </>
      )}

      {soPendentes && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 mb-3 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-sm dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <Info className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">Mostrando só o que está esperando atendimento, de qualquer data.</span>
          <button type="button" onClick={() => { setSoPendentes(false); setDe(def.data ? mesIni : ''); setAte(def.data ? mesFim : ''); setPagina(1); }}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:border-amber-500 dark:border-amber-700 dark:bg-slate-800 dark:text-amber-200">
            Ver o mês atual
          </button>
        </div>
      )}
      {!compacto && def.aviso && (
        <div className="flex items-start gap-2 px-4 py-3 mb-3 rounded-2xl border border-[#e8ecf1] bg-white dark:border-slate-700 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm">
          <Info className="w-4 h-4 flex-shrink-0 mt-0.5" /> {def.aviso}
        </div>
      )}
      {erro && (
        <div className="flex items-center gap-2 px-4 py-3 mb-3 rounded-2xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-sm">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {erro}
        </div>
      )}

      {comLote && marcadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 mb-3 rounded-2xl border border-[#e8ecf1] bg-white dark:border-slate-700 dark:bg-slate-800 text-sm">
          <span className="font-bold">{marcadas.length} {marcadas.length === 1 ? 'selecionada' : 'selecionadas'}</span>
          <div className="flex-1" />
          {def.acoes!.map((a) => (
            <button key={a.chave} disabled={aplicando}
              aria-disabled={!podeAgir}
              onClick={() => {
                if (!podeAgir) { toast.error(`Sem permissão para ${a.rotulo.toLowerCase()} ${def.titulo.toLowerCase()}.`); return; }
                if (a.pedeMotivo) { setMotivo(''); setAcaoPendente(a); } else void aplicar(a);
              }}
              className={`flex items-center gap-2 h-10 px-3.5 rounded-[10px] text-white text-sm font-semibold disabled:opacity-60 ${!podeAgir ? 'opacity-50 cursor-not-allowed ' : ''}${a.perigo ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
              {!podeAgir ? <Lock className="w-4 h-4" /> : a.perigo ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} {a.rotulo}
            </button>
          ))}
          <button onClick={() => setSel([])} className="h-10 px-2 text-sm font-semibold text-slate-500 hover:underline">Limpar seleção</button>
        </div>
      )}

      <div className="mb-2">
        <AvisoFiltrosColuna tabela={tabela} total={dados.linhas.length} filtradas={linhasVisiveis.length} nota="filtram só as linhas desta página" />
      </div>
      <section className={`relative overflow-hidden border border-[#e8ecf1] bg-white dark:border-slate-700 dark:bg-slate-800 ${compacto ? 'rounded-xl' : 'rounded-[18px] md:rounded-[22px]'}`}>
      {!compacto && carregando && dados.linhas.length > 0 && (
        <div className="absolute inset-0 z-20 flex items-start justify-center bg-white/60 pt-24 backdrop-blur-[1px] dark:bg-slate-900/60">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-md dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" /> Atualizando lista...
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
            <tr>
              {comLote && (
                <th className="w-10 px-4 py-3">
                  <input type="checkbox" className="w-4 h-4 accent-slate-900" title="Selecionar a página" checked={todasMarcadas}
                    onChange={(e) => setSel(e.target.checked ? linhasVisiveis.map((r) => r.id as string) : [])} />
                </th>
              )}
              {visiveis.map((c) => (
                <th key={c.col} className={thCls}>
                  <CabecalhoFiltro tabela={tabela} colunaId={c.col} aviso={`Filtra e ordena as ${dados.linhas.length} linhas desta página.`} alinhar={c.tipo === 'numero' || c.tipo === 'dinheiro' ? 'direita' : 'esquerda'} />
                </th>
              ))}
              <th className="w-10 px-2 py-3 text-right"><EngrenagemColunas tabela={tabela} /></th>
            </tr>
          </thead>
          <tbody>
            {carregando && dados.linhas.length === 0 ? (
              <tr><td colSpan={visiveis.length + 1 + (comLote ? 1 : 0)} className="px-6 py-14 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline" /></td></tr>
            ) : linhasVisiveis.length === 0 ? (
              <tr><td colSpan={visiveis.length + 1 + (comLote ? 1 : 0)} className="px-6 py-14 text-center">
                <span className="block text-base font-bold text-slate-900 dark:text-white">{dados.linhas.length > 0 ? 'Nenhuma linha desta página passa nos filtros de coluna.' : def.vazio ?? 'Nada cadastrado.'}</span>
                {filtrado && dados.linhas.length === 0 && <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">Tente outro termo ou remova algum filtro.</span>}
              </td></tr>
            ) : linhasVisiveis.map((r) => (
              <tr key={r.id} onClick={() => setEditando(r)} className="border-t border-[#f1f5f9] first:border-t-0 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer align-top transition-colors">
                {comLote && (
                  <td className="w-10 px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" className="w-4 h-4 accent-slate-900" checked={sel.includes(r.id as string)}
                      onChange={(e) => setSel((s) => (e.target.checked ? [...s, r.id as string] : s.filter((x) => x !== r.id)))} />
                  </td>
                )}
                {visiveis.map((c, i) => <td key={c.col} className={`px-4 py-3 ${i === 0 ? 'text-[15px] font-bold' : 'text-[13px] text-slate-700 dark:text-slate-300'}`}>{celula(c, r[c.col], r)}</td>)}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Rodapé no padrão das telas de consulta: contagem, linhas por página e páginas. */}
      {!compacto && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <span>
            {dados.total} {dados.total === 1 ? 'registro' : 'registros'} · página {Math.min(pagina, paginas)} de {paginas}
            {dados.linhas.length > 0 ? ` · exibindo ${(dados.pagina - 1) * dados.pageSize + 1} a ${(dados.pagina - 1) * dados.pageSize + dados.linhas.length}` : ''}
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
            <button type="button" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)} className={botaoPaginaCls}>Anterior</button>
            <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">
              {Math.min(pagina, paginas)}
            </span>
            <span className="text-[13px]">de {paginas}</span>
            <button type="button" disabled={pagina >= paginas} onClick={() => setPagina((p) => p + 1)} className={botaoPaginaCls}>Próxima</button>
          </div>
        </div>
      )}
      </section>

      {/* Gaveta de Filtros — mesmos filtros de antes (status, tipo, período), no visual de Membros. */}
      {!compacto && filtrosAbertos && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setFiltrosAbertos(false)} />
          <aside role="dialog" aria-modal="true" aria-label="Filtros" className="relative flex h-full w-[min(440px,100%)] flex-col bg-white shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] dark:bg-slate-800">
            <div className="flex items-center gap-3.5 border-b border-[#eef2f6] px-[22px] py-5 dark:border-slate-700">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                <SlidersHorizontal className="h-[22px] w-[22px]" strokeWidth={2} />
              </span>
              <div className="flex flex-1 flex-col gap-0.5">
                <span className="text-lg font-extrabold">Filtros</span>
                <span className="text-[13px] text-slate-500 dark:text-slate-400">Cada escolha já atualiza a lista</span>
              </div>
              <button type="button" onClick={() => setFiltrosAbertos(false)} aria-label="Fechar"
                className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden p-[22px]">
              {camposFiltro.map((c) => (
                <FiltroSelect key={c.col} c={c} valor={filtros[c.col] ?? ''}
                  onChange={(v) => { setPagina(1); setFiltros((f) => ({ ...f, [c.col]: v })); }} />
              ))}
              {def.data && (
                <div className="flex flex-col gap-2.5">
                  <span className="text-xs font-bold tracking-[.06em] text-slate-500 dark:text-slate-400">PERÍODO</span>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">De
                      <input type="date" value={de} onChange={(e) => { setPagina(1); setDe(e.target.value); }}
                        className="h-[50px] w-full rounded-[14px] border-[1.5px] border-slate-200 bg-white px-3.5 text-[15px] font-medium text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Até
                      <input type="date" value={ate} onChange={(e) => { setPagina(1); setAte(e.target.value); }}
                        className="h-[50px] w-full rounded-[14px] border-[1.5px] border-slate-200 bg-white px-3.5 text-[15px] font-medium text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" />
                    </label>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2.5 border-t border-[#eef2f6] px-[22px] py-4 dark:border-slate-700">
              <button type="button"
                onClick={() => { setSoPendentes(false); setFiltros({}); setDe(def.data ? mesIni : ''); setAte(def.data ? mesFim : ''); setBusca(''); setBuscaAplicada(''); setPagina(1); }}
                className="h-[52px] rounded-[14px] border border-slate-200 bg-white px-[18px] text-[15px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                Limpar
              </button>
              {/* Os filtros já valem ao escolher (como antes); este botão só fecha a gaveta. */}
              <button type="button" onClick={() => setFiltrosAbertos(false)}
                className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-slate-900 text-[15px] font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                Ver resultados ({dados.total})
              </button>
            </div>
          </aside>
        </div>
      )}

      {impressaoAberta && (
        <PrintModal
          open
          onClose={() => setImpressaoAberta(false)}
          onPrint={(o, ord, cs, g) => void imprimir(o, ord, cs, g)}
          sortOptions={[{ value: '', label: 'Como está na tela' }, ...colunas.map((c) => ({ value: c.col, label: c.rotulo }))]}
          columnOptions={colunas.map((c) => ({ value: c.col, label: c.rotulo, defaultChecked: visiveis.includes(c) }))}
          groupOptions={camposFiltro.length ? camposFiltro.map((c) => ({ value: c.col, label: c.rotulo })) : undefined}
          defaultOrientation={colunas.length > 6 ? 'landscape' : 'portrait'}
        />
      )}

      {editando !== undefined && (
        <Editor key={editando?.id ?? 'novo'} def={def} inicial={editando} paiId={paiId} podeEditar={canEdit(def.permKey)} podeExcluir={canDelete(def.permKey)}
          onFechar={() => setEditando(undefined)}
          onSalvo={(r) => { setEditando(editando === null && def.filhos?.length ? r : undefined); void carregar(); }}
          onExcluir={setExcluirAlvo} />
      )}

      {acaoPendente && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={() => !aplicando && setAcaoPendente(null)}>
          <div className="w-full max-w-md rounded-[18px] bg-white dark:bg-slate-800 p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 dark:text-white">{acaoPendente.rotulo} {marcadas.length} {marcadas.length === 1 ? 'conta' : 'contas'}</h3>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Motivo (obrigatório)
              <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus className={`${inputCls} mt-1`} />
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAcaoPendente(null)} disabled={aplicando} className="h-9 px-3 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Cancelar</button>
              <button onClick={() => void aplicar(acaoPendente)} disabled={aplicando || !motivo.trim()}
                className="flex items-center gap-2 h-10 px-4 rounded-[10px] bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold">
                {aplicando && <Loader2 className="w-4 h-4 animate-spin" />} {acaoPendente.rotulo}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!excluirAlvo} title={`Excluir ${def.item}?`} variant="danger" loading={excluindo}
        message="Some do app na hora. Não dá para desfazer."
        confirmLabel="Excluir" onConfirm={excluir} onCancel={() => setExcluirAlvo(null)} />
    </div>
  );
}

/**
 * Campo de moeda: mostra "R$ 30,00" e digita como maquininha (os números entram
 * pelos centavos). Grava o decimal com ponto ("30.00"), que é o que a API espera.
 */
function CampoDinheiro({ valor, disabled, className, onChange }: { valor: unknown; disabled?: boolean; className: string; onChange: (v: unknown) => void }) {
  const centavos = valor === null || valor === undefined || valor === '' ? null : Math.round(Number(valor) * 100);
  const texto = centavos === null || Number.isNaN(centavos) ? '' : (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">R$</span>
      <input
        type="text"
        inputMode="numeric"
        className={`${className} pl-10`}
        value={texto}
        placeholder="0,00"
        disabled={disabled}
        onChange={(e) => {
          const digitos = e.target.value.replace(/\D/g, '').slice(0, 11);
          onChange(digitos ? (Number(digitos) / 100).toFixed(2) : null);
        }}
      />
    </div>
  );
}
