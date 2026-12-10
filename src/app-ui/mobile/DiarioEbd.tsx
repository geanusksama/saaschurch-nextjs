/**
 * Sistema › Mobile › Diário da EBD — diário de classe das turmas do app.
 *
 * - Pedidos de matrícula feitos no app: Aprovar / Recusar (o aluno recebe o aviso).
 * - Grade alunos × domingos do trimestre (cada domingo com a lição): clique na
 *   célula alterna presente → falta → em branco. Total de presenças por aluno.
 * - Imprimir diário (folha horizontal) e avisar os ausentes de um domingo no app.
 *
 * API: /api/mobile/ebd-diario (GET/POST). Permissão: mobile_ebd_diario.
 */
import { useCallback, useEffect, useState } from 'react';
import { BellRing, Check, ClipboardCheck, Loader2, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { Permissao } from '../../lib/permissoes/Permissao';
import { api } from './api';

interface Diario {
  turmas: { id: string; nome: string; professor: string | null; sala: string | null; alunos: number }[];
  trimestres: string[];
  trimestre: string | null;
  turmaId: string | null;
  datas: { data: string; numero: number; titulo: string }[];
  alunos: { perfilId: string; matriculaId: string; nome: string; igreja: string | null; desde: string }[];
  presencas: { perfilId: string; data: string; presente: boolean; avisado: boolean }[];
  pendentes: { matriculaId: string; turma: string; nome: string; igreja: string | null; criadoEm: string }[];
}

const caixa = 'rounded-2xl border border-[#e8ecf1] bg-white p-4 dark:border-slate-700 dark:bg-slate-800';
const input = 'px-3 py-2 border-[1.5px] border-slate-200 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-white outline-none focus:border-slate-900';
const botaoClaro = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:border-slate-900 disabled:opacity-50 dark:border-slate-600';
const ddmm = (d: string) => d.split('-').reverse().slice(0, 2).join('/');
/** Hoje (AAAA-MM-DD) no fuso das igrejas, não em UTC. */
const hojeBrasil = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export default function DiarioEbd() {
  const [turmaId, setTurmaId] = useState<string>('');
  const [trimestre, setTrimestre] = useState<string>('');
  const [d, setD] = useState<Diario | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [dataAviso, setDataAviso] = useState('');

  const carregar = useCallback(async (turma = turmaId, tri = trimestre) => {
    try {
      const q = new URLSearchParams();
      if (turma) q.set('turma', turma);
      if (tri) q.set('trimestre', tri);
      const r = await api<Diario>(`ebd-diario?${q}`);
      setD(r);
      setTurmaId(r.turmaId ?? '');
      setTrimestre(r.trimestre ?? '');
      // O domingo escolhido para avisar só vale se continuar na lista.
      setDataAviso((v) => (r.datas.some((x) => x.data === v) ? v : ''));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [turmaId, trimestre]);

  // Primeira carga: turma e trimestre padrão vêm do servidor.
  useEffect(() => {
    let vivo = true;
    api<Diario>('ebd-diario')
      .then((r) => { if (!vivo) return; setD(r); setTurmaId(r.turmaId ?? ''); setTrimestre(r.trimestre ?? ''); })
      .catch((e) => toast.error((e as Error).message));
    return () => { vivo = false; };
  }, []);

  const mapa = new Map((d?.presencas ?? []).map((p) => [`${p.perfilId}|${p.data}`, p]));

  async function marcar(perfilId: string, data: string) {
    const reg = mapa.get(`${perfilId}|${data}`);
    const atual = reg?.presente;
    // presente → falta → em branco; falta já avisada no app volta para presente (não se apaga).
    const proximo = atual === undefined ? true : atual === true ? false : reg?.avisado ? true : null;
    const chave = `${perfilId}|${data}`;
    setOcupado(chave);
    try {
      await api('ebd-diario', { method: 'POST', body: { acao: 'marcar', turmaId, perfilId, data, presente: proximo } });
      setD((x) => x && {
        ...x,
        presencas: proximo === null
          ? x.presencas.filter((p) => !(p.perfilId === perfilId && p.data === data))
          : [...x.presencas.filter((p) => !(p.perfilId === perfilId && p.data === data)), { perfilId, data, presente: proximo, avisado: reg?.avisado ?? false }],
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function matricula(matriculaId: string, status: 'ATIVA' | 'CANCELADA') {
    setOcupado(matriculaId);
    try {
      await api('ebd-diario', { method: 'POST', body: { acao: 'matricula', matriculaId, status } });
      toast.success(status === 'ATIVA' ? 'Matrícula aprovada. O aluno foi avisado no app.' : 'Pedido recusado. A pessoa foi avisada no app.');
      await carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function avisar() {
    if (!dataAviso) return toast.error('Escolha o domingo.');
    setOcupado('avisar');
    try {
      const r = await api<{ avisados: number }>('ebd-diario', { method: 'POST', body: { acao: 'avisar', turmaId, data: dataAviso } });
      toast.success(r.avisados ? `${r.avisados} ${r.avisados === 1 ? 'aluno avisado' : 'alunos avisados'} no app.` : 'Nenhum ausente para avisar nesse domingo (ou já foram avisados).');
      await carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  function imprimir() {
    if (!d) return;
    const turma = d.turmas.find((t) => t.id === turmaId);
    const cab = d.datas.map((x) => `<th title="${escapar(x.titulo)}">${ddmm(x.data)}<br><small>L${x.numero}</small></th>`).join('');
    const linhas = d.alunos.map((a, i) => {
      const cels = d.datas.map((x) => { const p = mapa.get(`${a.perfilId}|${x.data}`); return `<td class="c">${p ? (p.presente ? 'P' : 'F') : ''}</td>`; }).join('');
      const pres = d.datas.filter((x) => mapa.get(`${a.perfilId}|${x.data}`)?.presente).length;
      return `<tr><td class="c">${i + 1}</td><td>${escapar(a.nome)}</td>${cels}<td class="c"><b>${pres}</b></td></tr>`;
    }).join('');
    const licoes = d.datas.map((x) => `<li><b>${ddmm(x.data)} · Lição ${x.numero}</b> — ${escapar(x.titulo)}</li>`).join('');
    const w = window.open('', '_blank');
    if (!w) return toast.error('O navegador bloqueou a janela de impressão.');
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Diário — ${escapar(turma?.nome ?? '')}</title>
      <style>@page{size:A4 landscape;margin:12mm}body{font-family:Arial,sans-serif;font-size:11px;color:#111}h1{font-size:16px;margin:0}p{margin:2px 0 10px}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:4px}th{background:#eee;font-size:10px}.c{text-align:center}ol{columns:2;font-size:10px;padding-left:16px}</style></head><body>
      <h1>Diário de classe · Escola Bíblica Dominical</h1>
      <p>Turma: <b>${escapar(turma?.nome ?? '')}</b>${turma?.professor ? ` · Professor(a): <b>${escapar(turma.professor)}</b>` : ''}${turma?.sala ? ` · Sala ${escapar(turma.sala)}` : ''} · ${escapar(d.trimestre ?? '')} · P = presente, F = falta</p>
      <table><thead><tr><th>#</th><th style="text-align:left">Aluno</th>${cab}<th>Presenças</th></tr></thead><tbody>${linhas || `<tr><td colspan="${d.datas.length + 3}" class="c">Nenhum aluno matriculado.</td></tr>`}</tbody></table>
      <h3>Lições do trimestre</h3><ol>${licoes}</ol>
      <script>window.onload=()=>{window.print()}</script></body></html>`);
    w.document.close();
  }

  const turma = d?.turmas.find((t) => t.id === turmaId);
  const hoje = hojeBrasil();

  return (
    <div className="flex min-h-full flex-col bg-[#f4f6f8] text-slate-900 antialiased dark:bg-slate-900 dark:text-slate-100">
      <header className="flex items-center gap-3 border-b border-[#e8ecf1] bg-white px-4 py-3 md:px-7 md:py-3.5 dark:border-slate-700 dark:bg-slate-800">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"><ClipboardCheck className="h-5 w-5" /></div>
        <div>
          <span className="hidden text-xs text-slate-500 md:block dark:text-slate-400">Mobile</span>
          <h1 className="text-[17px] font-bold">Diário da EBD</h1>
        </div>
        <p className="ml-auto hidden text-right text-xs text-slate-500 lg:block dark:text-slate-400">Matrículas, presença por domingo, diário impresso e aviso aos ausentes.</p>
      </header>

      <div className="flex flex-col gap-4 px-3 pb-10 pt-3 md:px-7 md:pt-4">
        {!d ? <div className={caixa}><Loader2 className="h-5 w-5 animate-spin" /></div> : (
          <>
            {d.pendentes.length > 0 && (
              <section className={caixa}>
                <p className="mb-2 text-sm font-bold">Pedidos de matrícula ({d.pendentes.length})</p>
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">Aluno</th><th className="p-2">Igreja</th><th className="p-2">Turma</th><th className="p-2">Pedido em</th><th className="p-2" /></tr></thead>
                    <tbody>
                      {d.pendentes.map((p) => (
                        <tr key={p.matriculaId} className="border-t border-slate-100 dark:border-slate-700">
                          <td className="p-2 font-semibold">{p.nome}</td>
                          <td className="p-2">{p.igreja ?? '—'}</td>
                          <td className="p-2">{p.turma}</td>
                          <td className="p-2 whitespace-nowrap">{new Date(p.criadoEm).toLocaleDateString('pt-BR')}</td>
                          <td className="p-2">
                            <div className="flex justify-end gap-2">
                              <Permissao chave="mobile_ebd_diario.diario.aprovar_matricula" rotulo="Aprovar matrícula — Diário da EBD" herda="mobile_ebd_diario.view"><button type="button" className={botaoClaro} disabled={!!ocupado} onClick={() => matricula(p.matriculaId, 'ATIVA')}><Check className="h-4 w-4" /> Aprovar</button></Permissao>
                              <Permissao chave="mobile_ebd_diario.diario.recusar_matricula" rotulo="Recusar matrícula — Diário da EBD" herda="mobile_ebd_diario.view"><button type="button" className={botaoClaro} disabled={!!ocupado} onClick={() => matricula(p.matriculaId, 'CANCELADA')}><X className="h-4 w-4" /> Recusar</button></Permissao>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className={caixa}>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs font-semibold text-slate-500">Turma<br />
                  <select className={`${input} mt-1 min-w-56`} value={turmaId} onChange={(e) => void carregar(e.target.value, trimestre)}>
                    {d.turmas.length === 0 && <option value="">Nenhuma turma cadastrada</option>}
                    {d.turmas.map((t) => <option key={t.id} value={t.id}>{t.nome} ({t.alunos})</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-500">Trimestre<br />
                  <select className={`${input} mt-1`} value={trimestre} onChange={(e) => void carregar(turmaId, e.target.value)}>
                    {d.trimestres.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
                <div className="ml-auto flex flex-wrap items-end gap-2">
                  <label className="text-xs font-semibold text-slate-500">Avisar ausentes do domingo<br />
                    <select className={`${input} mt-1`} value={dataAviso} onChange={(e) => setDataAviso(e.target.value)}>
                      <option value="">— escolha —</option>
                      {d.datas.filter((x) => x.data <= hoje).map((x) => <option key={x.data} value={x.data}>{ddmm(x.data)} · Lição {x.numero}</option>)}
                    </select>
                  </label>
                  <Permissao chave="mobile_ebd_diario.diario.avisar_ausentes" rotulo="Avisar ausentes no app — Diário da EBD" herda="mobile_ebd_diario.view"><button type="button" className={botaoClaro} disabled={!!ocupado || !turmaId} onClick={avisar}>{ocupado === 'avisar' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Avisar no app</button></Permissao>
                  <Permissao chave="mobile_ebd_diario.diario.imprimir" rotulo="Imprimir diário — Diário da EBD" herda="mobile_ebd_diario.view"><button type="button" className={botaoClaro} disabled={!turmaId} onClick={imprimir}><Printer className="h-4 w-4" /> Imprimir diário</button></Permissao>
                </div>
              </div>
              {turma && <p className="mt-3 text-xs text-slate-500">{turma.professor ? `Professor(a): ${turma.professor} · ` : ''}{d.alunos.length} {d.alunos.length === 1 ? 'aluno' : 'alunos'} · clique na célula: <b>P</b> presente → <b>F</b> falta → em branco</p>}
            </section>

            <section className={`${caixa} overflow-auto p-0`}>
              {d.datas.length === 0 ? <p className="p-4 text-sm text-slate-500">Nenhuma lição cadastrada neste trimestre (Mobile › EBD e jogos › Lições).</p>
                : d.alunos.length === 0 ? <p className="p-4 text-sm text-slate-500">{turmaId ? 'Nenhum aluno matriculado nesta turma. Os pedidos feitos pelo app aparecem acima para aprovar.' : 'Cadastre as turmas em Mobile › EBD e jogos › Turmas.'}</p>
                : (
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-700">
                      <tr>
                        <th className="sticky left-0 bg-slate-50 p-2 text-left dark:bg-slate-700">Aluno</th>
                        {d.datas.map((x) => <th key={x.data} className="p-2 text-center" title={`Lição ${x.numero}: ${x.titulo}`}>{ddmm(x.data)}<br /><span className="font-normal">L{x.numero}</span></th>)}
                        <th className="p-2 text-center">Presenças</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.alunos.map((a) => {
                        const pres = d.datas.filter((x) => mapa.get(`${a.perfilId}|${x.data}`)?.presente).length;
                        const marcadas = d.datas.filter((x) => mapa.has(`${a.perfilId}|${x.data}`)).length;
                        return (
                          <tr key={a.perfilId} className="border-t border-slate-100 dark:border-slate-700">
                            <td className="sticky left-0 bg-white p-2 dark:bg-slate-800"><span className="font-semibold">{a.nome}</span>{a.igreja ? <span className="block text-xs text-slate-500">{a.igreja}</span> : null}</td>
                            {d.datas.map((x) => {
                              const p = mapa.get(`${a.perfilId}|${x.data}`);
                              const k = `${a.perfilId}|${x.data}`;
                              return (
                                <td key={x.data} className="p-1 text-center">
                                  <Permissao chave="mobile_ebd_diario.diario.marcar_presenca" rotulo="Marcar presença — Diário da EBD" herda="mobile_ebd_diario.view"><button type="button" disabled={ocupado === k || x.data > hoje} onClick={() => marcar(a.perfilId, x.data)}
                                    title={x.data > hoje ? 'Domingo ainda não chegou' : p ? (p.presente ? 'Presente' : p.avisado ? 'Falta (avisado no app)' : 'Falta') : 'Sem registro'}
                                    className={`h-8 w-8 rounded-lg text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${p ? (p.presente ? 'bg-emerald-600 text-white' : 'bg-red-500 text-white') : 'border border-slate-200 dark:border-slate-600'}`}>{p ? (p.presente ? 'P' : 'F') : ''}</button></Permissao>
                                </td>
                              );
                            })}
                            <td className="p-2 text-center text-xs"><b>{pres}</b>{marcadas ? ` / ${marcadas}` : ''}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
