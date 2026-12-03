import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Printer, Save, Trash2, X } from 'lucide-react';
import { apiBase } from '../../lib/apiBase';
import { Permissao } from '../../lib/permissoes/Permissao';
import {
  CAMPOS_CARTEIRINHA, CSS_CARTAO, EXEMPLO_CARTEIRINHA, ROTULO_CAMPO, htmlCartao, layoutDaFace, novoCampo,
  type CampoLayout, type Face,
} from '../../lib/impressao/carteirinha';

export type ModeloLayout = {
  id: number;
  nome: string;
  frente?: string | null;
  verso?: string | null;
  largura?: number | string | null;
  altura?: number | string | null;
  layout_frente?: unknown;
  layout_verso?: unknown;
  config_impressao_id?: string | null;
};

type Perfil = { id: string; nome: string; padrao: boolean; ativo: boolean };

const ESCALA_PX = 6; // px por mm na prévia (85,6 mm ≈ 514 px)

/**
 * Posiciona os dados do membro (nome, ROL, título, foto...) sobre a arte da
 * frente e do verso. Arrastar na prévia ou digitar X/Y em mm.
 */
export function LayoutCarteirinhaModal({ modelo, onClose, onSaved }: { modelo: ModeloLayout; onClose: () => void; onSaved: () => void }) {
  const largura = Number(modelo.largura) || 85.6;
  const altura = Number(modelo.altura) || 54;
  const [face, setFace] = useState<Face>('frente');
  // Aba Prévia: frente e verso com dados fictícios, só para ver (sem arrastar).
  const [verPrevia, setVerPrevia] = useState(false);
  const [layouts, setLayouts] = useState<Record<Face, CampoLayout[]>>(() => ({ frente: layoutDaFace(modelo, 'frente'), verso: layoutDaFace(modelo, 'verso') }));
  const [sel, setSel] = useState(0);
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [perfilId, setPerfilId] = useState(modelo.config_impressao_id || '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const arrasto = useRef<{ i: number; x0: number; y0: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('mrm_token');
    fetch(`${apiBase}/finance/config-impressao?tipo=CARTEIRINHA`, { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.json() : { perfis: [] }))
      .then((j) => setPerfis((j.perfis || []).filter((p: Perfil) => p.ativo)))
      .catch(() => setPerfis([]));
  }, []);

  const campos = layouts[face];
  const atual = campos[sel] as CampoLayout | undefined;
  const arte = face === 'frente' ? modelo.frente : modelo.verso;
  const previa = useMemo(() => htmlCartao(arte, campos, null, largura, altura, true), [arte, campos, largura, altura]);
  const exemplos = useMemo(() => (['frente', 'verso'] as Face[]).map((f) => ({
    f, html: htmlCartao(f === 'frente' ? modelo.frente : modelo.verso, layouts[f], null, largura, altura, true, EXEMPLO_CARTEIRINHA),
  })), [layouts, modelo.frente, modelo.verso, largura, altura]);

  function alterar(i: number, p: Partial<CampoLayout>) {
    setLayouts((l) => ({ ...l, [face]: l[face].map((c, k) => (k === i ? { ...c, ...p } : c)) }));
  }
  function adicionar(campo: string) {
    setLayouts((l) => ({ ...l, [face]: [...l[face], novoCampo(campo, 6 + l[face].length * 5)] }));
    setSel(campos.length);
  }
  function remover(i: number) {
    setLayouts((l) => ({ ...l, [face]: l[face].filter((_, k) => k !== i) }));
    setSel(0);
  }

  function inicioArrasto(e: React.PointerEvent<HTMLDivElement>) {
    // Acha o campo mais próximo do clique (a prévia é HTML pronto, sem eventos por campo).
    const caixa = e.currentTarget.getBoundingClientRect();
    const mx = (e.clientX - caixa.left) / ESCALA_PX, my = (e.clientY - caixa.top) / ESCALA_PX;
    let melhor = -1, dist = Infinity;
    campos.forEach((c, i) => {
      const alt = c.campo === 'foto' ? c.altura ?? 26 : c.fontePt * 0.45;
      const dentro = mx >= c.x && mx <= c.x + c.largura && my >= c.y && my <= c.y + alt;
      const d = dentro ? 0 : Math.hypot(mx - c.x, my - c.y);
      if (d < dist) { dist = d; melhor = i; }
    });
    if (melhor < 0 || dist > 8) return;
    setSel(melhor);
    arrasto.current = { i: melhor, x0: e.clientX, y0: e.clientY, cx: campos[melhor].x, cy: campos[melhor].y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moverArrasto(e: React.PointerEvent<HTMLDivElement>) {
    const a = arrasto.current;
    if (!a) return;
    const r = (v: number) => Math.round(v * 2) / 2;
    alterar(a.i, { x: r(a.cx + (e.clientX - a.x0) / ESCALA_PX), y: r(a.cy + (e.clientY - a.y0) / ESCALA_PX) });
  }

  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      const token = localStorage.getItem('mrm_token');
      const res = await fetch(`${apiBase}/credential-models/${modelo.id}/layout`, {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ layoutFrente: layouts.frente, layoutVerso: layouts.verso, configImpressaoId: perfilId || null }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Não foi possível salvar o layout.');
      onSaved();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar o layout.');
    } finally {
      setSalvando(false);
    }
  }

  const inp = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white';
  const num = (rotulo: string, valor: number, set: (v: number) => void, passo = 0.5) => (
    <label className="flex flex-col gap-1 text-xs text-slate-500">
      {rotulo}
      <input type="number" step={passo} value={valor} onChange={(e) => set(Number(e.target.value))} className={inp} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 py-6">
      <div className="mx-4 my-auto w-full max-w-5xl rounded-[22px] bg-white shadow-[0_30px_70px_-20px_rgba(15,23,42,.45)] dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">Layout de impressão — {modelo.nome}</h2>
            <p className="text-xs text-slate-500">Arraste os campos na prévia ou ajuste X/Y em milímetros. Cartão de {largura} × {altura} mm.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-5 p-5 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['frente', 'verso'] as Face[]).map((f) => (
                <button key={f} type="button" data-sem-permissao="troca de aba da prévia" onClick={() => { setFace(f); setSel(0); setVerPrevia(false); }}
                  className={`h-9 flex-1 rounded-lg text-sm font-semibold capitalize ${!verPrevia && face === f ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>
                  {f}
                </button>
              ))}
              <button type="button" data-sem-permissao="troca de aba da prévia" onClick={() => setVerPrevia(true)}
                className={`h-9 flex-1 rounded-lg text-sm font-semibold ${verPrevia ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>
                Prévia
              </button>
            </div>
            {verPrevia ? (
              <div className="flex flex-col gap-4 overflow-auto rounded-xl bg-slate-100 p-4 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Como o cartão sai impresso, com dados fictícios (nenhum membro real).</p>
                {exemplos.map(({ f, html }) => (
                  <div key={f} className="flex flex-col items-center gap-1.5">
                    <span className="text-xs font-bold uppercase tracking-[.06em] text-slate-500">{f}</span>
                    <div className="relative bg-white shadow-sm" style={{ width: largura * ESCALA_PX, height: altura * ESCALA_PX }}>
                      <div style={{ transform: `scale(${ESCALA_PX / (96 / 25.4)})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
                        <style>{CSS_CARTAO}</style>
                        <div dangerouslySetInnerHTML={{ __html: html }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (<>
            <div className="overflow-auto rounded-xl bg-slate-100 p-4 dark:bg-slate-800">
              <div
                className="relative mx-auto cursor-move select-none bg-white"
                style={{ width: largura * ESCALA_PX, height: altura * ESCALA_PX, touchAction: 'none' }}
                onPointerDown={inicioArrasto}
                onPointerMove={moverArrasto}
                onPointerUp={() => { arrasto.current = null; }}
              >
                <div style={{ transform: `scale(${ESCALA_PX / (96 / 25.4)})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
                  <style>{CSS_CARTAO}</style>
                  <div dangerouslySetInnerHTML={{ __html: previa }} />
                </div>
                {atual && (
                  <div className="pointer-events-none absolute rounded-sm ring-2 ring-emerald-500"
                    style={{ left: atual.x * ESCALA_PX, top: atual.y * ESCALA_PX, width: atual.largura * ESCALA_PX, height: (atual.campo === 'foto' ? atual.altura ?? 26 : atual.fontePt * 0.45) * ESCALA_PX }} />
                )}
              </div>
            </div>
            {!arte && <p className="mt-2 text-xs text-amber-600">Este modelo não tem imagem de {face}. Os dados saem sobre o papel em branco.</p>}
            </>)}

            <div className="mt-4 flex flex-wrap gap-1.5">
              {CAMPOS_CARTEIRINHA.filter((c) => !campos.some((x) => x.campo === c.campo)).map((c) => (
                <Permissao key={c.campo} chave="credential_models.modelos_credencial.layout" rotulo="Layout de impressão — Modelos Credencial" herda="credential_models.edit">
                  <button type="button" onClick={() => adicionar(c.campo)}
                    className="flex h-8 items-center gap-1 rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-slate-900 dark:border-slate-600 dark:text-slate-300">
                  <Plus className="h-3.5 w-3.5" />{c.rotulo}
                </button>
                </Permissao>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
              {campos.map((c, i) => (
                <button key={`${c.campo}-${i}`} type="button" onClick={() => setSel(i)}
                  className={`flex h-9 items-center justify-between rounded-lg px-3 text-left text-sm ${i === sel ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200'}`}>
                  <span>{ROTULO_CAMPO[c.campo]}</span>
                  <span className="text-xs opacity-70">{c.x} · {c.y}</span>
                </button>
              ))}
              {campos.length === 0 && <p className="text-sm text-slate-500">Nenhum campo nesta face.</p>}
            </div>

            {atual && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                {num('X (mm)', atual.x, (v) => alterar(sel, { x: v }))}
                {num('Y (mm)', atual.y, (v) => alterar(sel, { y: v }))}
                {num('Largura (mm)', atual.largura, (v) => alterar(sel, { largura: v }))}
                {atual.campo === 'foto'
                  ? num('Altura (mm)', atual.altura ?? 26, (v) => alterar(sel, { altura: v }))
                  : num('Fonte (pt)', atual.fontePt, (v) => alterar(sel, { fontePt: v }))}
                {atual.campo !== 'foto' && (
                  <>
                    <label className="flex flex-col gap-1 text-xs text-slate-500">
                      Alinhamento
                      <select value={atual.alinhamento} onChange={(e) => alterar(sel, { alinhamento: e.target.value as CampoLayout['alinhamento'] })} className={inp}>
                        <option value="left">Esquerda</option><option value="center">Centro</option><option value="right">Direita</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-500">
                      Cor
                      <input type="color" value={atual.cor} onChange={(e) => alterar(sel, { cor: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-600" />
                    </label>
                    <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <input type="checkbox" checked={atual.negrito} onChange={(e) => alterar(sel, { negrito: e.target.checked })} /> Negrito
                    </label>
                    <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <input type="checkbox" checked={atual.maiusculas} onChange={(e) => alterar(sel, { maiusculas: e.target.checked })} /> Maiúsculas
                    </label>
                  </>
                )}
                <Permissao chave="credential_models.modelos_credencial.layout" rotulo="Layout de impressão — Modelos Credencial" herda="credential_models.edit">
                  <button type="button" onClick={() => remover(sel)} className="col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                    <Trash2 className="h-4 w-4" />Tirar {ROTULO_CAMPO[atual.campo]}
                  </button>
                </Permissao>
              </div>
            )}

            <label className="flex flex-col gap-1 text-xs text-slate-500">
              <span className="flex items-center gap-1"><Printer className="h-3.5 w-3.5" />Perfil de impressão</span>
              <select value={perfilId} onChange={(e) => setPerfilId(e.target.value)} className={inp}>
                <option value="">Padrão do campo (Secretaria → Config. de Impressão)</option>
                {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.padrao ? ' (padrão)' : ''}</option>)}
              </select>
            </label>

            {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{erro}</p>}

            <Permissao chave="credential_models.modelos_credencial.layout" rotulo="Layout de impressão — Modelos Credencial" herda="credential_models.edit">
              <button type="button" onClick={salvar} disabled={salvando}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar layout
              </button>
            </Permissao>
          </div>
        </div>
      </div>
    </div>
  );
}
