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
import { AlertTriangle, CheckCircle2, ChevronDown, FilterX, Loader2, Lock, Printer, Search, ShieldCheck, SlidersHorizontal, Smartphone, UserCheck, UserRound, Users, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { usePermissions } from '../../lib/usePermissions';
import { PrintModal } from '../../components/app-ui/shared/PrintModal';
import { CartoesTotais } from '../../components/app-ui/CartoesTotais';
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

const dataCls =
  'h-11 w-full rounded-xl border-[1.5px] border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300';

const cartaoCls = 'flex flex-[1_0_auto] items-center gap-2.5 rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white py-2 pl-2 pr-3.5 dark:border-slate-700 dark:bg-slate-800';
const botaoPaginaCls =
  'h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';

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

  return <AbaContas key={aba} aba={aba} novas={novas} onTrocar={setAba} onMudou={contarNovas} />;
}

function AbaContas({ aba, novas, onTrocar, onMudou }: { aba: AbaChave; novas: number | null; onTrocar: (a: AbaChave) => void; onMudou: () => void }) {
  const { canEdit } = usePermissions(perfilAtual());
  const podeImprimir = usePode()(PERM_IMPRIMIR);
  const podeAgir = canEdit('mobile_membros');
  const mostraAcesso = aba !== 'PENDENTE';

  // Campos vivos: não consultam nada sozinhos.
  const [q, setQ] = useState('');
  const [situacao, setSituacao] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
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
    setFiltrosAbertos(false);
    setRetrato({ q: q.trim(), situacao, de, ate });
    setVersao((v) => v + 1);
  };
  const limpar = () => { setQ(''); setSituacao(''); setDe(''); setAte(''); };

  const linhas = retrato ? dados.linhas : [];
  const paginas = Math.max(1, Math.ceil(dados.total / dados.pageSize));
  const marcadas = linhas.filter((r) => sel.includes(r.id as string)).map((r) => r.id as string);
  const todasMarcadas = linhas.length > 0 && marcadas.length === linhas.length;
  const qtdFiltros = [situacao, de || ate].filter(Boolean).length;
  const temFiltroLimpavel = qtdFiltros > 0 || q.trim() !== '';

  // Indicadores: contam as contas da página carregada (o Total é da consulta inteira).
  const contagem = (fn: (r: Row) => boolean) => linhas.filter(fn).length;
  const cartoes = [
    { rotulo: 'Total', valor: dados.total, Icone: Users, cor: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200', dica: 'Contas da consulta, na aba atual' },
    { rotulo: 'Usuários do sistema', valor: contagem((r) => !!r.usuarioSistema), Icone: ShieldCheck, cor: 'bg-[#e0f2fe] text-[#075985]', dica: 'Contas da página carregada' },
    { rotulo: 'Membros vinculados', valor: contagem((r) => r.situacao === 'MEMBRO'), Icone: UserCheck, cor: 'bg-[#dcfce7] text-[#166534]', dica: 'Contas da página carregada' },
    { rotulo: 'Visitantes', valor: contagem((r) => r.situacao === 'VISITANTE'), Icone: UserRound, cor: 'bg-[#fef3c7] text-[#92400e]', dica: 'Contas da página carregada' },
  ];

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

  const primeiro = linhas.length ? (pagina - 1) * dados.pageSize + 1 : 0;

  return (
    <div className="flex min-h-full flex-col bg-[#f4f6f8] text-slate-900 antialiased dark:bg-slate-900 dark:text-slate-100">
      {/* Cabeçalho */}
      <header className="flex items-center justify-between gap-3 border-b border-[#e8ecf1] bg-white px-4 py-3 md:px-7 md:py-3.5 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-slate-100 text-slate-700 md:h-10 md:w-10 dark:bg-slate-700 dark:text-slate-200">
            <Smartphone className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="hidden whitespace-nowrap text-xs text-slate-500 md:block dark:text-slate-400">Mobile</span>
            <span className="whitespace-nowrap text-[17px] font-bold">Contas do app</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" data-sem-permissao="bloqueado por usePode(PERM_IMPRIMIR): sem a chave aparece com cadeado e avisa" aria-disabled={!podeImprimir}
            disabled={imprimindo || !retrato || dados.total === 0}
            title={podeImprimir ? 'Imprimir' : 'Sem permissão para imprimir'}
            onClick={() => { if (!podeImprimir) { toast.error('Sem permissão para imprimir.'); return; } setImpressaoAberta(true); }}
            className={`flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 md:px-3.5 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 ${!podeImprimir ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {imprimindo ? <Loader2 className="h-4 w-4 animate-spin" /> : !podeImprimir ? <Lock className="h-4 w-4" /> : <Printer className="h-4 w-4" strokeWidth={2} />}
            <span className="hidden md:inline">{imprimindo ? 'Gerando...' : 'Imprimir'}</span>
          </button>
        </div>
      </header>

      <div className="box-border flex w-full flex-1 flex-col gap-3 px-3 pb-10 pt-3 md:px-7 md:pt-4">
        {/* Abas */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#e8ecf1] dark:border-slate-700">
          {ABAS.map((a) => (
            <button key={a.chave} type="button" onClick={() => onTrocar(a.chave)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-bold transition-colors ${
                aba === a.chave
                  ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}>
              {a.rotulo}{a.chave === 'PENDENTE' && novas !== null ? ` (${novas})` : ''}
            </button>
          ))}
        </div>

        {/* Busca + números */}
        <div className="flex flex-wrap items-stretch gap-3">
          <div className="flex min-w-0 flex-[1_1_380px] gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={2} />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') buscar(); }}
                placeholder="Nome ou e-mail"
                className="h-full min-h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white pl-12 pr-3.5 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-900 focus:shadow-[0_0_0_4px_rgba(15,23,42,.08)] dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltrosAbertos(true)}
              title="Filtros"
              className={`flex min-h-[52px] flex-none items-center gap-2 rounded-2xl border-[1.5px] bg-white px-[15px] text-sm font-semibold text-slate-900 hover:border-slate-900 md:px-[18px] dark:bg-slate-800 dark:text-white ${
                qtdFiltros ? 'border-slate-900 dark:border-slate-300' : 'border-slate-200 dark:border-slate-600'
              }`}
            >
              <SlidersHorizontal className="h-[19px] w-[19px]" strokeWidth={2} />
              <span className="hidden md:inline">Filtros</span>
              {qtdFiltros > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1.5 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">
                  {qtdFiltros}
                </span>
              )}
            </button>
            {temFiltroLimpavel && (
              <button
                type="button"
                onClick={limpar}
                title="Limpar filtros (aplica no Buscar)"
                aria-label="Limpar filtros"
                className="grid min-h-[52px] w-[52px] flex-none place-items-center rounded-2xl border-[1.5px] border-slate-200 bg-white text-slate-600 hover:border-slate-900 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
              >
                <FilterX className="h-[19px] w-[19px]" strokeWidth={2} />
              </button>
            )}
            {/* Consulta explícita: nada é buscado até clicar aqui (ou Enter na busca). */}
            <button
              type="button"
              onClick={buscar}
              disabled={carregando}
              title="Buscar"
              className="flex min-h-[52px] flex-none items-center gap-2 rounded-2xl bg-slate-900 px-[15px] text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 md:px-[18px] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {carregando ? <Loader2 className="h-[19px] w-[19px] animate-spin" /> : <Search className="h-[19px] w-[19px]" strokeWidth={2.2} />}
              <span className="hidden md:inline">{carregando ? 'Buscando...' : 'Buscar'}</span>
            </button>
          </div>
          <CartoesTotais>
            {cartoes.map(({ rotulo, valor, Icone, cor, dica }) => (
              <div key={rotulo} title={dica} className={cartaoCls}>
                <span className={`grid h-[38px] w-[38px] flex-none place-items-center rounded-xl ${cor}`}>
                  <Icone className="h-[19px] w-[19px]" strokeWidth={1.8} />
                </span>
                <span className="flex flex-col">
                  <span className="text-[19px] font-extrabold leading-[1.15] tracking-[-.02em]">{retrato ? valor : '—'}</span>
                  <span className="whitespace-nowrap text-xs font-semibold text-slate-500 dark:text-slate-400">{rotulo}</span>
                </span>
              </div>
            ))}
          </CartoesTotais>
        </div>

        {erro && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {erro}
          </div>
        )}

        {marcadas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e8ecf1] bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800">
            <span className="font-bold">{marcadas.length} {marcadas.length === 1 ? 'selecionada' : 'selecionadas'}</span>
            <div className="flex-1" />
            {(['aprovar', 'recusar'] as const).map((a) => (
              <button key={a} type="button" data-sem-permissao="bloqueado por canEdit(mobile_membros): sem permissão aparece com cadeado e avisa" disabled={aplicando} aria-disabled={!podeAgir} onClick={() => pedir(a)}
                className={`flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] px-3.5 text-sm font-semibold text-white disabled:opacity-60 ${!podeAgir ? 'opacity-50 cursor-not-allowed ' : ''}${a === 'recusar' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                {!podeAgir ? <Lock className="h-4 w-4" /> : a === 'recusar' ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                {a === 'aprovar' ? 'Aprovar' : 'Recusar'}
              </button>
            ))}
            <button type="button" onClick={() => setSel([])} className="h-10 px-2 text-sm font-semibold text-slate-500 hover:underline">Limpar seleção</button>
          </div>
        )}

        {!retrato ? (
          <section className="flex flex-col items-center gap-1.5 rounded-[18px] border border-[#e8ecf1] bg-white px-6 py-14 text-center md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
            <span className="mb-2 grid h-12 w-12 place-items-center rounded-2xl bg-[#f1f5f9] text-slate-500 dark:bg-slate-700 dark:text-slate-300">
              <Search className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <span className="text-base font-bold">Ajuste os filtros e clique em Buscar</span>
            <span className="text-sm text-slate-500 dark:text-slate-400">A lista carrega apenas as contas que você escolher.</span>
          </section>
        ) : (
          <section className="relative overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
            {carregando && linhas.length > 0 && (
              <div className="absolute inset-0 z-20 flex items-start justify-center bg-white/60 pt-24 backdrop-blur-[1px] dark:bg-slate-900/60">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-md dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Atualizando lista...
                </div>
              </div>
            )}
            {carregando && linhas.length === 0 ? (
              <div className="flex items-center justify-center px-6 py-14 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : linhas.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-6 py-14 text-center">
                <span className="text-base font-bold">Nenhuma conta encontrada.</span>
                <span className="text-sm text-slate-500 dark:text-slate-400">Tente outro nome ou remova algum filtro.</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input type="checkbox" className="h-4 w-4 accent-slate-900" title="Selecionar a página" checked={todasMarcadas}
                          onChange={(e) => setSel(e.target.checked ? linhas.map((r) => r.id as string) : [])} />
                      </th>
                      <th className={thCls}>Nome</th>
                      <th className={thCls}>E-mail</th>
                      <th className={thCls}>Igreja</th>
                      <th className={thCls}>Situação</th>
                      <th className={thCls}>Criada em</th>
                      {mostraAcesso && <th className={thCls}>Acesso</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((r) => (
                      <tr key={r.id} className="border-t border-[#f1f5f9] align-top transition-colors first:border-t-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
                        <td className="w-10 px-4 py-3">
                          <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={sel.includes(r.id as string)}
                            onChange={(e) => setSel((s) => (e.target.checked ? [...s, r.id as string] : s.filter((x) => x !== r.id)))} />
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-[15px] font-bold">{r.nome || '—'}</span>
                          {r.usuarioSistema && (
                            <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-bold text-[#075985]">Usuário do sistema</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{r.email || <span className="text-slate-400">—</span>}</td>
                        <td className="px-4 py-3 text-[13px] font-semibold">{r.igreja || <span className="font-normal text-slate-400">—</span>}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-[13px]">{ROTULO_SITUACAO[r.situacao] ?? '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{dataHoraBr(r.criadoEm)}</td>
                        {mostraAcesso && (
                          <td className="px-4 py-3 text-[13px]">
                            <span className="font-bold">{ROTULO_ACESSO[r.acesso] ?? '—'}</span>
                            {r.acessoMotivo && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.acessoMotivo}</span>}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Rodapé: contagem, linhas por página e páginas */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <span>
                {dados.total} {dados.total === 1 ? 'registro' : 'registros'} · página {Math.min(pagina, paginas)} de {paginas}
                {linhas.length > 0 ? ` · exibindo ${primeiro} a ${primeiro + linhas.length - 1}` : ''}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2">
                  <span className="hidden sm:inline">Linhas por página</span>
                  <span className="relative">
                    <select
                      value={tamanho}
                      onChange={(e) => { setPagina(1); setSel([]); setTamanho(Number(e.target.value)); }}
                      title="Linhas por página"
                      className="h-[34px] appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-semibold text-slate-700 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {TAMANHOS.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  </span>
                </label>
                <button type="button" disabled={pagina <= 1} onClick={() => { setSel([]); setPagina((p) => p - 1); }} className={botaoPaginaCls}>Anterior</button>
                <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">
                  {Math.min(pagina, paginas)}
                </span>
                <span className="text-[13px]">de {paginas}</span>
                <button type="button" disabled={pagina >= paginas} onClick={() => { setSel([]); setPagina((p) => p + 1); }} className={botaoPaginaCls}>Próxima</button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Painel de filtros: edita os campos vivos; "Buscar" aplica. */}
      {filtrosAbertos && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setFiltrosAbertos(false)} />
          <aside className="relative flex h-full w-[min(440px,100%)] flex-col bg-white shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] dark:bg-slate-800">
            <div className="flex items-center gap-3.5 border-b border-[#eef2f6] px-[22px] py-5 dark:border-slate-700">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                <SlidersHorizontal className="h-[22px] w-[22px]" strokeWidth={2} />
              </span>
              <div className="flex flex-1 flex-col gap-0.5">
                <span className="text-lg font-extrabold">Filtros</span>
                <span className="text-[13px] text-slate-500 dark:text-slate-400">Refine quem aparece na lista</span>
              </div>
              <button type="button" onClick={() => setFiltrosAbertos(false)} aria-label="Fechar"
                className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto p-[22px]">
              <div className="flex flex-col gap-2.5">
                <span className="text-xs font-bold tracking-[.06em] text-slate-500 dark:text-slate-400">SITUAÇÃO</span>
                <div className="flex flex-wrap gap-2">
                  {[['', 'Todas'] as [string, string], ...SITUACOES].map(([k, r]) => (
                    <button key={k || 'todas'} type="button" onClick={() => setSituacao(k)}
                      className={`h-10 rounded-xl border-[1.5px] px-3.5 text-sm font-semibold ${
                        situacao === k ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                      }`}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                <span className="text-xs font-bold tracking-[.06em] text-slate-500 dark:text-slate-400">CRIADA EM</span>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">De
                    <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={dataCls} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Até
                    <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={dataCls} />
                  </label>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-[#eef2f6] px-[22px] py-4 dark:border-slate-700">
              <button type="button" onClick={limpar} className="h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Limpar</button>
              <div className="flex-1" />
              <button type="button" onClick={buscar} className="flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                <Search className="h-4 w-4" strokeWidth={2.2} /> Buscar
              </button>
            </div>
          </aside>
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
          <div className="w-full max-w-md space-y-3 rounded-[18px] bg-white p-5 shadow-2xl dark:bg-slate-800" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 dark:text-white">Recusar {marcadas.length} {marcadas.length === 1 ? 'conta' : 'contas'}</h3>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Motivo (obrigatório)
              <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus
                className="mt-1 w-full rounded-xl border-[1.5px] border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-white" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAcaoPendente(null)} disabled={aplicando} className="h-10 rounded-[10px] px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700">Cancelar</button>
              <button type="button" data-sem-permissao="confirmação do modal; quem abre já passou pelo botão Recusar bloqueado" onClick={() => void aplicar('recusar')} disabled={aplicando || !motivo.trim()}
                className="flex h-10 items-center gap-2 rounded-[10px] bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                {aplicando && <Loader2 className="h-4 w-4 animate-spin" />} Recusar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
