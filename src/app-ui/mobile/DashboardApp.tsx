/**
 * Menu Mobile › Painel › Dashboard de uso do app num mês. Dados de
 * /api/mobile/dashboard (regras e fontes em src/lib/mobile/dashboard.ts).
 *
 * Todo gráfico é de uma série só, num tom só, com o número escrito e tooltip:
 * nada depende de distinguir cores.
 */
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, AlertTriangle, CalendarDays, Clock, Loader2, LogIn, UserPlus, Users } from 'lucide-react';
import { api } from './api';

interface Dados {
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

const COR = '#2563eb';
const ROTULO_SEXO: Record<string, string> = { MASCULINO: 'Homens', FEMININO: 'Mulheres', M: 'Homens', F: 'Mulheres', VISITANTE: 'Visitantes (sem cadastro)', NAO_INFORMADO: 'Não informado' };
const ORDEM_IDADE = ['Até 17', '18–29', '30–44', '45–59', '60+', 'Não informado'];
const ENGAJ: [string, string][] = [
  ['solicitacoes', 'Solicitações à secretaria'], ['contribuicoes', 'Dízimos e ofertas (Pix)'], ['pedidos', 'Pedidos na loja'],
  ['ingressos', 'Ingressos'], ['leituras', 'Avisos lidos'], ['jogos', 'Partidas de jogos'],
];

/** Navegador sem seletor de mês vira caixa de texto: só aceita AAAA-MM completo. */
const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

function mesAtual(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}

/** Todos os dias do mês, com zero onde não houve nada. */
function diasDoMes(mes: string, linhas: { dia: string; qtd: number }[]) {
  const [a, m] = mes.split('-').map(Number);
  const total = new Date(a, m, 0).getDate();
  const mapa = new Map(linhas.map((l) => [l.dia, l.qtd]));
  return Array.from({ length: total }, (_, i) => {
    const d = `${mes}-${String(i + 1).padStart(2, '0')}`;
    return { rotulo: String(i + 1), qtd: mapa.get(d) ?? 0 };
  });
}

function Cartao({ titulo, sub, children, vazio }: { titulo: string; sub?: string; children: ReactNode; vazio?: boolean }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-[18px] border border-[#e8ecf1] bg-white p-4 md:p-5 dark:border-slate-700 dark:bg-slate-800">
      <div>
        <h3 className="text-[15px] font-bold">{titulo}</h3>
        {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
      </div>
      {vazio ? <p className="py-10 text-center text-sm text-slate-400">Nada neste mês.</p> : children}
    </section>
  );
}

const eixo = { fontSize: 11, fill: '#64748b' };
const dica = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }, cursor: { fill: 'rgba(148,163,184,.15)' } };

function Colunas({ dados, nome }: { dados: { rotulo: string; qtd: number }[]; nome: string }) {
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 16, right: 4, left: -24, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={eixo} tickLine={false} axisLine={false} />
          <Tooltip {...dica} formatter={(v) => [v, nome]} />
          <Bar dataKey="qtd" fill={COR} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Barras({ dados, nome }: { dados: { rotulo: string; qtd: number }[]; nome: string }) {
  return (
    <div style={{ height: Math.max(120, dados.length * 34 + 16) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="rotulo" width={150} tick={{ ...eixo, fill: '#334155' }} tickLine={false} axisLine={false} />
          <Tooltip {...dica} formatter={(v) => [v, nome]} />
          <Bar dataKey="qtd" fill={COR} radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList dataKey="qtd" position="right" style={{ fontSize: 12, fontWeight: 700, fill: '#334155' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Numero({ rotulo, valor, Icone, nota }: { rotulo: string; valor: number | string; Icone: ComponentType<{ className?: string; strokeWidth?: number }>; nota?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white p-3 dark:border-slate-700 dark:bg-slate-800" title={nota}>
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
        <Icone className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[22px] font-extrabold leading-tight tracking-[-.02em]">{valor}</span>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{rotulo}</span>
      </span>
    </div>
  );
}

export default function DashboardApp() {
  const [mes, setMes] = useState(mesAtual);
  const [dados, setD] = useState<Dados | null>(null);
  let d = dados;
  const [erro, setErro] = useState<string | null>(null);
  // Carregando = a resposta do mês escolhido ainda não voltou.
  const [respondido, setRespondido] = useState<string | null>(null);
  const carregando = respondido !== mes;

  useEffect(() => {
    let vivo = true;
    api<Dados>(`dashboard?mes=${mes}`)
      .then((r) => { if (vivo) { setD(r); setErro(null); } })
      .catch((e) => { if (vivo) setErro((e as Error).message); })
      .finally(() => { if (vivo) setRespondido(mes); });
    return () => { vivo = false; };
  }, [mes]);

  // Só mostra dados do mês escolhido: troca de mês ou erro não deixa o mês anterior na tela.
  if (d && d.mes !== mes) d = null;
  const corrente = mes === mesAtual();
  const u = d?.uso;
  const sexo = (d?.sexo ?? []).map((s) => ({ rotulo: ROTULO_SEXO[s.sexo] ?? s.sexo, qtd: s.qtd })).sort((a, b) => b.qtd - a.qtd);
  const idade = ORDEM_IDADE.map((f) => ({ rotulo: f, qtd: d?.idade.find((x) => x.faixa === f)?.qtd ?? 0 })).filter((x) => x.qtd > 0 || x.rotulo !== 'Não informado');
  const horas = Array.from({ length: 24 }, (_, h) => ({ rotulo: `${h}h`, qtd: u?.horas.find((x) => x.hora === h)?.qtd ?? 0 }));
  const engaj = ENGAJ.map(([k, r]) => ({ rotulo: r, qtd: d?.engajamento[k] ?? 0 }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Uso do app</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Contas, acessos e participação das igrejas no mês escolhido.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <CalendarDays className="h-4 w-4" /> Mês
          <input type="month" value={mes} max={mesAtual()} onChange={(e) => { if (MES_VALIDO.test(e.target.value)) setMes(e.target.value); }}
            className="h-10 rounded-xl border-[1.5px] border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
          {carregando && <Loader2 className="h-4 w-4 animate-spin" />}
        </label>
      </div>

      {erro && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {erro}
        </div>
      )}

      {!d ? (
        (!erro || carregando) && <div className="flex justify-center py-14 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Numero rotulo="Contas no app" valor={d.contas.total} Icone={Users} />
            <Numero rotulo="Contas criadas no mês" valor={d.contas.criadasMes} Icone={UserPlus} />
            <Numero rotulo="Entraram no mês" valor={u ? u.entraramMes : '—'} Icone={LogIn}
              nota={corrente ? 'Contas cujo último login foi neste mês.' : 'Mês passado: conta só quem não entrou de novo depois.'} />
            <Numero rotulo="Ativos agora (15 min)" valor={u ? u.ativosAgora : '—'} Icone={Activity} />
            <Numero rotulo="Ativos nos últimos 7 dias" valor={u ? u.ativos7d : '—'} Icone={Clock} />
            <Numero rotulo="Aguardando aprovação" valor={d.contas.pendentes} Icone={AlertTriangle} />
          </div>

          {!u && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Os dados de login e sessão não puderam ser lidos neste servidor; os gráficos de acesso ficam vazios.
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao titulo="Contas criadas por dia" sub="Cadastros novos no app">
              <Colunas dados={diasDoMes(d.mes, d.criadasDia)} nome="Contas criadas" />
            </Cartao>
            <Cartao titulo="Logins por dia" sub="Dia do último login de cada conta">
              <Colunas dados={diasDoMes(d.mes, u?.entradasDia ?? [])} nome="Pessoas" />
            </Cartao>
            <Cartao titulo="Igrejas que mais entraram no mês" sub="Pessoas com login no mês, por igreja" vazio={!u?.entraramIgreja.length}>
              <Barras dados={(u?.entraramIgreja ?? []).map((x) => ({ rotulo: x.igreja, qtd: x.qtd }))} nome="Pessoas" />
            </Cartao>
            <Cartao titulo="Contas por igreja" sub="Total de contas (até 12 igrejas)" vazio={!d.porIgreja.length}>
              <Barras dados={d.porIgreja.map((x) => ({ rotulo: x.igreja, qtd: x.contas }))} nome="Contas" />
            </Cartao>
            <Cartao titulo="Homens e mulheres" sub="Pelo cadastro do membro vinculado" vazio={!sexo.length}>
              <Barras dados={sexo} nome="Contas" />
            </Cartao>
            <Cartao titulo="Faixa etária" sub="Membros vinculados" vazio={!idade.some((x) => x.qtd)}>
              <Colunas dados={idade} nome="Contas" />
            </Cartao>
            <Cartao titulo="Horário de uso" sub="Hora da última atividade de cada pessoa no mês" vazio={!horas.some((x) => x.qtd)}>
              <Colunas dados={horas} nome="Pessoas" />
            </Cartao>
            <Cartao titulo="Aparelho" sub="Último aparelho de cada conta (não depende do mês)" vazio={!u?.aparelhos.length}>
              <Barras dados={(u?.aparelhos ?? []).map((x) => ({ rotulo: x.aparelho, qtd: x.qtd }))} nome="Contas" />
            </Cartao>
            <Cartao titulo="Situação das contas" sub="Aprovação e vínculo com o cadastro de membros">
              <Barras nome="Contas" dados={[
                { rotulo: 'Aprovadas', qtd: d.contas.aprovadas }, { rotulo: 'Aguardando', qtd: d.contas.pendentes },
                { rotulo: 'Recusadas', qtd: d.contas.recusadas }, { rotulo: 'Membros vinculados', qtd: d.contas.membros },
                { rotulo: 'Visitantes', qtd: d.contas.visitantes },
              ]} />
            </Cartao>
            <Cartao titulo="O que fizeram no app" sub="Ações feitas no mês">
              <Barras dados={engaj} nome="No mês" />
            </Cartao>
          </div>
        </>
      )}
    </div>
  );
}
