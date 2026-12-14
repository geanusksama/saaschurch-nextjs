import { ChevronLeft, ChevronRight, ChevronDown, IdCard, List, Loader2, Printer, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CAMPOS_PADRAO_FICHA, GRUPOS_FICHA, SECOES_HISTORICO, htmlFichas, imprimirFichas, type HistoricoFicha, type MembroFicha } from '../../lib/impressao/fichaMembro';
import { apiBase } from '../../lib/apiBase';
import { Permissao } from '../../lib/permissoes/Permissao';
import { CaixaMarcar } from './shared/FiltroColunas';

/** Fichas por impressão: acima disso o navegador sofre com tantas fotos. */
const FICHAS_POR_PARTE = 300;

async function buscarHistorico(ids: string[]): Promise<Record<string, HistoricoFicha>> {
  const r = await fetch(`${apiBase}/members/historico`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('mrm_token') ?? ''}` },
    body: JSON.stringify({ ids }),
  });
  const dados = await r.json().catch(() => null);
  if (!r.ok || !dados) throw new Error(dados?.error || 'Não foi possível carregar o histórico.');
  // Nunca sai uma ficha "com histórico" a que falte o histórico.
  if (ids.some((id) => !dados[id])) throw new Error('O histórico de alguns membros não pôde ser carregado. Faça a busca de novo.');
  return dados;
}

const contar = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

function Moldura({ titulo, subtitulo, largura, onClose, children }: { titulo: string; subtitulo: string; largura: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800 ${largura}`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex min-w-0 items-center gap-2.5">
            <Printer className="h-4 w-4 flex-none text-slate-600 dark:text-slate-400" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{titulo}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitulo}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Primeiro passo do Imprimir: listagem (a de sempre) ou ficha com foto. */
export function EscolhaImpressaoModal({ selecionados, total, onClose, onListagem, onFicha }: {
  selecionados: number;
  total: number;
  onClose: () => void;
  onListagem: () => void;
  onFicha: () => void;
}) {
  const alvo = selecionados
    ? contar(selecionados, 'membro selecionado', 'membros selecionados')
    : total ? `Todos da busca: ${contar(total, 'membro', 'membros')}` : 'Nenhuma busca feita';
  const semFicha = !selecionados && !total;
  const classe = 'flex w-full items-center gap-3.5 rounded-xl border-2 border-slate-200 p-4 text-left transition-colors hover:border-slate-900 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:hover:border-slate-300';
  const conteudo = (icone: ReactNode, nome: string, texto: string) => (
    <>
      <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">{icone}</span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-bold text-slate-900 dark:text-white">{nome}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{texto}</span>
      </span>
    </>
  );
  return (
    <Moldura titulo="O que você quer imprimir?" subtitulo={alvo} largura="max-w-sm" onClose={onClose}>
      <div className="flex flex-col gap-3 p-5">
        <button type="button" onClick={onListagem} className={classe}>
          {conteudo(<List className="h-5 w-5" />, 'Listagem', 'Relatório em tabela, com as colunas que você escolher')}
        </button>
        <Permissao
          chave="members.members.imprimir_ficha"
          rotulo="Imprimir ficha com foto — Members"
          herda="members.members.imprimir"
          fallback={<div className={`${classe} pointer-events-none opacity-50`}>{conteudo(<IdCard className="h-5 w-5" />, 'Ficha com foto 🔒', 'Seu grupo não tem permissão para imprimir a ficha')}</div>}
        >
          <button type="button" onClick={onFicha} disabled={semFicha} className={classe}>
            {conteudo(<IdCard className="h-5 w-5" />, 'Ficha com foto', semFicha ? 'Faça uma busca primeiro' : 'Uma página por membro, com os dados que você escolher')}
          </button>
        </Permissao>
      </div>
    </Moldura>
  );
}

const classeModo = (ativo: boolean) => `flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold ${
  ativo ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'}`;

function Marcar({ marcado, parcial, onClick, children, forte }: { marcado: boolean; parcial?: boolean; onClick: () => void; children: ReactNode; forte?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={parcial ? 'mixed' : marcado}
      onClick={onClick}
      className={`flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700/50 ${forte ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
    >
      <CaixaMarcar marcado={marcado} parcial={parcial} />
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}

export function FichaMembroModal({ amostra, total, carregarTodos, impressoPor, onClose, onImprimiu }: {
  /** Membros já na tela, para a prévia. Com seleção, são exatamente os que saem. */
  amostra: MembroFicha[];
  total: number;
  /** Sem seleção: traz todos os da busca na hora de imprimir. */
  carregarTodos?: () => Promise<MembroFicha[]>;
  impressoPor?: string;
  onClose: () => void;
  onImprimiu: (quantidade: number) => void;
}) {
  const [campos, setCampos] = useState<Set<string>>(() => new Set(CAMPOS_PADRAO_FICHA));
  const [foto, setFoto] = useState(true);
  const [ocultarVazios, setOcultarVazios] = useState(false);
  const [titulo, setTitulo] = useState<'topo' | 'meio'>('meio');
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const [indice, setIndice] = useState(0);
  const [parte, setParte] = useState(0);
  const [imprimindo, setImprimindo] = useState(false);
  const [erro, setErro] = useState('');
  const [comHistorico, setComHistorico] = useState(false);
  // Históricos já buscados, por membro: a prévia busca um de cada vez.
  const [historicos, setHistoricos] = useState<Record<string, HistoricoFicha>>({});
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [secoes, setSecoes] = useState<Set<string>>(() => new Set(SECOES_HISTORICO.map((s) => s.id)));

  const membro = amostra[indice];
  const historicoDoMembro = membro ? historicos[membro.id] : undefined;
  const opcoes = useMemo(() => ({
    campos, foto, ocultarVazios, titulo, impressoPor,
    historico: comHistorico ? { porMembro: historicos, secoes } : undefined,
  }), [campos, foto, ocultarVazios, titulo, impressoPor, comHistorico, historicos, secoes]);
  const previa = useMemo(() => (membro ? htmlFichas([membro], opcoes) : ''), [membro, opcoes]);
  const partes = Math.max(1, Math.ceil(total / FICHAS_POR_PARTE));
  const naParte = Math.min(FICHAS_POR_PARTE, total - parte * FICHAS_POR_PARTE);
  const todosIds = GRUPOS_FICHA.flatMap((g) => g.campos.map((c) => c.id));
  const tudoMarcado = foto && campos.size === todosIds.length;

  const alternar = (ids: string[], marcar: boolean) => setCampos((atual) => {
    const novo = new Set(atual);
    ids.forEach((id) => (marcar ? novo.add(id) : novo.delete(id)));
    return novo;
  });
  const alternarAberto = (id: string) => setAbertos((atual) => {
    const novo = new Set(atual);
    if (!novo.delete(id)) novo.add(id);
    return novo;
  });

  const alternarSecao = (id: string) => setSecoes((atual) => {
    const novo = new Set(atual);
    if (!novo.delete(id)) novo.add(id);
    return novo;
  });
  const prepararPrevia = async (m: MembroFicha | undefined) => {
    if (!m || historicos[m.id]) return;
    setCarregandoHistorico(true);
    try {
      const novo = await buscarHistorico([m.id]);
      setHistoricos((atual) => ({ ...atual, ...novo }));
    } catch (e) {
      setComHistorico(false);
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar o histórico.');
    } finally {
      setCarregandoHistorico(false);
    }
  };
  const ligarHistorico = () => {
    setComHistorico(true);
    setErro('');
    void prepararPrevia(membro);
  };
  const mostrar = (novo: number) => {
    setIndice(novo);
    if (comHistorico) void prepararPrevia(amostra[novo]);
  };

  const imprimir = async () => {
    setImprimindo(true);
    setErro('');
    try {
      const todos = [...(carregarTodos ? await carregarTodos() : amostra)].sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
      const lote = todos.slice(parte * FICHAS_POR_PARTE, (parte + 1) * FICHAS_POR_PARTE);
      if (!lote.length) throw new Error('Nenhum membro para imprimir.');
      await imprimirFichas(lote, comHistorico ? { ...opcoes, historico: { porMembro: await buscarHistorico(lote.map((m) => m.id)), secoes } } : opcoes);
      onImprimiu(lote.length);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível preparar as fichas.');
    } finally {
      setImprimindo(false);
    }
  };

  return (
    <Moldura titulo="Ficha com foto" subtitulo={total === 1 ? `${membro?.fullName ?? ''} · A4 retrato` : `${contar(total, 'ficha', 'fichas')} · A4 retrato`} largura="max-w-5xl" onClose={onClose}>
      <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(280px,1fr)_auto] md:overflow-hidden">
        <div className="flex flex-col gap-1 p-4 md:min-h-0 md:overflow-y-auto">
          <div className="mb-3 grid flex-none grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            <button type="button" aria-pressed={!comHistorico} onClick={() => setComHistorico(false)} className={classeModo(!comHistorico)}>Ficha normal</button>
            <Permissao
              chave="members.members.imprimir_historico"
              rotulo="Imprimir ficha com histórico — Members"
              herda="members.view"
              fallback={<span title="Seu grupo não tem permissão para imprimir o histórico" className={`${classeModo(false)} opacity-50`}>Com histórico 🔒</span>}
            >
              <button type="button" aria-pressed={comHistorico} onClick={ligarHistorico} className={classeModo(comHistorico)}>
                {carregandoHistorico && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Com histórico
              </button>
            </Permissao>
          </div>
          {comHistorico && (
            <div className="mb-2 flex flex-col border-b border-slate-200 pb-2 dark:border-slate-700">
              <span className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Histórico</span>
              {SECOES_HISTORICO.map((s) => (
                <Marcar key={s.id} forte marcado={secoes.has(s.id)} onClick={() => alternarSecao(s.id)}>
                  {s.rotulo}{total === 1 && historicoDoMembro ? ` (${s.tabela(historicoDoMembro).linhas.length})` : ''}
                </Marcar>
              ))}
            </div>
          )}
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">O que sai na ficha</span>
            <button
              type="button"
              onClick={() => { setFoto(!tudoMarcado); setCampos(new Set(tudoMarcado ? [] : todosIds)); }}
              className="text-xs font-medium text-slate-700 hover:underline dark:text-slate-200"
            >
              {tudoMarcado ? 'Desmarcar tudo' : 'Marcar tudo'}
            </button>
          </div>
          <Marcar forte marcado={foto} onClick={() => setFoto(!foto)}>Foto</Marcar>
          {GRUPOS_FICHA.map((g) => {
            const ids = g.campos.map((c) => c.id);
            const marcados = ids.filter((id) => campos.has(id)).length;
            const aberto = abertos.has(g.id);
            const todos = marcados === ids.length;
            return (
              <div key={g.id}>
                <div className="flex items-center">
                  <Marcar forte marcado={todos} parcial={marcados > 0 && !todos} onClick={() => alternar(ids, !todos)}>{g.rotulo}</Marcar>
                  {ids.length > 1 && (
                    <button
                      type="button"
                      onClick={() => alternarAberto(g.id)}
                      aria-expanded={aberto}
                      aria-label={`Campos de ${g.rotulo}`}
                      className="flex h-9 flex-none items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
                    >
                      {marcados}/{ids.length}
                      <ChevronDown className={`h-4 w-4 transition-transform ${aberto ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {aberto && (
                  <div className="mb-1 ml-6 flex flex-col border-l border-slate-200 pl-1.5 dark:border-slate-600">
                    {g.campos.map((c) => (
                      <Marcar key={c.id} marcado={campos.has(c.id)} onClick={() => alternar([c.id], !campos.has(c.id))}>{c.rotulo}</Marcar>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-700">
            <Marcar marcado={ocultarVazios} onClick={() => setOcultarVazios(!ocultarVazios)}>Esconder campos em branco</Marcar>
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-1 text-sm text-slate-600 dark:text-slate-300">
              Título da ficha
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                <button type="button" aria-pressed={titulo === 'topo'} onClick={() => setTitulo('topo')} className={`${classeModo(titulo === 'topo')} px-4`}>No topo</button>
                <button type="button" aria-pressed={titulo === 'meio'} onClick={() => setTitulo('meio')} className={`${classeModo(titulo === 'meio')} px-4`}>No meio</button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 border-t border-slate-200 bg-slate-100 p-4 md:min-h-0 md:overflow-y-auto md:overflow-x-hidden md:[scrollbar-gutter:stable] md:border-l md:border-t-0 dark:border-slate-700 dark:bg-slate-900">
          <div className={`w-full items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 ${amostra.length > 1 ? 'flex' : 'hidden'}`}>
            <button type="button" disabled={indice === 0} onClick={() => mostrar(indice - 1)} aria-label="Ficha anterior" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-0 truncate">Prévia: {membro?.fullName}</span>
            <button type="button" disabled={indice >= amostra.length - 1} onClick={() => mostrar(indice + 1)} aria-label="Próxima ficha" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {/* Folha A4 (794 x 1123 px) reduzida para caber no modal. */}
          <div className="h-[449px] w-[318px] flex-none overflow-hidden bg-white shadow-md md:h-[674px] md:w-[476px]">
            <iframe title="Prévia da ficha" sandbox="" srcDoc={previa} className="h-[1123px] w-[794px] origin-top-left scale-40 border-0 md:scale-60" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
        {erro && <p role="alert" className="mr-auto text-sm text-red-600 dark:text-red-400">{erro}</p>}
        {partes > 1 && (
          <label className="mr-auto flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            Imprimir em partes
            <select value={parte} onChange={(e) => setParte(Number(e.target.value))} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-white">
              {Array.from({ length: partes }, (_, i) => (
                <option key={i} value={i}>{i * FICHAS_POR_PARTE + 1} a {Math.min(total, (i + 1) * FICHAS_POR_PARTE)} de {total}</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">Cancelar</button>
        <button
          type="button"
          data-sem-permissao="confirmação do modal: só abre pela opção Ficha com foto, que já é marcada"
          onClick={() => void imprimir()}
          disabled={imprimindo || carregandoHistorico || (!foto && campos.size === 0 && !(comHistorico && secoes.size > 0))}
          className="flex items-center gap-2 rounded-lg bg-slate-800 px-5 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-50"
        >
          {imprimindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
          {imprimindo ? 'Preparando...' : `Imprimir ${contar(naParte, 'ficha', 'fichas')}`}
        </button>
      </div>
    </Moldura>
  );
}
