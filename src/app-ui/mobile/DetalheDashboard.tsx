/**
 * Menu Mobile › Painel › clique num gráfico ou número: painel lateral com as
 * contas por trás daquele valor (/api/mobile/dashboard/pessoas), no padrão de
 * tabelas do sistema (25 por página, imprimir) e com exportar Excel.
 *
 * A coluna "Motivo" diz por que a pessoa entrou no número (data do login, da
 * criação, quantas ações...). Clicar na linha abre os dados da conta.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import * as XLSX from 'xlsx';
import { AlertTriangle, ChevronDown, ExternalLink, FileSpreadsheet, Loader2, Lock, Printer, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { PrintModal } from '../../components/app-ui/shared/PrintModal';
import { printReport, type PrintOrientation } from '../../lib/printReport';
import { usePode } from '../../lib/permissoes/Permissao';
import { definirPermissao } from '../../lib/permissoes/definir';
import { api } from './api';

/** Imprimir e exportar a lista do detalhe. Herdam o "Ver" do Painel. */
export const PERM_IMPRIMIR = definirPermissao({ chave: 'mobile_painel.painel.imprimir_detalhe', rotulo: 'Imprimir — detalhe do dashboard', herda: 'mobile_painel.view' });
export const PERM_EXPORTAR = definirPermissao({ chave: 'mobile_painel.painel.exportar_detalhe', rotulo: 'Exportar Excel — detalhe do dashboard', herda: 'mobile_painel.view' });

export interface AlvoDetalhe { dim: string; valor: string; titulo: string }

interface Pessoa {
  id: string; memberId: string | null; nome: string; email: string | null; celular: string | null;
  igreja: string; sexo: string; faixa: string | null; idade: number | null; acesso: string; acessoMotivo: string | null;
  criadoEm: string | null; ultimoLogin: string | null; ultimoSinal: string | null; aparelho: string | null;
  motivoEm: string | null; motivoQtd: number | null;
}

const SEXO: Record<string, string> = { MASCULINO: 'Masculino', FEMININO: 'Feminino', M: 'Masculino', F: 'Feminino', VISITANTE: '—', NAO_INFORMADO: 'Não informado' };
const ACESSO: Record<string, string> = { PENDENTE: 'Aguardando', APROVADO: 'Aprovada', RECUSADO: 'Recusada' };
const ACAO: Record<string, [string, string]> = {
  solicitacoes: ['solicitação', 'solicitações'], contribuicoes: ['dízimo/oferta', 'dízimos/ofertas'], pedidos: ['pedido', 'pedidos'],
  ingressos: ['ingresso', 'ingressos'], leituras: ['aviso lido', 'avisos lidos'], jogos: ['partida', 'partidas'],
};
const TAMANHOS = [25, 50, 100, 200];
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';
const botaoPaginaCls =
  'h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';

function dh(v: string | null): string {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
}

/** Por que a pessoa está neste número. */
function motivo(dim: string, valor: string, p: Pessoa): string {
  switch (dim) {
    case 'todas': case 'criadas_mes': case 'criadas_dia': case 'criadas_ate': case 'igreja': return `Conta criada em ${dh(p.motivoEm)}`;
    case 'entraram_mes': case 'entradas_dia': case 'igreja_entraram': return `Último login em ${dh(p.motivoEm)}`;
    case 'ativos_agora': case 'ativos_7d': return `Ativo no app em ${dh(p.motivoEm)}`;
    case 'hora': return `Ativo às ${dh(p.motivoEm)}`;
    case 'aparelho': return `Usou ${p.aparelho ?? 'aparelho'} em ${dh(p.motivoEm)}`;
    case 'sexo': return p.sexo === 'VISITANTE' ? 'Sem cadastro de membro' : `Cadastro do membro: ${SEXO[p.sexo] ?? p.sexo}`;
    case 'faixa': return p.idade == null ? 'Sem data de nascimento no cadastro' : `${p.idade} anos`;
    case 'acesso':
      if (p.acesso === 'RECUSADO') return `Recusada${p.acessoMotivo ? `: ${p.acessoMotivo}` : ''}`;
      if (p.acesso === 'APROVADO') return `Aprovada em ${dh(p.motivoEm)}`;
      return `Aguardando desde ${dh(p.criadoEm)}`;
    case 'vinculo': return p.memberId ? 'Ligada ao cadastro de membro' : 'Sem cadastro de membro';
    case 'acao': {
      const [um, varios] = ACAO[valor] ?? ['ação', 'ações'];
      const q = p.motivoQtd ?? 0;
      return `${q} ${q === 1 ? um : varios} no mês (última em ${dh(p.motivoEm)})`;
    }
    default: return '';
  }
}

export default function DetalheDashboard({ mes, alvo, onFechar }: { mes: string; alvo: AlvoDetalhe; onFechar: () => void }) {
  const pode = usePode();
  const podeImprimir = pode(PERM_IMPRIMIR);
  const podeExportar = pode(PERM_EXPORTAR);
  const [linhas, setLinhas] = useState<Pessoa[] | null>(null);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(25);
  const [aberta, setAberta] = useState<string | null>(null);
  const [impressao, setImpressao] = useState(false);

  useEffect(() => {
    let vivo = true;
    const q = new URLSearchParams({ mes, dim: alvo.dim, valor: alvo.valor });
    api<{ linhas: Pessoa[]; total: number }>(`dashboard/pessoas?${q}`)
      .then((r) => { if (vivo) { setLinhas(r.linhas); setTotal(r.total); } })
      .catch((e) => { if (vivo) setErro((e as Error).message); });
    return () => { vivo = false; };
  }, [mes, alvo.dim, alvo.valor]);

  useEffect(() => {
    // Com o diálogo de impressão aberto, o Esc é dele: não fecha o painel.
    if (impressao) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onFechar, impressao]);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const l = linhas ?? [];
    return t ? l.filter((p) => `${p.nome} ${p.email ?? ''} ${p.celular ?? ''} ${p.igreja}`.toLowerCase().includes(t)) : l;
  }, [linhas, busca]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / tamanho));
  const atual = Math.min(pagina, paginas);
  const pagLinhas = filtradas.slice((atual - 1) * tamanho, atual * tamanho);

  const colunas = [
    { value: 'nome', label: 'Nome' }, { value: 'igreja', label: 'Igreja' }, { value: 'sexo', label: 'Sexo' },
    { value: 'idade', label: 'Idade' }, { value: 'situacao', label: 'Situação' }, { value: 'motivo', label: 'Motivo' },
    { value: 'email', label: 'E-mail' }, { value: 'celular', label: 'Celular' }, { value: 'criadaEm', label: 'Criada em' },
    { value: 'ultimoLogin', label: 'Último login' }, { value: 'aparelho', label: 'Aparelho' },
  ];
  const texto = (p: Pessoa): Record<string, string> => ({
    nome: p.nome, igreja: p.igreja, sexo: SEXO[p.sexo] ?? p.sexo, idade: p.idade == null ? '' : String(p.idade),
    situacao: `${ACESSO[p.acesso] ?? p.acesso}${p.memberId ? ' · membro' : ' · visitante'}`, motivo: motivo(alvo.dim, alvo.valor, p),
    email: p.email ?? '', celular: p.celular ?? '', criadaEm: dh(p.criadoEm), ultimoLogin: dh(p.ultimoLogin), aparelho: p.aparelho ?? '',
  });

  const imprimir = (orientacao: PrintOrientation, ordem: string, cols: string[]) => {
    setImpressao(false);
    const rows = filtradas.map(texto);
    if (ordem) rows.sort((a, b) => (a[ordem] ?? '').localeCompare(b[ordem] ?? '', 'pt-BR', { numeric: true, sensitivity: 'base' }));
    printReport({
      title: alvo.titulo,
      subtitle: `${rows.length} ${rows.length === 1 ? 'conta' : 'contas'} · App da igreja`,
      orientation: orientacao,
      columns: colunas.filter((c) => cols.includes(c.value)).map((c) => ({ key: c.value, label: c.label })),
      rows,
    });
  };

  const exportar = () => {
    if (!podeExportar) { toast.error('Sem permissão para exportar.'); return; }
    const rows = filtradas.map((p) => Object.fromEntries(colunas.map((c) => [c.label, texto(p)[c.value]])));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contas');
    XLSX.writeFile(wb, `app-${alvo.dim}-${mes}.xlsx`);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onFechar} />
      <aside className="relative flex h-full w-[min(1100px,100%)] flex-col bg-[#f4f6f8] shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-[#eef2f6] bg-white px-5 py-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs text-slate-500 dark:text-slate-400">Pessoas por trás do número</span>
            <h2 className="truncate text-lg font-extrabold">{alvo.titulo}</h2>
          </div>
          <button type="button" data-sem-permissao="bloqueado por usePode(PERM_IMPRIMIR): sem a chave aparece com cadeado e avisa" aria-disabled={!podeImprimir}
            disabled={!filtradas.length}
            onClick={() => { if (!podeImprimir) { toast.error('Sem permissão para imprimir.'); return; } setImpressao(true); }}
            className={`flex h-10 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 ${!podeImprimir ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {podeImprimir ? <Printer className="h-4 w-4" /> : <Lock className="h-4 w-4" />}<span className="hidden sm:inline">Imprimir</span>
          </button>
          <button type="button" data-sem-permissao="bloqueado por usePode(PERM_EXPORTAR): sem a chave aparece com cadeado e avisa" aria-disabled={!podeExportar}
            disabled={!filtradas.length} onClick={exportar}
            className={`flex h-10 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 ${!podeExportar ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {podeExportar ? <FileSpreadsheet className="h-4 w-4" /> : <Lock className="h-4 w-4" />}<span className="hidden sm:inline">Excel</span>
          </button>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 md:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
            <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Filtrar por nome, e-mail, celular ou igreja"
              className="h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white pl-12 pr-3.5 text-[15px] outline-none placeholder:text-slate-400 focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300" />
          </div>

          {linhas && total > linhas.length && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" /> São {total} contas; a lista mostra as {linhas.length} mais recentes (impressão e Excel também).
            </div>
          )}
          {erro && (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {erro}
            </div>
          )}

          <section className="overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white dark:border-slate-700 dark:bg-slate-800">
            {!linhas && !erro ? (
              <div className="flex justify-center px-6 py-14 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : !linhas ? null : !pagLinhas.length ? (
              <div className="px-6 py-14 text-center text-base font-bold">Nenhuma conta.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className={thCls}>Nome</th><th className={thCls}>Igreja</th><th className={thCls}>Sexo</th>
                      <th className={thCls}>Idade</th><th className={thCls}>Situação</th><th className={thCls}>Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagLinhas.map((p) => (
                      <Fragment key={p.id}>
                        <tr onClick={() => setAberta(aberta === p.id ? null : p.id)}
                          className="cursor-pointer border-t border-[#f1f5f9] align-top transition-colors first:border-t-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-1.5 text-[15px] font-bold">
                              <ChevronDown className={`h-4 w-4 flex-none text-slate-400 transition-transform ${aberta === p.id ? '' : '-rotate-90'}`} />{p.nome || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[13px] font-semibold">{p.igreja}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px]">{SEXO[p.sexo] ?? p.sexo}</td>
                          <td className="px-4 py-3 text-[13px]">{p.idade ?? '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-[13px]">{ACESSO[p.acesso] ?? p.acesso}<span className="block text-xs text-slate-500 dark:text-slate-400">{p.memberId ? 'Membro' : 'Visitante'}</span></td>
                          <td className="px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{motivo(alvo.dim, alvo.valor, p)}</td>
                        </tr>
                        {aberta === p.id && (
                          <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                            <td colSpan={6} className="px-4 pb-4 pt-1">
                              <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
                                {[['E-mail', p.email], ['Celular', p.celular], ['Conta criada em', dh(p.criadoEm)],
                                  ['Último login', dh(p.ultimoLogin)], ['Último sinal do app', dh(p.ultimoSinal)], ['Aparelho', p.aparelho],
                                  ['Faixa etária', p.faixa], ['Observação do acesso', p.acessoMotivo]].map(([k, v]) => (
                                  <div key={k as string}><dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{k}</dt><dd className="font-medium">{v || '—'}</dd></div>
                                ))}
                              </dl>
                              {p.memberId && (
                                <Link to={`/app-ui/members/${p.memberId}`} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold underline-offset-2 hover:underline">
                                  <ExternalLink className="h-4 w-4" /> Abrir cadastro do membro
                                </Link>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <span>{filtradas.length} {filtradas.length === 1 ? 'conta' : 'contas'} · página {atual} de {paginas}</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2">
                  <span className="hidden sm:inline">Linhas por página</span>
                  <span className="relative">
                    <select value={tamanho} onChange={(e) => { setPagina(1); setTamanho(Number(e.target.value)); }} title="Linhas por página"
                      className="h-[34px] appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-semibold text-slate-700 outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                      {TAMANHOS.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  </span>
                </label>
                <button type="button" disabled={atual <= 1} onClick={() => setPagina(atual - 1)} className={botaoPaginaCls}>Anterior</button>
                <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">{atual}</span>
                <span>de {paginas}</span>
                <button type="button" disabled={atual >= paginas} onClick={() => setPagina(atual + 1)} className={botaoPaginaCls}>Próxima</button>
              </div>
            </div>
          </section>
        </div>
      </aside>

      {impressao && (
        <PrintModal open onClose={() => setImpressao(false)} onPrint={(o, ord, cs) => imprimir(o, ord, cs)}
          sortOptions={[{ value: '', label: 'Como está na tela' }, ...colunas]}
          columnOptions={colunas.map((c) => ({ ...c, defaultChecked: ['nome', 'igreja', 'sexo', 'idade', 'situacao', 'motivo'].includes(c.value) }))}
          defaultOrientation="landscape" />
      )}
    </div>
  );
}
