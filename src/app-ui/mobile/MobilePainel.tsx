/**
 * Menu Mobile › Painel, em abas:
 * - Resumo: números do mês (dashboard) e o que está esperando alguém
 *   (solicitações, Pix para conferir, pedidos, reembolsos — /api/mobile/resumo);
 * - Acessos, Contas, Perfil, Igrejas, Engajamento: gráficos do dashboard
 *   (só com a chave PERM_DASHBOARD); clicar abre as pessoas (DetalheDashboard);
 * - Conteúdo do app: atalhos para cada tela.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Calendar, FileText, Loader2, RefreshCcw, ShoppingCart, Users, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { usePermissions } from '../../lib/usePermissions';
import { usePode } from '../../lib/permissoes/Permissao';
import { TELAS } from '../../lib/mobile/definicoes';
import { api, perfilAtual } from './api';
import { Abas, CabecalhoMobile } from './MobileTela';
import { ABAS_DASHBOARD, AbaGraficos, NumerosUso, PERM_DASHBOARD, SeletorMes, mesAtual, useDashboard, type AbaDashboard } from './DashboardApp';
import DetalheDashboard, { type AlvoDetalhe } from './DetalheDashboard';

interface Resumo { solicitacoes: number; contribuicoes: number; pedidos: number; reembolsos: number; contas: number; eventos: number }
type Aba = 'resumo' | AbaDashboard | 'conteudo';

export default function MobilePainel() {
  const { canView } = usePermissions(perfilAtual());
  const podeDash = usePode()(PERM_DASHBOARD);
  // As pessoas por trás dos números mostram nome e contato: mesma regra de Contas do app.
  const podePessoas = canView('mobile_membros');
  const [aba, setAba] = useState<Aba>('resumo');
  const [mes, setMes] = useState(mesAtual);
  const [alvo, setAlvo] = useState<AlvoDetalhe | null>(null);
  const [r, setR] = useState<Resumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const dash = useDashboard(mes, podeDash);

  useEffect(() => {
    api<Resumo>('resumo').then(setR).catch((e) => setErro((e as Error).message));
  }, []);

  const escolher = (a: AlvoDetalhe) => {
    if (!podePessoas) { toast.error('Sem permissão para ver as contas do app.'); return; }
    setAlvo(a);
  };

  // ?pendentes=1: a lista abre só com o que o cartão contou, de qualquer data
  // (mesma regra de `pendentes` em definicoes.ts que o /api/mobile/resumo usa).
  const cartoes = [
    { n: r?.solicitacoes, rotulo: 'Solicitações em aberto', to: 'secretaria?pendentes=1', icon: FileText, perm: 'mobile_secretaria' },
    { n: r?.contribuicoes, rotulo: 'Pix de dízimo/oferta para conferir', to: 'tesouraria?pendentes=1', icon: Wallet, perm: 'mobile_tesouraria' },
    { n: r?.pedidos, rotulo: 'Pedidos para conferir ou entregar', to: 'pedidos?pendentes=1', icon: ShoppingCart, perm: 'mobile_pedidos' },
    { n: r?.reembolsos, rotulo: 'Reembolsos pedidos', to: 'pedidos', icon: RefreshCcw, perm: 'mobile_pedidos' },
    { n: r?.eventos, rotulo: 'Eventos futuros publicados', to: 'eventos', icon: Calendar, perm: 'mobile_eventos' },
    { n: r?.contas, rotulo: 'Contas no app', to: 'contas', icon: Users, perm: 'mobile_membros' },
  ].filter((c) => canView(c.perm));

  const abas: [string, string][] = [['resumo', 'Resumo'], ...(podeDash ? ABAS_DASHBOARD : []), ['conteudo', 'Conteúdo do app']];
  const ehGrafico = aba !== 'resumo' && aba !== 'conteudo';
  const mostraMes = podeDash && aba !== 'conteudo';

  return (
    <div className="flex min-h-full flex-col bg-[#f4f6f8] text-slate-900 antialiased dark:bg-slate-900 dark:text-slate-100">
      <CabecalhoMobile titulo="Painel" sub="App Igreja do campo: uso do app, pendências e conteúdo." />
      <div className="box-border flex w-full flex-1 flex-col gap-4 px-3 pb-10 pt-3 md:px-7 md:pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1"><Abas abas={abas} atual={aba} onTrocar={(k) => setAba(k as Aba)} /></div>
          {mostraMes && <div className="mb-4"><SeletorMes mes={mes} onMudar={setMes} carregando={dash.carregando} /></div>}
        </div>

        {(erro && aba === 'resumo') && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle className="h-4 w-4" /> {erro}
          </div>
        )}
        {dash.erro && aba !== 'conteudo' && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle className="h-4 w-4" /> {dash.erro}
          </div>
        )}

        {aba === 'resumo' && (
          <>
            {podeDash && dash.d && <NumerosUso d={dash.d} onEscolher={escolher} bloqueado={!podePessoas} />}
            <h2 className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">Esperando alguém</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cartoes.map((c) => (
                <Link key={c.rotulo} to={`/app-ui/mobile/${c.to}`}
                  className="flex items-center gap-4 rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white p-4 hover:border-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-300">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
                    <c.icon className="h-5 w-5 text-slate-700 dark:text-slate-200" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{r ? c.n : <Loader2 className="h-5 w-5 animate-spin" />}</p>
                    <p className="text-xs text-slate-500">{c.rotulo}</p>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}

        {ehGrafico && (dash.d
          ? <AbaGraficos aba={aba as AbaDashboard} d={dash.d} onEscolher={escolher} bloqueado={!podePessoas} />
          : !dash.erro && <div className="flex justify-center py-16 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>)}

        {aba === 'conteudo' && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.values(TELAS).map((t) => (
              <Link key={t.chave} to={`/app-ui/mobile/${t.chave}`}
                className="rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white p-3 hover:border-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-300">
                <p className="text-sm font-semibold">{t.titulo}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t.sub}</p>
              </Link>
            ))}
            <Link to="/app-ui/mobile/configuracoes" className="rounded-2xl border-[1.5px] border-[#e8ecf1] bg-white p-3 hover:border-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-300">
              <p className="text-sm font-semibold">Configurações</p>
              <p className="mt-0.5 text-xs text-slate-500">Sede do campo, Igreja Mundial e chaves Pix.</p>
            </Link>
          </div>
        )}
      </div>

      {alvo && <DetalheDashboard mes={mes} alvo={alvo} onFechar={() => setAlvo(null)} />}
    </div>
  );
}
