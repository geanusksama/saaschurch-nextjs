/**
 * Comunicação → Gestão → Disparos → Aniversariantes: parabéns automático pelo número oficial.
 * Liga/desliga, modelo aprovado, hora (São Paulo), igrejas e o texto da variável livre; mostra
 * quem recebe hoje (tabela no padrão: 25 por página, colunas, imprimir) e o custo estimado.
 * Quem envia é o cron (meta-aniversario cria o disparo do dia; meta-envio manda).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CakeSlice, ChevronDown, Loader2, Printer, Save } from 'lucide-react';
import { toast } from 'sonner';
import { apiBase } from '../../lib/apiBase';
import { cabecalhos, lerErro } from '../../lib/meta/clienteHttp';
import { usePrecosMeta } from '../../lib/meta/usePrecosMeta';
import { textoEstimativa } from '../../lib/meta/custoFormato';
import { Permissao, usePode } from '../../lib/permissoes/Permissao';
import { ConfirmDialog } from '../../components/app-ui/shared/ConfirmDialog';
import { CabecalhoFiltro, EngrenagemColunas, useTabelaColunas, type ColunaTabela } from '../../components/app-ui/shared/FiltroColunas';
import { PrintModal } from '../../components/app-ui/shared/PrintModal';
import { printReport, type PrintOrientation } from '../../lib/printReport';

type Config = { ativo: boolean; modeloId: string | null; hora: number; igrejaIds: string[]; valores: { livre?: string } };
type Modelo = { id: string; nome: string; categoria: string; variaveis: unknown };
type Pessoa = { id: string; nome: string; igreja: string; celular: string | null };
type DisparoHoje = { id: string; status: string; total: number; enviados: number; entregues: number; falhos: number; motivo: string | null };
type Dados = { config: Config; conectado: boolean; modelos: Modelo[]; igrejas: Array<{ id: string; nome: string }>; hoje: { data: string; pessoas: Pessoa[] }; enviadosNoMes: number; disparoHoje: DisparoHoje | null };
const ROTULO_DISPARO: Record<string, string> = { enviando: 'Enviando', aguardando_limite: 'Aguardando limite do número', agendado: 'Agendado', pausado: 'Pausado', concluido: 'Concluído', cancelado: 'Cancelado' };

const URL = `${apiBase}/meta/aniversario`;
const TAMANHOS = [25, 50, 100, 200];
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';
const campo = 'h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white';
const botaoPaginaCls = 'h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';

const temLivre = (m: Modelo | undefined) => Array.isArray(m?.variaveis) && (m!.variaveis as Array<{ tipo?: string }>).some((v) => v?.tipo === 'livre');
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export default function PastoralAniversariantes() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [form, setForm] = useState<Config | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmarLigar, setConfirmarLigar] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(25);
  const [impressao, setImpressao] = useState(false);
  const pode = usePode();
  const { precos } = usePrecosMeta(true);

  const [recarga, setRecarga] = useState(0);
  const carregar = useCallback(() => setRecarga((n) => n + 1), []);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const r = await fetch(URL, { headers: cabecalhos(), cache: 'no-store' });
        if (!vivo) return;
        if (!r.ok) { const msg = await lerErro(r); if (vivo) setErro(msg); return; }
        const j = (await r.json()) as Dados;
        if (!vivo) return;
        setDados(j);
        setForm(j.config);
        setErro('');
      } catch {
        if (vivo) setErro('Não foi possível falar com o servidor.');
      }
    })();
    return () => { vivo = false; };
  }, [recarga]);

  const colunas = useMemo<ColunaTabela<Pessoa>[]>(() => [
    { id: 'nome', rotulo: 'Nome', fixa: true, campos: [{ id: 'nome', rotulo: 'Nome', valor: (p) => p.nome, listarValores: false }] },
    { id: 'igreja', rotulo: 'Igreja', campos: [{ id: 'igreja', rotulo: 'Igreja', valor: (p) => p.igreja }] },
    { id: 'celular', rotulo: 'Celular', campos: [{ id: 'celular', rotulo: 'Celular', valor: (p) => p.celular ?? 'Sem celular válido' }] },
  ], []);
  const tabela = useTabelaColunas<Pessoa>({ chave: 'aniversariantes-hoje', colunas, linhas: dados?.hoje.pessoas ?? [] });

  if (erro) return <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{erro}</p>;
  if (!dados || !form) return <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> Carregando…</div>;

  const modelo = dados.modelos.find((m) => m.id === form.modeloId);
  const comCelular = dados.hoje.pessoas.filter((p) => p.celular).length;
  const podeConfigurar = pode('pastoral_visits.pastoral_aniversariantes.configurar');
  const linhas = tabela.linhas;
  const paginas = Math.max(1, Math.ceil(linhas.length / tamanho));
  const pg = Math.min(pagina, paginas);
  const daPagina = linhas.slice((pg - 1) * tamanho, pg * tamanho);
  // estimativa do mês: média simples pelo dia de hoje × 30 seria chute; mostramos o de hoje e o já enviado no mês
  const estimativaHoje = modelo ? textoEstimativa(comCelular, modelo.categoria, precos) : '';

  const salvar = async (cfg: Config) => {
    setSalvando(true);
    try {
      const r = await fetch(URL, { method: 'PUT', headers: cabecalhos(true), body: JSON.stringify(cfg) });
      if (!r.ok) { toast.error(await lerErro(r)); return; }
      toast.success(cfg.ativo ? 'Parabéns automático ligado.' : 'Configuração salva.');
      carregar();
    } catch {
      toast.error('Não foi possível falar com o servidor.');
    } finally {
      setSalvando(false);
      setConfirmarLigar(false);
    }
  };

  const cancelarHoje = async () => {
    setSalvando(true);
    try {
      const r = await fetch(URL, { method: 'DELETE', headers: cabecalhos() });
      if (!r.ok) { toast.error(await lerErro(r)); return; }
      toast.success('Envio de hoje cancelado. Quem ainda não recebeu não recebe mais hoje.');
      carregar();
    } catch {
      toast.error('Não foi possível falar com o servidor.');
    } finally {
      setSalvando(false);
      setConfirmarCancelar(false);
    }
  };

  const imprimir = (o: PrintOrientation, ordem: string, cols: string[]) => {
    setImpressao(false);
    let lista = [...linhas];
    if (ordem) lista.sort((a, b) => String(a[ordem as keyof Pessoa] ?? '').localeCompare(String(b[ordem as keyof Pessoa] ?? ''), 'pt-BR'));
    if (!lista.length) { toast.error('Ninguém para imprimir.'); return; }
    lista = lista.map((p) => ({ ...p, celular: p.celular ?? 'Sem celular válido' }));
    printReport({
      title: `Aniversariantes de ${dataBr(dados.hoje.data)}`,
      subtitle: `${lista.length} ${lista.length === 1 ? 'pessoa' : 'pessoas'}`,
      orientation: o,
      columns: colunas.filter((c) => cols.includes(c.id)).map((c) => ({ key: c.id, label: c.rotulo })),
      rows: lista.map((p) => ({ nome: p.nome, igreja: p.igreja, celular: p.celular })),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {!dados.conectado && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          O parabéns automático usa o número oficial (Meta). Conecte o número em Comunicação → Meta Oficial → Conexão.
        </p>
      )}
      {dados.conectado && dados.modelos.length === 0 && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Ainda não há modelo aprovado pela Meta. Em Meta Oficial → Modelos → Modelos prontos, envie o “Feliz aniversário” para aprovação.
        </p>
      )}

      <section className="rounded-[18px] border border-[#e8ecf1] bg-white p-4 md:rounded-[22px] md:p-5 dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[15px] font-bold"><CakeSlice className="size-4" /> Parabéns automático pelo número oficial</h3>
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${dados.config.ativo ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
            {dados.config.ativo ? 'Ligado' : 'Desligado'}
          </span>
        </div>
        <fieldset disabled={!podeConfigurar || salvando} className="grid gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 md:col-span-2">Modelo (aprovado)
            <select className={campo} value={form.modeloId ?? ''} onChange={(e) => setForm({ ...form, modeloId: e.target.value || null })}>
              <option value="">Escolha…</option>
              {dados.modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">Hora do envio
            <select className={campo} value={form.hora} onChange={(e) => setForm({ ...form, hora: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">Igrejas
            <select className={campo} value={form.igrejaIds[0] ?? ''} onChange={(e) => setForm({ ...form, igrejaIds: e.target.value ? [e.target.value] : [] })}>
              <option value="">Todas do campo</option>
              {dados.igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select>
          </label>
          {temLivre(modelo) && (
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 md:col-span-2">Texto da variável livre (ex.: nome da igreja)
              <input className={campo} value={form.valores.livre ?? ''} maxLength={200} placeholder="Assembleia de Deus Campinas"
                onChange={(e) => setForm({ ...form, valores: { livre: e.target.value } })} />
            </label>
          )}
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Permissao chave="pastoral_visits.pastoral_aniversariantes.configurar" rotulo="Configurar parabéns automático" herda="whatsapp_oficial.envio.criar">
            <button type="button" disabled={salvando} onClick={() => void salvar({ ...form, ativo: dados.config.ativo })}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
              <Save className="size-4" /> Salvar
            </button>
          </Permissao>
          {dados.config.ativo ? (
            <Permissao chave="pastoral_visits.pastoral_aniversariantes.desligar" rotulo="Desligar parabéns automático" herda="pastoral_visits.pastoral_aniversariantes.configurar">
              <button type="button" disabled={salvando} onClick={() => void salvar({ ...form, ativo: false })}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-red-600 px-3.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60" title="Desliga e cancela o envio de hoje que ainda estiver na fila">Desligar</button>
            </Permissao>
          ) : (
            <Permissao chave="pastoral_visits.pastoral_aniversariantes.ligar" rotulo="Ligar parabéns automático" herda="pastoral_visits.pastoral_aniversariantes.configurar">
              <button type="button" disabled={salvando || !dados.conectado || !form.modeloId} onClick={() => setConfirmarLigar(true)}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">Ligar</button>
            </Permissao>
          )}
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Já entraram no parabéns este mês: {dados.enviadosNoMes}. Respostas chegam em WhatsApp Geral → Conversas (Oficial) e o agente de IA atende.
          </span>
        </div>
      </section>

      {dados.disparoHoje && (
        <section className="flex flex-wrap items-center gap-3 rounded-[18px] border border-[#e8ecf1] bg-white px-5 py-3.5 text-sm md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
          <span className="font-bold">Envio de hoje:</span>
          <span>{ROTULO_DISPARO[dados.disparoHoje.status] ?? dados.disparoHoje.status}</span>
          <span className="text-slate-500 dark:text-slate-400">
            {dados.disparoHoje.enviados} de {dados.disparoHoje.total} enviadas · {dados.disparoHoje.entregues} entregues · {dados.disparoHoje.falhos} com falha
            {dados.disparoHoje.motivo ? ` · ${dados.disparoHoje.motivo}` : ''}
          </span>
          <div className="flex-1" />
          {['enviando', 'aguardando_limite', 'agendado', 'pausado'].includes(dados.disparoHoje.status) && (
            <Permissao chave="pastoral_visits.pastoral_aniversariantes.desligar" rotulo="Desligar parabéns automático" herda="pastoral_visits.pastoral_aniversariantes.configurar">
              <button type="button" disabled={salvando} onClick={() => setConfirmarCancelar(true)}
                className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-red-200 bg-white px-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:bg-slate-800 dark:text-red-400">Cancelar envio de hoje</button>
            </Permissao>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2f6] px-5 py-3.5 dark:border-slate-700">
          <div>
            <h3 className="text-[15px] font-bold">Quem faz aniversário hoje ({dataBr(dados.hoje.data)})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Só membros ATIVO{form.igrejaIds.length ? ' da igreja escolhida' : ' do campo'}. {comCelular} com celular válido{estimativaHoje ? ` · ${estimativaHoje}` : ''}
            </p>
          </div>
          <Permissao chave="pastoral_visits.pastoral_aniversariantes.imprimir" rotulo="Imprimir aniversariantes de hoje" herda="pastoral_visits.pastoral_hub.aniversariantes">
          <button type="button" disabled={!linhas.length} onClick={() => setImpressao(true)}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
            <Printer className="size-4" /> Imprimir
          </button>
          </Permissao>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                {colunas.filter((c) => c.fixa || tabela.visivel(c.id)).map((c) => <th key={c.id} className={thCls}><CabecalhoFiltro tabela={tabela} colunaId={c.id} /></th>)}
                <th className="w-10 px-2 py-3 text-right"><EngrenagemColunas tabela={tabela} /></th>
              </tr>
            </thead>
            <tbody>
              {daPagina.length === 0 ? (
                <tr><td colSpan={4} className="px-6 py-10 text-center text-slate-500">Ninguém faz aniversário hoje{tabela.totalFiltros ? ' com esses filtros' : ''}.</td></tr>
              ) : daPagina.map((p) => (
                <tr key={p.id} className="border-t border-[#f1f5f9] first:border-t-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
                  <td className="px-4 py-3 text-[15px] font-bold">{p.nome}</td>
                  {tabela.visivel('igreja') && <td className="px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{p.igreja}</td>}
                  {tabela.visivel('celular') && <td className="px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{p.celular ?? <span className="text-amber-700">Sem celular válido</span>}</td>}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <span>{linhas.length} {linhas.length === 1 ? 'pessoa' : 'pessoas'} · página {pg} de {paginas}</span>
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
            <button type="button" disabled={pg <= 1} onClick={() => setPagina(pg - 1)} className={botaoPaginaCls}>Anterior</button>
            <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">{pg}</span>
            <span>de {paginas}</span>
            <button type="button" disabled={pg >= paginas} onClick={() => setPagina(pg + 1)} className={botaoPaginaCls}>Próxima</button>
          </div>
        </div>
      </section>

      {impressao && (
        <PrintModal open onClose={() => setImpressao(false)} onPrint={(o, ord, cols) => imprimir(o, ord, cols)}
          sortOptions={[{ value: '', label: 'Como está na tela' }, ...colunas.map((c) => ({ value: c.id, label: c.rotulo }))]}
          columnOptions={colunas.map((c) => ({ value: c.id, label: c.rotulo, defaultChecked: true }))}
          defaultOrientation="portrait" />
      )}

      <ConfirmDialog
        open={confirmarCancelar}
        variant="danger"
        loading={salvando}
        title="Cancelar o envio de hoje?"
        message="Quem ainda não recebeu o parabéns de hoje não recebe mais hoje. O parabéns automático continua ligado para os próximos dias (para parar de vez, use Desligar)."
        confirmLabel="Cancelar envio"
        onConfirm={() => void cancelarHoje()}
        onCancel={() => setConfirmarCancelar(false)}
      />

      <ConfirmDialog
        open={confirmarLigar}
        variant="warning"
        loading={salvando}
        title="Ligar o parabéns automático?"
        message={`Todo dia, a partir das ${String(form.hora).padStart(2, '0')}:00, os aniversariantes ATIVO recebem o modelo "${modelo?.nome ?? ''}" pelo número oficial. A Meta cobra cada mensagem entregue no cartão do portfólio. ${estimativaHoje || ''}`}
        confirmLabel="Ligar"
        onConfirm={() => void salvar({ ...form, ativo: true })}
        onCancel={() => setConfirmarLigar(false)}
      />
    </div>
  );
}
