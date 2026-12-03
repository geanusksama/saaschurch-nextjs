/**
 * Configuração de Impressão — perfis de papel e impressora por documento
 * (recibo, carteirinha, etiquetas, relatórios): tamanho do papel, bobina
 * térmica, margens, calibração X/Y, escala, fonte, cópias por folha (grade),
 * espaço entre colunas/linhas, frente e verso e vias.
 *
 * A "página de teste" imprime a grade com régua em mm: mede-se no papel onde
 * a impressora errou e corrige-se o deslocamento X/Y.
 */
import { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Lock, Plus, Printer, Save, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePermissions } from '../../lib/usePermissions';
import { Permissao } from '../../lib/permissoes/Permissao';
import { ConfirmDialog } from '../../components/app-ui/shared/ConfirmDialog';
import { apiFin, usuarioSalvo } from './financeiroApi';
import {
  cssPagina, dimensoesFolha, PADRAO_POR_TIPO, PAPEIS, posicoesGrade, ROTULO_TIPO, TIPOS_IMPRESSAO,
  type ConfigImpressao as Config, type TipoImpressao,
} from '../../lib/impressao/config';

const PERM = 'config_impressao';

const novoPerfil = (tipo: TipoImpressao): Config => ({ tipo, nome: '', ...PADRAO_POR_TIPO[tipo] });

/** Finanças: só o recibo. Secretaria: carteirinha, etiquetas e relatórios (pedido do dono, 04/12/2026). */
const TIPOS_FINANCAS: readonly TipoImpressao[] = ['RECIBO'];
const TIPOS_SECRETARIA: readonly TipoImpressao[] = ['CARTEIRINHA', 'ETIQUETA', 'RELATORIO'];
export function ConfigImpressaoFinancas() { return <ConfigImpressao tipos={TIPOS_FINANCAS} />; }
export function ConfigImpressaoSecretaria() { return <ConfigImpressao tipos={TIPOS_SECRETARIA} />; }

export default function ConfigImpressao({ tipos = TIPOS_IMPRESSAO }: { tipos?: readonly TipoImpressao[] }) {
  const { canView } = usePermissions(usuarioSalvo().profileType || 'church');
  const [perfis, setPerfis] = useState<Config[]>([]);
  const [tipo, setTipo] = useState<TipoImpressao>(tipos[0]);
  const [edit, setEdit] = useState<Config>(() => novoPerfil(tipos[0]));
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Config | null>(null);

  async function carregar(manterId?: string) {
    setCarregando(true);
    try {
      const r = await apiFin<{ perfis: Config[] }>('/finance/config-impressao');
      setPerfis(r.perfis);
      const alvo = r.perfis.find((p) => p.id === manterId);
      if (alvo) setEdit(alvo);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao carregar.'); } finally { setCarregando(false); }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial da tela
  useEffect(() => { void carregar(); }, []);

  const doTipo = perfis.filter((p) => p.tipo === tipo);
  const set = <K extends keyof Config>(k: K, v: Config[K]) => setEdit((e) => ({ ...e, [k]: v }));
  const numSet = (k: keyof Config) => (ev: React.ChangeEvent<HTMLInputElement>) => set(k, (ev.target.value === '' ? null : Number(ev.target.value.replace(',', '.'))) as never);

  function escolherPapel(id: string) {
    const p = PAPEIS.find((x) => x.id === id);
    if (!p) return;
    setEdit((e) => ({ ...e, papel: id, ...(id === 'PERSONALIZADO' ? {} : { papelLarguraMm: p.largura, papelAlturaMm: p.altura }) }));
  }

  async function salvar() {
    setSalvando(true);
    try {
      const r = await apiFin<{ id: string }>('/finance/config-impressao', { method: 'POST', body: JSON.stringify(edit) });
      toast.success('Perfil salvo.');
      await carregar(r.id);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'); } finally { setSalvando(false); }
  }

  async function remover() {
    if (!excluir?.id) return;
    setSalvando(true);
    try {
      await apiFin(`/finance/config-impressao?id=${excluir.id}`, { method: 'DELETE' });
      toast.success('Perfil excluído.');
      setExcluir(null); setEdit(novoPerfil(tipo)); await carregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível excluir.'); } finally { setSalvando(false); }
  }

  if (!canView(PERM)) {
    return (
      <div className="p-6"><div className="flex max-w-lg items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-800">
        <Lock className="mt-0.5 h-5 w-5 text-slate-400" /><div><h2 className="text-sm font-bold">Sem acesso a esta tela</h2>
          <p className="mt-1 text-xs text-slate-500">Peça ao administrador a permissão &ldquo;Configuração de Impressão&rdquo;.</p></div></div></div>
    );
  }

  const campo = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-white';
  const num = (k: keyof Config, rotulo: string, passo = 0.5, dica?: string) => (
    <label key={k} className="block" title={dica}><span className="mb-1 block text-[11px] font-semibold text-slate-500">{rotulo}</span>
      <input type="number" step={passo} value={(edit[k] as number | null) ?? ''} onChange={numSet(k)} className={campo} /></label>
  );
  const grade = edit.tipo === 'CARTEIRINHA' || edit.tipo === 'ETIQUETA';

  return (
    <div className="p-6 text-slate-900 dark:text-slate-100">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600"><Printer className="h-5 w-5 text-white" /></div>
        <div><h1 className="text-xl font-bold text-slate-800 dark:text-white">Configuração de Impressão</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Papel, margens, calibração e cópias por folha de cada impressora. Medidas em milímetros (1 cm = 10 mm).</p></div>
      </div>

      <div className="mb-3 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
        {tipos.length > 1 && tipos.map((t) => (
          <Permissao key={t} chave="config_impressao.perfil.trocar_tipo" rotulo="Abas de tipo de impressão — Configuração de Impressão" herda="config_impressao.view">
            <button onClick={() => { setTipo(t); setEdit(perfis.find((p) => p.tipo === t && p.padrao) ?? perfis.find((p) => p.tipo === t) ?? novoPerfil(t)); }}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tipo === t ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
              {ROTULO_TIPO[t]}
            </button>
          </Permissao>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[260px_1fr_1fr]">
        {/* Perfis do tipo */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold uppercase text-slate-500">Perfis</span>
            <Permissao chave="config_impressao.perfil.novo" rotulo="Novo perfil — Configuração de Impressão" herda="config_impressao.edit">
              <button onClick={() => setEdit(novoPerfil(tipo))} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Novo</button>
            </Permissao>
          </div>
          {carregando ? <Loader2 className="mx-auto my-4 h-5 w-5 animate-spin" /> : doTipo.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">Nenhum perfil. Enquanto não houver, a impressão usa o padrão do sistema.</p>
          ) : doTipo.map((p) => (
            <button key={p.id} onClick={() => setEdit(p)} className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${edit.id === p.id ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              {p.padrao ? <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> : <span className="w-3.5" />}
              <span className="flex-1 truncate">{p.nome}</span>{!p.ativo && <span className="text-[10px] text-slate-400">inativo</span>}
            </button>
          ))}
        </div>

        {/* Formulário */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Nome do perfil</span>
            <input value={edit.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Ex.: Impressora Epson da secretaria" className={campo} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Papel</span>
              <select value={edit.papel} onChange={(e) => escolherPapel(e.target.value)} className={campo}>{PAPEIS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
            {num('papelLarguraMm', 'Largura do papel (mm)', 0.5)}
            <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Altura do papel (mm, vazio = bobina)</span>
              <input type="number" step={0.5} value={edit.papelAlturaMm ?? ''} onChange={numSet('papelAlturaMm')} className={campo} /></label>
            <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Orientação</span>
              <select value={edit.orientacao} onChange={(e) => set('orientacao', e.target.value as Config['orientacao'])} className={campo}>
                <option value="portrait">Retrato</option><option value="landscape">Paisagem</option></select></label>
            {num('fonteTamanhoPt', 'Tamanho da letra (pt)', 0.5)}
          </div>
          <div className="text-[11px] font-bold uppercase text-slate-400">Margens (mm)</div>
          <div className="grid grid-cols-4 gap-2">
            {num('margemSuperiorMm', 'Superior', 0.5)}{num('margemInferiorMm', 'Inferior', 0.5)}
            {num('margemEsquerdaMm', 'Esquerda', 0.5)}{num('margemDireitaMm', 'Direita', 0.5)}
          </div>
          <div className="text-[11px] font-bold uppercase text-slate-400">Calibração da impressora</div>
          <div className="grid grid-cols-3 gap-2">
            {num('deslocamentoXMm', 'Deslocar → X (mm)', 0.1, 'Positivo empurra para a direita; negativo, para a esquerda.')}
            {num('deslocamentoYMm', 'Deslocar ↓ Y (mm)', 0.1, 'Positivo empurra para baixo; negativo, para cima.')}
            {num('escala', 'Escala (%)', 1)}
          </div>
          {grade && (
            <>
              <div className="text-[11px] font-bold uppercase text-slate-400">{edit.tipo === 'CARTEIRINHA' ? 'Cartões por folha' : 'Etiquetas por folha'}</div>
              <div className="grid grid-cols-3 gap-2">
                {num('itemLarguraMm', 'Largura (mm)', 0.05)}{num('itemAlturaMm', 'Altura (mm)', 0.05)}
                {num('colunas', 'Colunas', 1)}{num('linhas', 'Linhas', 1)}
                {num('espacoHorizontalMm', 'Entre colunas (mm)', 0.5)}{num('espacoVerticalMm', 'Entre linhas (mm)', 0.5)}
              </div>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            {edit.tipo === 'CARTEIRINHA' && (
              <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Frente e verso</span>
                <select value={edit.frenteVerso} onChange={(e) => set('frenteVerso', e.target.value as Config['frenteVerso'])} className={campo}>
                  <option value="MESMA_FOLHA">Lado a lado na mesma folha</option>
                  <option value="FOLHAS_SEPARADAS">Folhas separadas (virar o papel)</option>
                  <option value="SO_FRENTE">Só a frente</option></select></label>
            )}
            {edit.tipo === 'RECIBO' && num('vias', 'Vias por recibo', 1)}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            {grade && <label className="flex items-center gap-2"><input type="checkbox" checked={edit.mostrarBordasCorte} onChange={(e) => set('mostrarBordasCorte', e.target.checked)} /> Marcas de corte</label>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.padrao} onChange={(e) => set('padrao', e.target.checked)} /> Padrão para {ROTULO_TIPO[edit.tipo].toLowerCase()}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.ativo} onChange={(e) => set('ativo', e.target.checked)} /> Ativo</label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Permissao chave="config_impressao.perfil.salvar" rotulo="Salvar perfil — Configuração de Impressão" herda="config_impressao.edit">
              <button onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar
              </button>
            </Permissao>
            <Permissao chave="config_impressao.perfil.pagina_teste" rotulo="Página de teste — Configuração de Impressão" herda="config_impressao.view">
              <button onClick={() => imprimirTeste(edit)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">
                <Printer className="h-4 w-4" /> Página de teste
              </button>
            </Permissao>
            {edit.id && (
              <>
                <Permissao chave="config_impressao.perfil.duplicar" rotulo="Duplicar perfil — Configuração de Impressão" herda="config_impressao.edit">
                  <button onClick={() => setEdit({ ...edit, id: undefined, nome: `${edit.nome} (cópia)`, padrao: false })} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-600"><Copy className="h-4 w-4" /> Duplicar</button>
                </Permissao>
                <Permissao chave="config_impressao.perfil.excluir" rotulo="Excluir perfil — Configuração de Impressão" herda="config_impressao.delete">
                  <button onClick={() => setExcluir(edit)} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-sm text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /> Excluir</button>
                </Permissao>
              </>
            )}
          </div>
        </div>

        {/* Prévia */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-2 text-xs font-bold uppercase text-slate-500">Prévia da folha</div>
          <PreviaFolha c={edit} />
        </div>
      </div>

      <ConfirmDialog open={Boolean(excluir)} title="Excluir perfil?" message={excluir ? `"${excluir.nome}" deixa de existir. Modelos de carteirinha ligados a ele passam a usar o perfil padrão.` : ''}
        confirmLabel="Excluir" loading={salvando} onConfirm={() => void remover()} onCancel={() => setExcluir(null)} />
    </div>
  );
}

/** Desenho em escala da folha com margens e a grade de itens. */
export function PreviaFolha({ c }: { c: Config }) {
  const { largura, altura } = dimensoesFolha(c);
  const alt = altura ?? Math.max(120, c.margemSuperiorMm + (c.itemAlturaMm ?? 80) * c.linhas + 20);
  const pos = useMemo(() => (c.itemLarguraMm && c.itemAlturaMm ? posicoesGrade(c) : []), [c]);
  return (
    <div className="flex justify-center">
      <svg viewBox={`-4 -4 ${largura + 8} ${alt + 8}`} className="max-h-[520px] w-full" style={{ aspectRatio: `${largura + 8} / ${alt + 8}` }}>
        <rect x={0} y={0} width={largura} height={alt} fill="#fff" stroke="#94a3b8" strokeWidth={0.4} strokeDasharray={altura ? undefined : '2 2'} />
        <rect x={c.margemEsquerdaMm} y={c.margemSuperiorMm} width={Math.max(0, largura - c.margemEsquerdaMm - c.margemDireitaMm)} height={Math.max(0, alt - c.margemSuperiorMm - c.margemInferiorMm)}
          fill="none" stroke="#10b981" strokeWidth={0.3} strokeDasharray="1.5 1" />
        {pos.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width={c.itemLarguraMm!} height={c.itemAlturaMm!} rx={c.tipo === 'CARTEIRINHA' ? 2 : 0.5} fill="#e0f2fe" stroke="#0284c7" strokeWidth={0.3} />
            <text x={p.x + 2} y={p.y + 5} fontSize={3.2} fill="#0369a1">{i + 1}</text>
          </g>
        ))}
        {!pos.length && <text x={largura / 2} y={alt / 2} fontSize={Math.max(4, largura / 25)} textAnchor="middle" fill="#64748b">{altura ? 'Área de impressão' : 'Bobina contínua'}</text>}
        <text x={largura / 2} y={alt + 3.5} fontSize={3} textAnchor="middle" fill="#64748b">{largura} mm{altura ? ` × ${altura} mm` : ''}</text>
      </svg>
    </div>
  );
}

/** Abre a janela de impressão com a grade e réguas em mm, para medir o erro da impressora. */
export function imprimirTeste(c: Config) {
  const { largura, altura } = dimensoesFolha(c);
  const pos = c.itemLarguraMm && c.itemAlturaMm ? posicoesGrade(c) : [{ x: c.margemEsquerdaMm + c.deslocamentoXMm, y: c.margemSuperiorMm + c.deslocamentoYMm }];
  const iw = c.itemLarguraMm ?? largura - c.margemEsquerdaMm - c.margemDireitaMm;
  const ih = c.itemAlturaMm ?? Math.min(60, (altura ?? 100) - c.margemSuperiorMm - c.margemInferiorMm);
  const reguaX = Array.from({ length: Math.floor(largura / 10) + 1 }, (_, i) => `<div style="position:absolute;left:${i * 10}mm;top:0;width:0.2mm;height:${i % 5 === 0 ? 5 : 3}mm;background:#000"></div><div style="position:absolute;left:${i * 10 + 0.6}mm;top:3mm;font-size:6pt">${i}</div>`).join('');
  const reguaY = Array.from({ length: Math.floor((altura ?? 150) / 10) + 1 }, (_, i) => `<div style="position:absolute;top:${i * 10}mm;left:0;height:0.2mm;width:${i % 5 === 0 ? 5 : 3}mm;background:#000"></div><div style="position:absolute;top:${i * 10 + 0.6}mm;left:3mm;font-size:6pt">${i}</div>`).join('');
  const caixas = pos.map((p, i) => `<div style="position:absolute;left:${p.x}mm;top:${p.y}mm;width:${iw}mm;height:${ih}mm;border:0.3mm solid #000;box-sizing:border-box;font:8pt sans-serif;padding:1.5mm">${i + 1}<br>${iw} × ${ih} mm</div>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Página de teste — ${c.nome || 'perfil'}</title><style>${cssPagina(c)}
    .folha{position:relative;width:${largura}mm;height:${altura ? `${altura}mm` : `${(pos[pos.length - 1]?.y ?? 0) + ih + 15}mm`};overflow:hidden;font-family:sans-serif}</style></head>
    <body><div class="folha">${reguaX}${reguaY}${caixas}
    <div style="position:absolute;left:12mm;bottom:4mm;font-size:7pt">Régua em cm. Meça a distância da borda do papel até a caixa 1: deveria ser ${c.margemEsquerdaMm} mm (esquerda) e ${c.margemSuperiorMm} mm (topo). A diferença vai no deslocamento X/Y.</div>
    </div><script>window.onafterprint=()=>window.close();window.onload=()=>{window.print();}</script></body></html>`;
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { toast.error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}
