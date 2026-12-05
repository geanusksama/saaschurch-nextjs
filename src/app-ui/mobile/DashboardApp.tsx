/**
 * Menu Mobile › Painel › abas do dashboard de uso do app (um mês por vez).
 * Dados de /api/mobile/dashboard (regras e fontes em src/lib/mobile/dashboard.ts).
 *
 * Cores: paleta categórica de ordem fixa (validada para daltonismo, claro e
 * escuro). Toda fatia/série tem legenda com o número escrito: nada depende só da cor.
 * Clicar numa barra, fatia, ponto ou número chama `onEscolher` com o detalhe
 * (dim/valor de /api/mobile/dashboard/pessoas), que a tela abre em DetalheDashboard.
 */
import { useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart,
  PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CalendarDays, Clock, Loader2, Lock, LogIn, UserPlus, Users } from 'lucide-react';
import { definirPermissao } from '../../lib/permissoes/definir';
import { api } from './api';
import type { AlvoDetalhe } from './DetalheDashboard';

/** As abas de gráficos aparecem para quem tem a chave; herda o "Ver" do Painel. */
export const PERM_DASHBOARD = definirPermissao({ chave: 'mobile_painel.painel.dashboard', rotulo: 'Dashboard de uso do app', herda: 'mobile_painel.view' });

export type AbaDashboard = 'acessos' | 'contas' | 'perfil' | 'igrejas' | 'engajamento';
export const ABAS_DASHBOARD: [AbaDashboard, string][] = [
  ['acessos', 'Acessos'], ['contas', 'Contas'], ['perfil', 'Perfil'], ['igrejas', 'Igrejas'], ['engajamento', 'Engajamento'],
];

export interface Dados {
  mes: string;
  contas: { total: number; criadasMes: number; pendentes: number; aprovadas: number; recusadas: number; membros: number; visitantes: number };
  criadasDia: { dia: string; qtd: number }[];
  porIgreja: { igreja: string; contas: number; criadasMes: number }[];
  sexo: { sexo: string; qtd: number }[];
  idade: { faixa: string; qtd: number }[];
  engajamento: Record<string, number>;
  uso: null | {
    entraramMes: number; ativosAgora: number; ativos7d: number;
    entradasDia: { dia: string; qtd: number }[];
    horas: { hora: number; qtd: number }[];
    aparelhos: { aparelho: string; qtd: number }[];
    entraramIgreja: { igreja: string; qtd: number }[];
  };
}

/** Ponto de um gráfico: rótulo, número e o detalhe que o clique abre. */
interface Ponto { rotulo: string; qtd: number; alvo?: AlvoDetalhe }
type Escolher = (alvo: AlvoDetalhe) => void;

// ── cores ──────────────────────────────────────────────────────────────────
const SERIE_CLARO = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SERIE_ESCURO = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

function assinarTema(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
}
function useCores() {
  const escuro = useSyncExternalStore(assinarTema, () => document.documentElement.classList.contains('dark'), () => false);
  return {
    serie: escuro ? SERIE_ESCURO : SERIE_CLARO,
    grade: escuro ? '#334155' : '#e2e8f0',
    texto: escuro ? '#94a3b8' : '#64748b',
    forte: escuro ? '#e2e8f0' : '#334155',
    fundo: escuro ? '#1e293b' : '#ffffff',
  };
}

// ── rótulos ────────────────────────────────────────────────────────────────
const ROTULO_SEXO: Record<string, string> = { MASCULINO: 'Homens', FEMININO: 'Mulheres', M: 'Homens', F: 'Mulheres', VISITANTE: 'Visitantes', NAO_INFORMADO: 'Não informado' };
const ORDEM_IDADE = ['Até 17', '18–29', '30–44', '45–59', '60+', 'Não informado'];
const ENGAJ: [string, string][] = [
  ['solicitacoes', 'Solicitações'], ['contribuicoes', 'Dízimos/ofertas'], ['pedidos', 'Pedidos'],
  ['ingressos', 'Ingressos'], ['leituras', 'Avisos lidos'], ['jogos', 'Jogos'],
];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Navegador sem seletor de mês vira caixa de texto: só aceita AAAA-MM completo. */
const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

export function mesAtual(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}

function nomeMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/** Todos os dias do mês, com zero onde não houve nada; cada dia leva o detalhe do clique. */
function diasDoMes(mes: string, linhas: { dia: string; qtd: number }[], dim: string, titulo: string): Ponto[] {
  const [a, m] = mes.split('-').map(Number);
  const total = new Date(a, m, 0).getDate();
  const mapa = new Map(linhas.map((l) => [l.dia, l.qtd]));
  return Array.from({ length: total }, (_, i) => {
    const d = `${mes}-${String(i + 1).padStart(2, '0')}`;
    return { rotulo: String(i + 1), qtd: mapa.get(d) ?? 0, alvo: { dim, valor: d, titulo: `${titulo} em ${i + 1} de ${nomeMes(mes)}` } };
  });
}

// ── dados ──────────────────────────────────────────────────────────────────
/** Busca o mês escolhido; só devolve dados daquele mês (troca de mês ou erro não deixam o anterior na tela). */
export function useDashboard(mes: string, ativo: boolean) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [respondido, setRespondido] = useState<string | null>(null);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    api<Dados>(`dashboard?mes=${mes}`)
      .then((r) => { if (vivo) { setDados(r); setErro(null); } })
      .catch((e) => { if (vivo) setErro((e as Error).message); })
      .finally(() => { if (vivo) setRespondido(mes); });
    return () => { vivo = false; };
  }, [mes, ativo]);

  return {
    d: dados && dados.mes === mes ? dados : null,
    erro: respondido === mes ? erro : null,
    carregando: ativo && respondido !== mes,
  };
}

// ── peças visuais ──────────────────────────────────────────────────────────
export function SeletorMes({ mes, onMudar, carregando }: { mes: string; onMudar: (m: string) => void; carregando: boolean }) {
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
      <CalendarDays className="h-4 w-4" /> Mês
      <input type="month" value={mes} max={mesAtual()} onChange={(e) => { if (MES_VALIDO.test(e.target.value)) onMudar(e.target.value); }}
        className="h-10 rounded-xl border-[1.5px] border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
      {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
    </label>
  );
}

function Cartao({ titulo, sub, children, vazio, className = '', bloqueado }: { titulo: string; sub?: string; children: ReactNode; vazio?: boolean; className?: string; bloqueado?: boolean }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 rounded-[18px] border border-[#e8ecf1] bg-white p-4 md:p-5 dark:border-slate-700 dark:bg-slate-800 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold">{titulo}</h3>
          {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
        </div>
        {!vazio && (bloqueado
          ? <span className="flex items-center gap-1 whitespace-nowrap text-[11px] text-slate-400"><Lock className="h-3 w-3" /> Lista de pessoas bloqueada</span>
          : <span className="whitespace-nowrap text-[11px] text-slate-400">Clique para ver as pessoas</span>)}
      </div>
      {vazio ? <p className="py-12 text-center text-sm text-slate-400">Nada neste período.</p> : children}
    </section>
  );
}

function Numero({ rotulo, valor, Icone, nota, onClick, bloqueado }: {
  rotulo: string; valor: number | string; Icone: ComponentType<{ className?: string; strokeWidth?: number }>; nota?: string; onClick?: () => void; bloqueado?: boolean;
}) {
  return (
    <div title={nota ?? (bloqueado && onClick ? 'Sem permissão para ver as contas do app' : undefined)} className="flex">
    <button type="button" onClick={onClick} disabled={!onClick} aria-disabled={bloqueado}
      className="relative flex flex-1 items-center gap-3 rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white p-3 text-left transition-colors hover:border-slate-900 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-300">
      {bloqueado && onClick && <Lock className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />}
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
        <Icone className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[22px] font-extrabold leading-tight tracking-[-.02em]">{valor}</span>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{rotulo}</span>
      </span>
    </button>
    </div>
  );
}

/** Tooltip em cartão: título + uma linha por série com o número. */
interface ItemDica { name?: string | number; value?: unknown; color?: string; payload?: { fill?: string } }
function Dica({ active, payload, label, titulo }: { active?: boolean; payload?: ItemDica[]; label?: string | number; titulo?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-600 dark:bg-slate-800">
      {label !== undefined && label !== '' && <p className="mb-1 font-bold text-slate-900 dark:text-white">{titulo ? titulo(String(label)) : label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color ?? p.payload?.fill }} />
          <span className="flex-1">{p.name}</span>
          <span className="font-bold text-slate-900 dark:text-white">{String(p.value)}</span>
        </p>
      ))}
      <p className="mt-1 text-[10px] text-slate-400">Clique para ver a lista</p>
    </div>
  );
}

/** Clique no gráfico cartesiano/radar: usa o índice do ponto sob o cursor. */
function cliqueNoPonto(dados: Ponto[], onEscolher?: Escolher) {
  return (estado: { activeTooltipIndex?: number | string | null } | null) => {
    const i = Number(estado?.activeTooltipIndex);
    const p = Number.isInteger(i) ? dados[i] : undefined;
    if (p?.alvo && p.qtd > 0) onEscolher?.(p.alvo);
  };
}

/** Rosca com o total no centro e legenda clicável ao lado (nome, número e %). */
function Rosca({ fatias, centro, onEscolher }: { fatias: Ponto[]; centro: string; onEscolher?: Escolher }) {
  const c = useCores();
  const total = fatias.reduce((s, f) => s + f.qtd, 0);
  const dados = fatias.map((f, i) => ({ ...f, fill: c.serie[i % c.serie.length] }));
  const escolher = (f: Ponto) => { if (f.alvo && f.qtd > 0) onEscolher?.(f.alvo); };
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-48 w-48 flex-none">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<Dica />} />
            <Pie data={dados} dataKey="qtd" nameKey="rotulo" innerRadius="62%" outerRadius="95%" paddingAngle={dados.length > 1 ? 2 : 0}
              stroke={c.fundo} strokeWidth={2} cornerRadius={4} isAnimationActive={false} className="cursor-pointer"
              onClick={(_, i) => escolher(dados[i])}>
              {dados.map((f) => <Cell key={f.rotulo} fill={f.fill} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold">{total}</span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{centro}</span>
        </div>
      </div>
      <ul className="flex w-full flex-col gap-1 text-sm">
        {dados.map((f) => (
          <li key={f.rotulo}>
            <button type="button" onClick={() => escolher(f)} disabled={!f.qtd}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 disabled:pointer-events-none dark:hover:bg-slate-700/50">
              <span className="h-3 w-3 flex-none rounded-[4px]" style={{ background: f.fill }} />
              <span className="flex-1 text-slate-700 dark:text-slate-300">{f.rotulo}</span>
              <span className="font-bold">{f.qtd}</span>
              <span className="w-11 text-right text-xs text-slate-500 dark:text-slate-400">{total ? Math.round((f.qtd / total) * 100) : 0}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const margem = { top: 10, right: 8, left: -22, bottom: 0 };

/** Área com degradê (uma série). */
function Areas({ dados, nome, titulo, onEscolher }: { dados: Ponto[]; nome: string; titulo?: (l: string) => string; onEscolher?: Escolher }) {
  const c = useCores();
  const id = `grad-${nome.replace(/\W/g, '')}`;
  return (
    <div className="h-60 cursor-pointer">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={dados} margin={margem} onClick={cliqueNoPonto(dados, onEscolher)}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.serie[0]} stopOpacity={0.35} />
              <stop offset="100%" stopColor={c.serie[0]} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.grade} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} />
          <Tooltip content={<Dica titulo={titulo} />} cursor={{ stroke: c.grade }} />
          <Area type="monotone" dataKey="qtd" name={nome} stroke={c.serie[0]} strokeWidth={2} fill={`url(#${id})`}
            activeDot={{ r: 5, stroke: c.fundo, strokeWidth: 2 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Linha com pontos (uma série). */
function Linha({ dados, nome, cor = 0, titulo, onEscolher }: { dados: Ponto[]; nome: string; cor?: number; titulo?: (l: string) => string; onEscolher?: Escolher }) {
  const c = useCores();
  return (
    <div className="h-60 cursor-pointer">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={margem} onClick={cliqueNoPonto(dados, onEscolher)}>
          <CartesianGrid vertical={false} stroke={c.grade} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} />
          <Tooltip content={<Dica titulo={titulo} />} cursor={{ stroke: c.grade }} />
          <Line type="monotone" dataKey="qtd" name={nome} stroke={c.serie[cor]} strokeWidth={2} dot={{ r: 3, fill: c.serie[cor], strokeWidth: 0 }}
            activeDot={{ r: 5, stroke: c.fundo, strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Colunas verticais (ordinal). */
function Colunas({ dados, nome, cor = 0, onEscolher }: { dados: Ponto[]; nome: string; cor?: number; onEscolher?: Escolher }) {
  const c = useCores();
  return (
    <div className="h-60 cursor-pointer">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ ...margem, top: 18 }} onClick={cliqueNoPonto(dados, onEscolher)}>
          <CartesianGrid vertical={false} stroke={c.grade} strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.texto }} tickLine={false} axisLine={false} />
          <Tooltip content={<Dica />} cursor={{ fill: c.grade, opacity: 0.4 }} />
          <Bar dataKey="qtd" name={nome} fill={c.serie[cor]} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            <LabelList dataKey="qtd" position="top" style={{ fontSize: 11, fontWeight: 700, fill: c.forte }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranking em barras horizontais. */
function Ranking({ dados, nome, cor = 0, onEscolher }: { dados: Ponto[]; nome: string; cor?: number; onEscolher?: Escolher }) {
  const c = useCores();
  return (
    <div className="cursor-pointer" style={{ height: Math.max(140, dados.length * 36 + 16) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} onClick={cliqueNoPonto(dados, onEscolher)}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="rotulo" width={170} tick={{ fontSize: 12, fill: c.forte }} tickLine={false} axisLine={false} />
          <Tooltip content={<Dica />} cursor={{ fill: c.grade, opacity: 0.4 }} />
          <Bar dataKey="qtd" name={nome} fill={c.serie[cor]} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="qtd" position="right" style={{ fontSize: 12, fontWeight: 700, fill: c.forte }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Radar das ações no app, com a lista clicável de números ao lado. */
function RadarAcoes({ dados, onEscolher }: { dados: Ponto[]; onEscolher?: Escolher }) {
  const c = useCores();
  return (
    <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
      <div className="h-72 cursor-pointer">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={dados} outerRadius="75%" onClick={cliqueNoPonto(dados, onEscolher)}>
            <PolarGrid stroke={c.grade} />
            <PolarAngleAxis dataKey="rotulo" tick={{ fontSize: 11, fill: c.forte }} />
            <PolarRadiusAxis tick={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<Dica />} />
            <Radar dataKey="qtd" name="No mês" stroke={c.serie[0]} fill={c.serie[0]} fillOpacity={0.25} strokeWidth={2}
              dot={{ r: 3, fill: c.serie[0] }} isAnimationActive={false} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {dados.map((x) => (
          <li key={x.rotulo}>
            <button type="button" disabled={!x.qtd} onClick={() => x.alvo && onEscolher?.(x.alvo)}
              className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 disabled:pointer-events-none dark:bg-slate-900/50 dark:hover:bg-slate-700/60">
              <span className="text-slate-600 dark:text-slate-300">{x.rotulo}</span>
              <span className="font-extrabold">{x.qtd}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── números do topo (aba Resumo) ───────────────────────────────────────────
export function NumerosUso({ d, onEscolher, bloqueado }: { d: Dados; onEscolher: Escolher; bloqueado?: boolean }) {
  const u = d.uso;
  const corrente = d.mes === mesAtual();
  const nm = nomeMes(d.mes);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Numero bloqueado={bloqueado} rotulo="Contas no app" valor={d.contas.total} Icone={Users}
        onClick={d.contas.total ? () => onEscolher({ dim: 'todas', valor: '', titulo: 'Contas no app' }) : undefined} />
      <Numero bloqueado={bloqueado} rotulo="Criadas no mês" valor={d.contas.criadasMes} Icone={UserPlus}
        onClick={d.contas.criadasMes ? () => onEscolher({ dim: 'criadas_mes', valor: '', titulo: `Contas criadas em ${nm}` }) : undefined} />
      <Numero bloqueado={bloqueado} rotulo="Entraram no mês" valor={u ? u.entraramMes : '—'} Icone={LogIn}
        nota={corrente ? 'Contas cujo último login foi neste mês.' : 'Mês passado: conta só quem não entrou de novo depois.'}
        onClick={u?.entraramMes ? () => onEscolher({ dim: 'entraram_mes', valor: '', titulo: `Entraram em ${nm}` }) : undefined} />
      <Numero bloqueado={bloqueado} rotulo="Ativos agora (15 min)" valor={u ? u.ativosAgora : '—'} Icone={Activity}
        onClick={u?.ativosAgora ? () => onEscolher({ dim: 'ativos_agora', valor: '', titulo: 'Ativos agora (últimos 15 min)' }) : undefined} />
      <Numero bloqueado={bloqueado} rotulo="Ativos em 7 dias" valor={u ? u.ativos7d : '—'} Icone={Clock}
        onClick={u?.ativos7d ? () => onEscolher({ dim: 'ativos_7d', valor: '', titulo: 'Ativos nos últimos 7 dias' }) : undefined} />
      <Numero bloqueado={bloqueado} rotulo="Aguardando aprovação" valor={d.contas.pendentes} Icone={AlertTriangle}
        onClick={d.contas.pendentes ? () => onEscolher({ dim: 'acesso', valor: 'PENDENTE', titulo: 'Contas aguardando aprovação' }) : undefined} />
    </div>
  );
}

// ── conteúdo de cada aba ───────────────────────────────────────────────────
export function AbaGraficos({ aba, d, onEscolher, bloqueado }: { aba: AbaDashboard; d: Dados; onEscolher: Escolher; bloqueado?: boolean }) {
  const u = d.uso;
  const nm = nomeMes(d.mes);
  const diaTitulo = (l: string) => `${l} de ${nm}`;
  const semUso = !u && (
    <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 lg:col-span-2 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
      Os dados de login e sessão não puderam ser lidos neste servidor.
    </p>
  );

  if (aba === 'acessos') {
    const horas: Ponto[] = Array.from({ length: 24 }, (_, h) => ({
      rotulo: `${h}h`, qtd: u?.horas.find((x) => x.hora === h)?.qtd ?? 0,
      alvo: { dim: 'hora', valor: String(h), titulo: `Ativos às ${h}h em ${nm}` },
    }));
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {semUso}
        <Cartao bloqueado={bloqueado} titulo="Logins por dia" sub="Dia do último login de cada conta" className="lg:col-span-2" vazio={!u?.entradasDia.length}>
          <Areas dados={diasDoMes(d.mes, u?.entradasDia ?? [], 'entradas_dia', 'Login')} nome="Pessoas" titulo={diaTitulo} onEscolher={onEscolher} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Horário de uso" sub="Hora da última atividade de cada pessoa no mês" className="lg:col-span-2" vazio={!horas.some((x) => x.qtd)}>
          <Linha dados={horas} nome="Pessoas" cor={6} onEscolher={onEscolher} />
        </Cartao>
      </div>
    );
  }

  if (aba === 'contas') {
    const porDia = diasDoMes(d.mes, d.criadasDia, 'criadas_dia', 'Contas criadas');
    const acumulado: Ponto[] = porDia.map((x, i) => ({
      rotulo: x.rotulo, qtd: porDia.slice(0, i + 1).reduce((s, y) => s + y.qtd, 0),
      alvo: { dim: 'criadas_ate', valor: x.alvo?.valor ?? '', titulo: `Contas criadas até ${x.rotulo} de ${nm}` },
    }));
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao bloqueado={bloqueado} titulo="Contas criadas por dia" sub="Cadastros novos no app" vazio={!d.criadasDia.length}>
          <Areas dados={porDia} nome="Contas criadas" titulo={diaTitulo} onEscolher={onEscolher} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Crescimento no mês" sub="Contas novas acumuladas dia a dia" vazio={!d.criadasDia.length}>
          <Linha dados={acumulado} nome="Acumulado" cor={2} titulo={diaTitulo} onEscolher={onEscolher} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Situação do acesso" sub="Aprovação da secretaria (todas as contas)" vazio={!d.contas.total}>
          <Rosca centro="contas" onEscolher={onEscolher} fatias={[
            { rotulo: 'Aprovadas', qtd: d.contas.aprovadas, alvo: { dim: 'acesso', valor: 'APROVADO', titulo: 'Contas aprovadas' } },
            { rotulo: 'Aguardando', qtd: d.contas.pendentes, alvo: { dim: 'acesso', valor: 'PENDENTE', titulo: 'Contas aguardando aprovação' } },
            { rotulo: 'Recusadas', qtd: d.contas.recusadas, alvo: { dim: 'acesso', valor: 'RECUSADO', titulo: 'Contas recusadas' } },
          ]} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Membros e visitantes" sub="Conta ligada ao cadastro de membro ou não" vazio={!d.contas.total}>
          <Rosca centro="contas" onEscolher={onEscolher} fatias={[
            { rotulo: 'Membros vinculados', qtd: d.contas.membros, alvo: { dim: 'vinculo', valor: 'MEMBRO', titulo: 'Contas de membros vinculados' } },
            { rotulo: 'Visitantes', qtd: d.contas.visitantes, alvo: { dim: 'vinculo', valor: 'VISITANTE', titulo: 'Contas de visitantes' } },
          ]} />
        </Cartao>
      </div>
    );
  }

  if (aba === 'perfil') {
    const sexo: Ponto[] = d.sexo
      .map((s) => ({ rotulo: ROTULO_SEXO[s.sexo] ?? s.sexo, qtd: s.qtd, alvo: { dim: 'sexo', valor: s.sexo, titulo: `Contas — ${ROTULO_SEXO[s.sexo] ?? s.sexo}` } }))
      .sort((a, b) => b.qtd - a.qtd);
    const idade: Ponto[] = ORDEM_IDADE
      .map((f) => ({ rotulo: f, qtd: d.idade.find((x) => x.faixa === f)?.qtd ?? 0, alvo: { dim: 'faixa', valor: f, titulo: `Faixa etária: ${f}` } }))
      .filter((x) => x.qtd > 0 || x.rotulo !== 'Não informado');
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao bloqueado={bloqueado} titulo="Homens e mulheres" sub="Pelo cadastro do membro vinculado" vazio={!sexo.length}>
          <Rosca fatias={sexo} centro="contas" onEscolher={onEscolher} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Aparelho" sub="Último aparelho de cada conta (não depende do mês)" vazio={!u?.aparelhos.length}>
          <Rosca centro="contas" onEscolher={onEscolher}
            fatias={(u?.aparelhos ?? []).map((x) => ({ rotulo: x.aparelho, qtd: x.qtd, alvo: { dim: 'aparelho', valor: x.aparelho, titulo: `Aparelho: ${x.aparelho}` } }))} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Faixa etária" sub="Membros vinculados" className="lg:col-span-2" vazio={!idade.some((x) => x.qtd)}>
          <Colunas dados={idade} nome="Contas" cor={2} onEscolher={onEscolher} />
        </Cartao>
      </div>
    );
  }

  if (aba === 'igrejas') {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {semUso}
        <Cartao bloqueado={bloqueado} titulo="Igrejas que mais entraram no mês" sub="Pessoas com login no mês, por igreja" vazio={!u?.entraramIgreja.length}>
          <Ranking nome="Pessoas" onEscolher={onEscolher}
            dados={(u?.entraramIgreja ?? []).map((x) => ({ rotulo: x.igreja, qtd: x.qtd, alvo: { dim: 'igreja_entraram', valor: x.igreja, titulo: `${x.igreja} — entraram em ${nm}` } }))} />
        </Cartao>
        <Cartao bloqueado={bloqueado} titulo="Contas por igreja" sub="Total de contas (até 12 igrejas)" vazio={!d.porIgreja.length}>
          <Ranking nome="Contas" cor={2} onEscolher={onEscolher}
            dados={d.porIgreja.map((x) => ({ rotulo: x.igreja, qtd: x.contas, alvo: { dim: 'igreja', valor: x.igreja, titulo: `${x.igreja} — contas no app` } }))} />
        </Cartao>
      </div>
    );
  }

  // engajamento
  const engaj: Ponto[] = ENGAJ.map(([k, r]) => ({ rotulo: r, qtd: d.engajamento[k] ?? 0, alvo: { dim: 'acao', valor: k, titulo: `${r} em ${nm}` } }));
  return (
    <Cartao bloqueado={bloqueado} titulo="O que fizeram no app" sub={`Ações feitas em ${nm}`}>
      <RadarAcoes dados={engaj} onEscolher={onEscolher} />
    </Cartao>
  );
}
