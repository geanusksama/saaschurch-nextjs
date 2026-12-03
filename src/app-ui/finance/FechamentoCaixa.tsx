/**
 * Fechamento do Caixa — o saldo que passa de um mês para o outro.
 *
 * O saldo de cada mês começa com o saldo final do mês anterior (soma de tudo
 * o que entrou menos tudo o que saiu desde o início, ou desde o saldo de
 * implantação da conta). Fechar o mês registra esse retrato e trava o caixa
 * para lançamentos; estornar reabre. É o mesmo controle do "Encerramento do
 * Caixa" do sistema anterior das igrejas migradas.
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarCheck, CheckCircle2, Landmark, Loader2, Lock, LockOpen, Plus, RotateCcw, Search, Trash2, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePermissions } from '../../lib/usePermissions';
import { Permissao } from '../../lib/permissoes/Permissao';
import { ConfirmDialog } from '../../components/app-ui/shared/ConfirmDialog';
import type { ChurchOption } from './ChurchPickerModal';
import { SeletorIgrejaFinanceiro, igrejaInicial } from './SeletorIgrejaFinanceiro';
import { apiFin, brl, carregarContas, dataBr, MESES, usuarioSalvo, type ContaBanco } from './financeiroApi';

const PERM = 'fechamento_caixa';

type Conta = { bancoId: string | null; conta: string; tipoConta: string | null; saldo: number; implantacao: { data: string; valor: number } | null };
type Mes = {
  mes: number; de: string; ate: string; futuro: boolean;
  saldoAnterior: number; receitas: number; despesas: number; ajusteImplantacao: number; saldoFinal: number; lancamentos: number;
  caixa: string; liberadoAte: string | null;
  fechamento: null | { situacao: string; saldoFinal: number; fechadoPor: string | null; fechadoEm: string | null; estornadoPor: string | null; estornadoEm: string | null; observacao: string | null; divergente: boolean };
};
type Resposta = { ano: number; permanente: boolean; contas: Conta[]; meses: Mes[] };
type SaldoInicial = { id: string; bancoId: string | null; conta: string; dataSaldo: string; valor: number; observacao: string | null; criadoPor: string | null };

const corValor = (v: number) => (v < 0 ? 'text-[#b91c1c] dark:text-[#f87171]' : 'text-slate-900 dark:text-white');

export default function FechamentoCaixa() {
  const { canView } = usePermissions(usuarioSalvo().profileType || 'church');
  const [igreja, setIgreja] = useState<ChurchOption | null>(igrejaInicial);
  const [ano, setAno] = useState(new Date().getFullYear());
  const [dados, setDados] = useState<Resposta | null>(null);
  const [saldos, setSaldos] = useState<SaldoInicial[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [alvo, setAlvo] = useState<{ mes: Mes; acao: 'fechar' | 'estornar' } | null>(null);
  const [observacao, setObservacao] = useState('');
  const [gravando, setGravando] = useState(false);
  const [novoSaldo, setNovoSaldo] = useState(false);
  const [excluirSaldo, setExcluirSaldo] = useState<SaldoInicial | null>(null);

  const buscar = useCallback(async () => {
    if (!igreja) { setErro('Escolha a igreja.'); return; }
    setErro(''); setCarregando(true);
    try {
      const [r, s] = await Promise.all([
        apiFin<Resposta>(`/finance/fechamentos?churchId=${igreja.id}&ano=${ano}`),
        apiFin<{ saldos: SaldoInicial[] }>(`/finance/saldos-iniciais?churchId=${igreja.id}`),
      ]);
      setDados(r); setSaldos(s.saldos);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao consultar.'); setDados(null);
    } finally { setCarregando(false); }
  }, [igreja, ano]);

  // Perfil igreja já entra com a própria igreja escolhida: mostra direto.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- só na abertura
  useEffect(() => { if (igrejaInicial()) void buscar(); }, []);

  async function confirmar() {
    if (!alvo || !igreja || !dados) return;
    setGravando(true);
    try {
      // O ano é o da tabela na tela (dados.ano), não o do seletor: trocar o
      // seletor sem consultar não pode fechar o mês de outro ano.
      const r = await apiFin<{ aviso?: string | null }>('/finance/fechamentos', {
        method: 'POST', body: JSON.stringify({ churchId: igreja.id, ano: dados.ano, mes: alvo.mes.mes, acao: alvo.acao, observacao }),
      });
      toast.success(alvo.acao === 'fechar' ? `${MESES[alvo.mes.mes - 1]} fechado.` : `Fechamento de ${MESES[alvo.mes.mes - 1]} estornado. O caixa do mês foi reaberto.`);
      if (r.aviso) toast.warning(r.aviso);
      setAlvo(null); setObservacao('');
      void buscar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gravar.');
    } finally { setGravando(false); }
  }

  async function removerSaldo() {
    if (!excluirSaldo) return;
    setGravando(true);
    try {
      await apiFin(`/finance/saldos-iniciais?id=${excluirSaldo.id}`, { method: 'DELETE' });
      toast.success('Saldo de implantação removido.');
      setExcluirSaldo(null); void buscar();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível remover.'); } finally { setGravando(false); }
  }

  if (!canView(PERM)) {
    return (
      <div className="p-6">
        <div className="flex max-w-lg items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-800">
          <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-slate-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-800 dark:text-white">Sem acesso a esta tela</h2>
            <p className="mt-1 text-xs text-slate-500">Peça ao administrador a permissão &ldquo;Fechamento do Caixa&rdquo;.</p>
          </div>
        </div>
      </div>
    );
  }

  const atual = dados?.meses.filter((m) => !m.futuro).pop();
  const caixa = dados?.contas.filter((c) => c.tipoConta === 'CAIXA_ESPECIE' || c.bancoId === null).reduce((s, c) => s + c.saldo, 0) ?? 0;
  const bancos = dados?.contas.filter((c) => !(c.tipoConta === 'CAIXA_ESPECIE' || c.bancoId === null)).reduce((s, c) => s + c.saldo, 0) ?? 0;

  return (
    <div className="p-6 text-slate-900 dark:text-slate-100">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-600">
          <CalendarCheck className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Fechamento do Caixa</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            O saldo final de cada mês passa para o mês seguinte. Fechar o mês registra o saldo e trava os lançamentos.
          </p>
        </div>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <SeletorIgrejaFinanceiro igreja={igreja} onChange={(c) => { setIgreja(c); setDados(null); }} />
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white">
            {Array.from({ length: 8 }, (_, i) => new Date().getFullYear() + 1 - i).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <button onClick={() => void buscar()} disabled={carregando}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
            {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {carregando ? 'Consultando...' : 'Consultar'}
          </button>
        </div>
      </div>

      {erro && (
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-900/20 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" /> {erro}
        </div>
      )}

      {!dados ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-600 dark:bg-slate-800">
          Escolha a igreja e o ano e clique em Consultar.
        </div>
      ) : (
        <>
          {dados.permanente && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
              <LockOpen className="h-4 w-4 flex-shrink-0" /> O caixa desta igreja está aberto permanentemente (Fluxo de Caixa): fechar registra o saldo, mas não trava lançamentos.
            </div>
          )}

          {/* Síntese dos saldos — fim do ano consultado (ou hoje, no ano corrente) */}
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { rotulo: dados.ano === new Date().getFullYear() ? 'Saldo disponível hoje' : `Saldo em 31/12/${dados.ano}`, valor: dados.ano === new Date().getFullYear() && atual ? atual.saldoFinal : dados.meses[11].saldoFinal, icone: Wallet },
              { rotulo: 'Em bancos', valor: bancos, icone: Landmark },
              { rotulo: 'Em caixa (espécie)', valor: caixa, icone: Wallet },
            ].map((c) => (
              <div key={c.rotulo} className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><c.icone className="h-4 w-4" /> {c.rotulo}</div>
                <div className={`mt-1 text-2xl font-bold ${corValor(c.valor)}`}>{brl(c.valor)}</div>
              </div>
            ))}
          </div>

          {/* Meses */}
          <div className="mb-6 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <table className="w-full min-w-[920px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/40">
                <tr>
                  <th className="px-3 py-2 text-left">Mês</th>
                  <th className="px-3 py-2 text-right">Saldo anterior</th>
                  <th className="px-3 py-2 text-right">Entradas</th>
                  <th className="px-3 py-2 text-right">Saídas</th>
                  <th className="px-3 py-2 text-right">Saldo final</th>
                  <th className="px-3 py-2 text-left">Situação</th>
                  <th className="px-3 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {dados.meses.map((m) => {
                  const f = m.fechamento;
                  const fechado = f?.situacao === 'FECHADO';
                  return (
                    <tr key={m.mes} className={m.futuro ? 'opacity-50' : ''}>
                      <td className="px-3 py-2 font-semibold">{MESES[m.mes - 1]}<span className="ml-2 text-xs font-normal text-slate-400">{m.lancamentos} lanç.</span></td>
                      <td className={`px-3 py-2 text-right tabular-nums ${corValor(m.saldoAnterior)}`}>{brl(m.saldoAnterior)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-[#15803d] dark:text-[#4ade80]">{brl(m.receitas)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-[#b91c1c] dark:text-[#f87171]">{brl(m.despesas)}</td>
                      <td className={`px-3 py-2 text-right font-bold tabular-nums ${corValor(m.saldoFinal)}`}>
                        {brl(m.saldoFinal)}
                        {Math.abs(m.ajusteImplantacao) >= 0.01 && (
                          <div className="text-[11px] font-normal text-slate-400" title="Saldo de implantação registrado dentro do mês">ajuste de implantação {brl(m.ajusteImplantacao)}</div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {fechado ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#dbeafe] px-2 py-0.5 text-xs font-semibold text-[#1e40af]"><Lock className="h-3 w-3" /> Fechado</span>
                            <div className="mt-0.5 text-[11px] text-slate-400">{f?.fechadoPor} · {dataBr(f?.fechadoEm)}</div>
                            {f?.divergente && (
                              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-600" title={`Registrado: ${brl(f.saldoFinal)}`}>
                                <AlertTriangle className="h-3 w-3" /> Lançamentos mudaram depois do fechamento (registrado {brl(f.saldoFinal)})
                              </div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${m.caixa === 'OPEN' ? 'bg-[#dcfce7] text-[#166534]' : 'bg-[#f1f5f9] text-[#475569]'}`}>
                              {m.caixa === 'OPEN' ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />} {m.caixa === 'OPEN' ? 'Aberto' : 'Caixa travado (sem fechamento)'}
                            </span>
                            {f?.situacao === 'ESTORNADO' && <div className="mt-0.5 text-[11px] text-slate-400">Estornado por {f.estornadoPor} · {dataBr(f.estornadoEm)}</div>}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {!m.futuro && (fechado ? (
                          <Permissao chave="fechamento_caixa.fechamento.estornar" rotulo="Estornar fechamento — Fechamento do Caixa" herda="fechamento_caixa.edit">
                            <button onClick={() => setAlvo({ mes: m, acao: 'estornar' })}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
                              <RotateCcw className="h-3.5 w-3.5" /> Estornar
                            </button>
                          </Permissao>
                        ) : (
                          <Permissao chave="fechamento_caixa.fechamento.fechar" rotulo="Fechar mês — Fechamento do Caixa" herda="fechamento_caixa.edit">
                            <button onClick={() => setAlvo({ mes: m, acao: 'fechar' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Fechar mês
                            </button>
                          </Permissao>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Saldo por conta */}
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold dark:border-slate-700">Saldo por conta (fim do período)</div>
              {dados.contas.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500">Nenhum movimento.</div>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {dados.contas.map((c) => (
                      <tr key={c.bancoId ?? 'sem'}>
                        <td className="px-4 py-2">{c.conta}{c.implantacao && <span className="ml-2 text-[11px] text-slate-400">implantado em {dataBr(c.implantacao.data)}</span>}</td>
                        <td className={`px-4 py-2 text-right font-semibold tabular-nums ${corValor(c.saldo)}`}>{brl(c.saldo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Saldo de implantação */}
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700">
                <div>
                  <div className="text-sm font-bold">Saldo de implantação</div>
                  <div className="text-[11px] text-slate-500">Para quem começou no sistema sem o histórico: o saldo que a conta tinha no início do dia informado.</div>
                </div>
                <Permissao chave="fechamento_caixa.saldo_inicial.registrar" rotulo="Registrar saldo de implantação — Fechamento do Caixa" herda="fechamento_caixa.edit">
                  <button onClick={() => setNovoSaldo(true)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                    <Plus className="h-3.5 w-3.5" /> Registrar
                  </button>
                </Permissao>
              </div>
              {saldos.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500">Nenhum saldo de implantação. O saldo vem de todos os lançamentos da igreja.</div>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {saldos.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2">{s.conta}<div className="text-[11px] text-slate-400">{s.observacao || ''}{s.criadoPor ? ` · ${s.criadoPor}` : ''}</div></td>
                        <td className="px-4 py-2 text-slate-500">{dataBr(s.dataSaldo)}</td>
                        <td className={`px-4 py-2 text-right font-semibold tabular-nums ${corValor(s.valor)}`}>{brl(s.valor)}</td>
                        <td className="px-2 py-2 text-right">
                          <Permissao chave="fechamento_caixa.saldo_inicial.excluir" rotulo="Excluir saldo de implantação — Fechamento do Caixa" herda="fechamento_caixa.delete">
                            <button onClick={() => setExcluirSaldo(s)} title="Excluir" className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                          </Permissao>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}

      {alvo && (
        <>
          <div className="fixed inset-0 z-[10050] bg-slate-900/50" onClick={gravando ? undefined : () => { setAlvo(null); setObservacao(''); }} />
          <div className="fixed left-1/2 top-1/2 z-[10051] w-[92%] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-800">
            <h3 className="mb-3 text-base font-bold">
              {alvo.acao === 'fechar' ? `Fechar ${MESES[alvo.mes.mes - 1]} de ${ano}?` : `Estornar o fechamento de ${MESES[alvo.mes.mes - 1]}?`}
            </h3>
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {alvo.acao === 'fechar' ? (
                <>
                  <p>Saldo anterior {brl(alvo.mes.saldoAnterior)} + entradas {brl(alvo.mes.receitas)} − saídas {brl(alvo.mes.despesas)} = <b className="text-slate-900 dark:text-white">{brl(alvo.mes.saldoFinal)}</b>, que passa a ser o saldo inicial de {MESES[alvo.mes.mes % 12]}.</p>
                  <p>O caixa do mês fica travado: não se lança, altera ou exclui nada com data dentro dele até um estorno.</p>
                </>
              ) : (
                <p>O mês volta a aceitar lançamentos, alterações e exclusões. O saldo registrado fica no histórico como estornado.</p>
              )}
              <textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" rows={2}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => { setAlvo(null); setObservacao(''); }} disabled={gravando} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-600">Cancelar</button>
              {alvo.acao === 'fechar' ? (
                <Permissao chave="fechamento_caixa.fechamento.fechar" rotulo="Fechar mês — Fechamento do Caixa" herda="fechamento_caixa.edit">
                  <button onClick={() => void confirmar()} disabled={gravando}
                    className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                    {gravando && <Loader2 className="h-4 w-4 animate-spin" />} Fechar mês
                  </button>
                </Permissao>
              ) : (
                <Permissao chave="fechamento_caixa.fechamento.estornar" rotulo="Estornar fechamento — Fechamento do Caixa" herda="fechamento_caixa.edit">
                  <button onClick={() => void confirmar()} disabled={gravando}
                    className="flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                    {gravando && <Loader2 className="h-4 w-4 animate-spin" />} Estornar
                  </button>
                </Permissao>
              )}
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(excluirSaldo)}
        title="Excluir saldo de implantação?"
        message={excluirSaldo ? `${excluirSaldo.conta} — ${brl(excluirSaldo.valor)} em ${dataBr(excluirSaldo.dataSaldo)}. O saldo da conta volta a ser calculado por todos os lançamentos.` : ''}
        confirmLabel="Excluir"
        loading={gravando}
        onConfirm={() => void removerSaldo()}
        onCancel={() => setExcluirSaldo(null)}
      />

      {novoSaldo && igreja && (
        <NovoSaldoModal churchId={igreja.id} onClose={() => setNovoSaldo(false)} onSalvo={() => { setNovoSaldo(false); void buscar(); }} />
      )}
    </div>
  );
}

function NovoSaldoModal({ churchId, onClose, onSalvo }: { churchId: string; onClose: () => void; onSalvo: () => void }) {
  const [contas, setContas] = useState<ContaBanco[]>([]);
  const [bancoId, setBancoId] = useState('');
  const [dataSaldo, setDataSaldo] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; });
  const [valor, setValor] = useState('');
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { void carregarContas().then((c) => { setContas(c); const p = c.find((x) => x.is_default) ?? c[0]; if (p) setBancoId(p.id); }); }, []);

  async function salvar() {
    setSalvando(true);
    try {
      await apiFin('/finance/saldos-iniciais', { method: 'POST', body: JSON.stringify({ churchId, bancoId: bancoId || null, dataSaldo, valor: valor.includes(',') ? valor.replace(/\./g, '').replace(',', '.') : valor, observacao: obs }) });
      toast.success('Saldo de implantação registrado.');
      onSalvo();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível gravar.'); } finally { setSalvando(false); }
  }

  const campo = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white';
  return (
    <>
      <div className="fixed inset-0 z-[10050] bg-slate-900/50" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 z-[10051] w-[92%] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-800">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">Registrar saldo de implantação</h3>
          <button onClick={onClose} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 text-sm">
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Conta</span>
            <select value={bancoId} onChange={(e) => setBancoId(e.target.value)} className={campo}>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.codigo ? `${c.codigo} - ` : ''}{c.nome}</option>)}
              <option value="">Sem conta (lançamentos sem banco)</option>
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Saldo no início do dia</span>
            <input type="date" value={dataSaldo} onChange={(e) => setDataSaldo(e.target.value)} className={campo} />
          </label>
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Valor (R$) — negativo se a conta estava devedora</span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" className={campo} />
          </label>
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Observação</span>
            <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: saldo do caderno em 30/09" className={campo} />
          </label>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
            A partir desta data, o saldo da conta passa a ser este valor mais os lançamentos. Os lançamentos anteriores continuam no livro caixa, mas não entram mais no saldo dela.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-600">Cancelar</button>
          <Permissao chave="fechamento_caixa.saldo_inicial.registrar" rotulo="Registrar saldo de implantação — Fechamento do Caixa" herda="fechamento_caixa.edit">
            <button onClick={() => void salvar()} disabled={salvando || !valor.trim()} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Gravar
            </button>
          </Permissao>
        </div>
      </div>
    </>
  );
}
