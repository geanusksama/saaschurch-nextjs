/**
 * Painel Mobile — ferramentas acima da lista de alguns recursos:
 *
 * - Cultos: "Importar do YouTube" (prévia dos últimos envios do canal).
 * - Avisos e notificações: modelos prontos (convite para o culto, ao vivo,
 *   alerta geral…) que viram notificação no celular e aviso no sino do app.
 * - Jogos: "Buscar questões novas" (IA escreve, o servidor tira as repetidas,
 *   a pessoa confere a prévia e grava só as marcadas).
 *
 * Toda importação mostra prévia em tabela antes de gravar.
 */
import { useState } from 'react';
import { Loader2, Sparkles, PlaySquare, BellRing, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Permissao } from '../../lib/permissoes/Permissao';
import { api, enviarImagem } from './api';

const caixa = 'mb-4 rounded-2xl border border-[#e8ecf1] bg-white p-4 dark:border-slate-700 dark:bg-slate-800';
const input = 'w-full px-3 py-2 border-[1.5px] border-slate-200 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-white outline-none focus:border-slate-900';
const botao = 'inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900';
const botaoClaro = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold hover:border-slate-900 disabled:opacity-50 dark:border-slate-600';

// ── YouTube ────────────────────────────────────────────────────────────────
interface VideoCanal { videoId: string; titulo: string; url: string; capa: string; publicadoEm: string; short: boolean; pregador: string | null; jaCadastrado: boolean }
const CANAL_SALVO = 'mobile_canal_youtube';

export function ImportarYoutube({ onImportou }: { onImportou: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [canal, setCanal] = useState(() => (typeof window === 'undefined' ? '' : localStorage.getItem(CANAL_SALVO) ?? ''));
  const [videos, setVideos] = useState<VideoCanal[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [tipo, setTipo] = useState<'VIDEO' | 'SHORT'>('VIDEO');
  const [ocupado, setOcupado] = useState(false);

  async function buscar() {
    if (!canal.trim()) return toast.error('Cole o link do canal do YouTube.');
    setOcupado(true);
    try {
      const r = await api<{ videos: VideoCanal[] }>('youtube', { method: 'POST', body: { acao: 'previa', canal } });
      localStorage.setItem(CANAL_SALVO, canal.trim());
      setVideos(r.videos);
      const tipoInicial = r.videos.some((v) => !v.short) ? 'VIDEO' : 'SHORT';
      setTipo(tipoInicial);
      // já marca os 4 mais recentes que ainda não estão no app
      setMarcados(new Set(r.videos.filter((v) => !v.jaCadastrado && v.short === (tipoInicial === 'SHORT')).slice(0, 4).map((v) => v.videoId)));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function importar() {
    setOcupado(true);
    try {
      const r = await api<{ criados: number }>('youtube', { method: 'POST', body: { acao: 'importar', canal, ids: [...marcados], tipo } });
      toast.success(r.criados ? `${r.criados} ${r.criados === 1 ? 'vídeo importado' : 'vídeos importados'} e publicados no app.` : 'Nada novo: os marcados já estavam no app.');
      setVideos(null);
      setAberto(false);
      onImportou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      {!aberto ? (
        <Permissao chave="tela_mobile_recursos.mobile_recurso.importar_youtube" rotulo="Importar do YouTube — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={`${botaoClaro} mb-4`} onClick={() => setAberto(true)}><PlaySquare className="h-4 w-4" /> Importar do YouTube</button></Permissao>
      ) : (
        <div className={caixa}>
          <p className="mb-2 text-sm font-semibold">Importar do YouTube</p>
          <div className="flex flex-col gap-2 md:flex-row">
            <input className={input} placeholder="https://www.youtube.com/@canal ou /channel/UC…" value={canal} onChange={(e) => setCanal(e.target.value)} />
            <button type="button" className={botao} disabled={ocupado} onClick={buscar}>{ocupado && !videos ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Buscar vídeos</button>
            <button type="button" className={botaoClaro} onClick={() => { setAberto(false); setVideos(null); }}>Fechar</button>
          </div>
          {videos && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <span>Importar como:</span>
                <label className="inline-flex items-center gap-1"><input type="radio" checked={tipo === 'VIDEO'} onChange={() => setTipo('VIDEO')} /> Vídeo (culto)</label>
                <label className="inline-flex items-center gap-1"><input type="radio" checked={tipo === 'SHORT'} onChange={() => setTipo('SHORT')} /> Short</label>
                <span className="text-slate-500">{marcados.size} marcado(s)</span>
              </div>
              <div className="mt-3 max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-slate-600">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-700"><tr><th className="p-2" /><th className="p-2">Capa</th><th className="p-2">Título</th><th className="p-2">Data</th><th className="p-2">Situação</th></tr></thead>
                  <tbody>
                    {videos.map((v) => (
                      <tr key={v.videoId} className="border-t border-slate-100 dark:border-slate-700">
                        <td className="p-2"><input type="checkbox" disabled={v.jaCadastrado} checked={marcados.has(v.videoId)}
                          onChange={(e) => setMarcados((m) => { const n = new Set(m); if (e.target.checked) n.add(v.videoId); else n.delete(v.videoId); return n; })} /></td>
                        <td className="p-2"><img src={v.capa} alt="" className="h-12 w-20 rounded object-cover" /></td>
                        <td className="p-2"><a href={v.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{v.titulo}</a>{v.short ? <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs dark:bg-slate-700">short</span> : null}{v.pregador ? <div className="text-xs text-slate-500">{v.pregador}</div> : null}</td>
                        <td className="p-2 whitespace-nowrap">{v.publicadoEm ? new Date(v.publicadoEm).toLocaleDateString('pt-BR') : '—'}</td>
                        <td className="p-2 text-xs">{v.jaCadastrado ? 'Já está no app' : 'Novo'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3"><Permissao chave="tela_mobile_recursos.mobile_recurso.importar_youtube" rotulo="Importar do YouTube — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botao} disabled={ocupado || marcados.size === 0} onClick={importar}>{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Importar e publicar {marcados.size}</button></Permissao></div>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ── Avisos (modelos) ────────────────────────────────────────────────────────
interface Modelo { nome: string; tipo: string; titulo: string; corpo: string; pedeLink?: boolean; pedeImagem?: boolean }
const MODELOS: Modelo[] = [
  { nome: 'Convite para o culto', tipo: 'EVENT', pedeImagem: true, titulo: 'Hoje tem culto! 🙌', corpo: 'Venha adorar ao Senhor conosco hoje às 19h30 no Templo Sede. Traga sua família e um amigo!' },
  { nome: 'Culto ao vivo', tipo: 'LIVE', pedeLink: true, titulo: 'Estamos ao vivo! 🔴', corpo: 'O culto já começou. Toque para assistir e adorar conosco.' },
  { nome: 'Santa Ceia', tipo: 'EVENT', pedeImagem: true, titulo: 'Domingo é dia de Santa Ceia', corpo: 'Prepare seu coração: neste domingo celebramos a Ceia do Senhor. Não falte!' },
  { nome: 'Escola Bíblica', tipo: 'EVENT', titulo: 'Escola Bíblica Dominical', corpo: 'Neste domingo às 9h tem EBD. Leve sua Bíblia e sua revista!' },
  { nome: 'Convocação de oração', tipo: 'EVENT', titulo: 'Convocação de oração e jejum', corpo: 'A igreja está convocada para um tempo de oração. Participe!' },
  { nome: 'Evento especial', tipo: 'EVENT', pedeImagem: true, pedeLink: true, titulo: 'Não perca: ', corpo: 'Garanta sua presença. Toque para ver os detalhes.' },
  { nome: 'Alerta geral', tipo: 'SEC', titulo: 'Aviso importante', corpo: '' },
  { nome: 'Texto livre', tipo: 'EVENT', pedeImagem: true, pedeLink: true, titulo: '', corpo: '' },
];

export function ModelosAviso({ onEnviou }: { onEnviou: () => void }) {
  const [m, setM] = useState<Modelo | null>(null);
  const [titulo, setTitulo] = useState('');
  const [corpo, setCorpo] = useState('');
  const [imagem, setImagem] = useState('');
  const [link, setLink] = useState('');
  const [ocupado, setOcupado] = useState(false);

  function escolher(x: Modelo) {
    setM(x); setTitulo(x.titulo); setCorpo(x.corpo); setImagem(''); setLink('');
  }

  async function enviar() {
    if (!m) return;
    if (!titulo.trim()) return toast.error('Escreva o título.');
    setOcupado(true);
    try {
      await api('alertas', { method: 'POST', body: { titulo: titulo.trim(), corpo: corpo.trim(), tipo: m.tipo, imagemUrl: imagem || null, link: link.trim() || null } });
      toast.success('Aviso enviado: aparece no sino e como notificação no celular de quem está com o app aberto ou em segundo plano.');
      setM(null);
      onEnviou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <div className={caixa}>
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><BellRing className="h-4 w-4" /> Enviar notificação — escolha um modelo</p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {MODELOS.map((x) => (
            <button key={x.nome} type="button" onClick={() => escolher(x)}
              className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold ${m?.nome === x.nome ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : 'border-slate-200 hover:border-slate-900 dark:border-slate-600'}`}>
              {x.nome}
            </button>
          ))}
        </div>
        {m && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <label className="text-xs font-semibold text-slate-500">Título<input className={`${input} mt-1`} maxLength={255} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
              <label className="text-xs font-semibold text-slate-500">Mensagem<textarea className={`${input} mt-1`} rows={3} value={corpo} onChange={(e) => setCorpo(e.target.value)} /></label>
              {(m.pedeLink || link) && <label className="text-xs font-semibold text-slate-500">Link (opcional)<input className={`${input} mt-1`} placeholder="https://youtube.com/…" value={link} onChange={(e) => setLink(e.target.value)} /></label>}
              {(m.pedeImagem || imagem) && (
                <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold dark:border-slate-600">
                  <ImagePlus className="h-4 w-4" /> {imagem ? 'Trocar imagem' : 'Imagem (arte do convite)'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    try { setImagem(await enviarImagem(f, 'avisos')); } catch (err) { toast.error((err as Error).message); }
                  }} />
                </label>
              )}
              <div className="flex gap-2">
                <Permissao chave="tela_mobile_recursos.mobile_recurso.enviar_aviso_modelo" rotulo="Enviar aviso por modelo — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botao} disabled={ocupado} onClick={enviar}>{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Enviar para o campo</button></Permissao>
                <button type="button" className={botaoClaro} onClick={() => setM(null)}>Cancelar</button>
              </div>
            </div>
            {/* prévia de como chega no celular */}
            <div className="rounded-2xl bg-slate-100 p-3 dark:bg-slate-900">
              <p className="mb-2 text-xs text-slate-500">Prévia no celular</p>
              <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-800">
                <p className="text-sm font-semibold">{titulo || 'Título'}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">{corpo || 'Mensagem'}</p>
                {imagem ? <img src={imagem} alt="" className="mt-2 max-h-48 w-full rounded-lg object-cover" /> : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ── Questões novas para os jogos ───────────────────────────────────────────
type Questao = Record<string, unknown>;
const NOMES_JOGO: [string, string][] = [['QUIZ', 'Quiz'], ['VF', 'Verdadeiro ou falso'], ['FORCA', 'Forca']];

function resumo(jogo: string, q: Questao): string {
  if (jogo === 'QUIZ') return `${q.pergunta} → ${(q.opcoes as string[])[Number(q.correta)]}`;
  if (jogo === 'VF') return `${q.afirmacao} (${q.verdadeiro ? 'Verdadeiro' : 'Falso'})`;
  return `${q.palavra} — ${q.dica}`;
}

export function GerarQuestoes({ onSalvou }: { onSalvou: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [jogo, setJogo] = useState('QUIZ');
  const [qtd, setQtd] = useState(20);
  const [tema, setTema] = useState('');
  const [novas, setNovas] = useState<Questao[] | null>(null);
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [ocupado, setOcupado] = useState(false);

  async function gerar() {
    setOcupado(true);
    try {
      const r = await api<{ novas: Questao[]; repetidas: number }>('jogos-gerar', { method: 'POST', body: { jogo, quantidade: qtd, tema } });
      setNovas(r.novas);
      setMarcadas(new Set(r.novas.map((_, i) => i)));
      toast.success(`${r.novas.length} questões novas${r.repetidas ? ` (${r.repetidas} repetidas descartadas)` : ''}.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function salvar() {
    if (!novas) return;
    setOcupado(true);
    let ok = 0;
    try {
      for (const i of [...marcadas].sort((a, b) => a - b)) {
        await api('jogos', { method: 'POST', body: { jogo, dados: novas[i], ativo: true, ordem: 0 } });
        ok++;
      }
      toast.success(`${ok} questões salvas e ativas no app.`);
      setNovas(null);
      onSalvou();
    } catch (e) {
      toast.error(`${ok} salvas. Parou em: ${(e as Error).message}`);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      {!aberto ? (
        <Permissao chave="tela_mobile_recursos.mobile_recurso.gerar_questoes" rotulo="Buscar questões novas — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={`${botaoClaro} mb-4`} onClick={() => setAberto(true)}><Sparkles className="h-4 w-4" /> Buscar questões novas</button></Permissao>
      ) : (
        <div className={caixa}>
          <p className="mb-1 text-sm font-semibold">Buscar questões novas</p>
          <p className="mb-3 text-xs text-slate-500">A IA escreve questões bíblicas e o sistema descarta as que já existem no banco. Confira a prévia e salve só as que quiser.</p>
          <div className="flex flex-col gap-2 md:flex-row">
            <select className={input} value={jogo} onChange={(e) => { setJogo(e.target.value); setNovas(null); }}>{NOMES_JOGO.map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
            <input type="number" min={1} max={30} className={input} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} />
            <input className={input} placeholder="Tema (opcional): ex. Vida de Davi, Atos dos Apóstolos" value={tema} onChange={(e) => setTema(e.target.value)} />
            <Permissao chave="tela_mobile_recursos.mobile_recurso.gerar_questoes" rotulo="Buscar questões novas — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botao} disabled={ocupado} onClick={gerar}>{ocupado && !novas ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Gerar</button></Permissao>
            <button type="button" className={botaoClaro} onClick={() => { setAberto(false); setNovas(null); }}>Fechar</button>
          </div>
          {novas && (
            <>
              <div className="mt-3 max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-slate-600">
                <table className="w-full text-sm">
                  <tbody>
                    {novas.map((q, i) => (
                      <tr key={i} className="border-t border-slate-100 first:border-0 dark:border-slate-700">
                        <td className="w-8 p-2"><input type="checkbox" checked={marcadas.has(i)} onChange={(e) => setMarcadas((m) => { const n = new Set(m); if (e.target.checked) n.add(i); else n.delete(i); return n; })} /></td>
                        <td className="p-2">{resumo(jogo, q)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3"><Permissao chave="tela_mobile_recursos.mobile_recurso.gerar_questoes" rotulo="Buscar questões novas — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botao} disabled={ocupado || marcadas.size === 0} onClick={salvar}>{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Salvar {marcadas.size} questões</button></Permissao></div>
            </>
          )}
        </div>
      )}
    </>
  );
}
