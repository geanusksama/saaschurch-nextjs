"use client";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { useSearchParams } from "react-router";
import { ChevronDown, Download, FilterX, Loader2, Lock, Printer, Search, SlidersHorizontal, X } from "lucide-react";
import { PrintModal } from "../../components/app-ui/shared/PrintModal";
import { AvisoFiltrosColuna, CabecalhoFiltro, EngrenagemColunas, OpcoesMarcaveis, useTabelaColunas, type ColunaTabela } from "../../components/app-ui/shared/FiltroColunas";
import { MultiSelectDropdown } from "../../components/app-ui/shared/MultiSelectDropdown";
import * as XLSX from "xlsx";
import { apiBase } from "../../lib/apiBase";
import { authFetch } from "../../lib/secretariaHooks";
import { Permissao, usePode } from "../../lib/permissoes/Permissao";
import { GRUPOS, permissaoGrupo } from "../../lib/relatoriosIgreja/catalogo";
import { formatar, imprimirRelatorio, totaisDe } from "../../lib/relatoriosIgreja/impressao";
import type { ColunaDef, FiltroDef, GrupoDef, Linha, Modulo, Opcao, RelatorioDef, Resultado } from "../../lib/relatoriosIgreja/tipos";

/**
 * Relatórios de Secretaria / Tesouraria: Grupo → Relatório → Filtros, como na
 * origem. Grupo, relatório e filtros ficam na URL e o último resultado fica na
 * sessão: voltar para a tela (de uma ficha, por exemplo) não perde a lista.
 */

type Listas = Record<string, Opcao[]>;
const campo = "h-[44px] w-full rounded-xl border-[1.5px] border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const rotulo = "flex flex-col gap-1.5 text-xs font-bold tracking-[.04em] text-slate-500 dark:text-slate-400";
const btn = "flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200";

const RESERVADOS = ["grupo", "rel"];
/** O cache é por usuário e campo ativo: trocar de campo nunca mostra resultado do outro. */
function chaveCache(modulo: Modulo, qs: string) {
  let dono = "";
  try { const u = JSON.parse(localStorage.getItem("mrm_user") || "{}") as { id?: string; campoId?: string }; dono = `${u.id ?? ""}:${u.campoId ?? ""}`; } catch { /* sem usuário salvo */ }
  return `relatoriosIgreja:${dono}:${modulo}:${qs}`;
}

/** Primeiro e último dia do mês atual (data local), para Data Inicial / Data Final já virem preenchidas. */
function mesAtual(): [string, string] {
  const h = new Date();
  const d = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return [d(new Date(h.getFullYear(), h.getMonth(), 1)), d(new Date(h.getFullYear(), h.getMonth() + 1, 0))];
}

/**
 * Datas que descrevem a pessoa (aniversário, cadastro, início/fim da função) e a data da
 * solicitação nas pendências (pendência antiga tem que aparecer) não vêm preenchidas:
 * com o mês atual, Familiares saía vazio e Pessoas mostrava 398 de 7.193 em Campinas (medido em 03/12/2026).
 */
const FILTRO_DA_PESSOA = /^(aniv|cadastro|inicio|fim|solicitado)/;

function padroes(grupo: GrupoDef): Record<string, string> {
  const v: Record<string, string> = {};
  const [ini, fim] = mesAtual();
  let prefixo: string | null = null;
  let parUsado = false;
  for (const f of grupo.filtros) {
    if (f.padrao != null) v[f.id] = f.padrao;
    // O período do relatório (o primeiro par de datas do grupo) já vem com o primeiro e o
    // último dia do mês. Os pares seguintes (ex.: "Fim da Função") ficam livres: preenchidos
    // juntos, só sobraria o que começou E terminou no mês.
    else if (f.tipo === "data" && /(Inicial|De)$/.test(f.id) && !parUsado && !FILTRO_DA_PESSOA.test(f.id)) { v[f.id] = ini; prefixo = f.id.replace(/(Inicial|De)$/, ""); }
    else if (f.tipo === "data" && /(Final|Ate)$/.test(f.id) && !parUsado && prefixo != null && f.id.replace(/(Final|Ate)$/, "") === prefixo) { v[f.id] = fim; parUsado = true; }
    if (f.tipo === "texto_modo") v[`${f.id}_modo`] = f.opcoes?.[0]?.valor ?? "comeca";
  }
  return v;
}

/** Tipos de filtro que são listas do cadastro: seleção múltipla. */
const NENHUMA = "__nenhuma__";
// Igual a SEP_LISTA do servidor (src/lib/relatoriosIgreja/base.ts): valores de texto livre podem ter vírgula.
const SEP = "\u001f";
const MULTIPLA = new Set(["igreja", "regional", "zona", "sede", "titulo", "funcao", "servico", "plano_conta", "departamento", "banco", "forma_pagamento"]);

function CampoFiltro({ f, valor, setValor, listas }: { f: FiltroDef; valor: Record<string, string>; setValor: (k: string, v: string) => void; listas: Listas }) {
  const v = valor[f.id] ?? "";
  const span = f.largura === 3 ? "md:col-span-3" : f.largura === 2 ? "md:col-span-2" : "";
  if (f.tipo === "marcar") {
    return (
      <label className={`flex items-center gap-2.5 self-end pb-3 text-sm font-semibold ${span}`}>
        <input type="checkbox" checked={v === "1"} onChange={(e) => setValor(f.id, e.target.checked ? "1" : "")} className="h-4 w-4 rounded border-slate-300 accent-slate-900" />{f.rotulo}
      </label>
    );
  }
  let controle;
  if (f.tipo === "texto" || f.tipo === "numero") controle = <input type={f.tipo === "numero" ? "number" : "text"} value={v} onChange={(e) => setValor(f.id, e.target.value)} className={campo} />;
  else if (f.tipo === "texto_modo") controle = (
    <div className="flex gap-2">
      <input type="text" value={v} onChange={(e) => setValor(f.id, e.target.value)} className={campo} />
      <select value={valor[`${f.id}_modo`] ?? "comeca"} onChange={(e) => setValor(`${f.id}_modo`, e.target.value)} className={`${campo} max-w-[170px]`}>{f.opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select>
    </div>
  );
  else if (f.tipo === "data") controle = <input type="date" value={v} onChange={(e) => setValor(f.id, e.target.value)} className={campo} />;
  else if (f.tipo === "ano") controle = <input type="number" min={1900} max={2100} value={v} onChange={(e) => setValor(f.id, e.target.value)} className={campo} />;
  else if (MULTIPLA.has(f.tipo)) {
    // Listas (igreja, regional, título...) aceitam várias escolhas, como na Consulta de Membros.
    // Valor na URL: "a,b,c"; vazio = todas.
    const opcoes = listas[f.tipo] ?? [];
    // "" = Todas; NENHUMA = desmarcou "Todas" e ainda não escolheu (não vira filtro ao gerar).
    const sel = v === NENHUMA ? [] : v ? v.split(SEP).filter(Boolean) : null;
    const mudar = (prox: string[] | null) => setValor(f.id, prox === null ? "" : prox.length ? prox.join(SEP) : NENHUMA);
    controle = opcoes.length > 8
      ? <MultiSelectDropdown searchable options={opcoes.map((o) => ({ value: o.valor, label: o.rotulo }))} value={sel} onChange={mudar} allLabel="Todas" />
      : <OpcoesMarcaveis opcoes={opcoes} selecionados={sel} onChange={mudar} rotuloTodos="Todas" />;
  }
  else {
    const opcoes = f.opcoes ?? listas[f.tipo] ?? [];
    controle = (
      <select value={v} onChange={(e) => setValor(f.id, e.target.value)} className={campo}>
        {(f.tipo !== "opcao" || !f.padrao) && <option value="">Todas</option>}
        {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    );
  }
  return <label className={`${rotulo} ${span}`}>{f.rotulo.toUpperCase()}{controle}</label>;
}

/** Nome do agrupamento do relatório (a coluna, ou um nome legível do campo). */
const NOMES_GRUPO: Record<string, string> = { igreja: "Igreja", pessoa: "Pessoa", regional: "Regional", cargo: "Título", funcao: "Função", ocorrencia: "Ocorrência", ocorrenciaIgreja: "Ocorrência e Igreja", conta: "Conta", atendente: "Atendente" };
function rotuloGrupo(rel: RelatorioDef) {
  const id = rel.agruparPor ?? "";
  return rel.colunas.find((c) => c.id === id)?.rotulo ?? NOMES_GRUPO[id] ?? id;
}

/** O que a tabela está mostrando (filtros de coluna, ordem e colunas visíveis): Imprimir e Excel saem igual. */
type Saida = { linhas: Linha[]; colunas: ColunaDef[] };
const TAMANHOS = [25, 50, 100, 200];
const ehNumero = (tipo?: string) => tipo === "numero" || tipo === "moeda" || tipo === "percentual";

/** Tabela no padrão do sistema (igual Consulta de Membros): ordena e filtra pela coluna, escolhe colunas e pagina. */
function Tabela({ chave, rel, linhas, agrupar, saidaRef }: { chave: string; rel: RelatorioDef; linhas: Linha[]; agrupar: boolean; saidaRef: MutableRefObject<Saida | null> }) {
  const colunasTabela = useMemo<ColunaTabela<Linha>[]>(() => rel.colunas.map((c, i) => ({
    id: c.id, rotulo: c.rotulo, fixa: i === 0,
    campos: [{
      id: c.id, rotulo: c.rotulo,
      tipo: ehNumero(c.tipo) ? "numero" : c.tipo === "data" ? "data" : "texto",
      valor: (l: Linha) => { const v = l[c.id]; if (v == null || v === "") return null; return ehNumero(c.tipo) ? Number(v) : v; },
      formatar: (v) => formatar(c, v == null ? null : (v as string | number)),
    }],
  })), [rel]);
  const tabela = useTabelaColunas({ chave: `relatorios-igreja:${chave}`, colunas: colunasTabela, linhas });
  const visiveis = rel.colunas.filter((c) => tabela.visivel(c.id) || c === rel.colunas[0]);
  const filtradas = tabela.linhas;
  useEffect(() => { saidaRef.current = { linhas: filtradas, colunas: visiveis }; });

  const [tamanho, setTamanho] = useState(25);
  const [pagina, setPagina] = useState(1);
  const paginas = Math.max(1, Math.ceil(filtradas.length / tamanho));
  const atual = Math.min(pagina, paginas);
  const daPagina = filtradas.slice((atual - 1) * tamanho, atual * tamanho);

  const grade = { gridTemplateColumns: [...visiveis.map((c) => c.larg ?? "minmax(120px,1fr)"), "36px"].join(" ") };
  const dir = (tipo?: string) => (ehNumero(tipo) ? "justify-end text-right" : "");
  const linha = (l: Linha, i: number) => (
    <div key={i} style={grade} className="grid items-start gap-3 border-t border-[#f1f5f9] px-4 py-2.5 text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
      {visiveis.map((c) => <span key={c.id} className={`flex min-w-0 break-words ${dir(c.tipo)}`}>{formatar(c, l[c.id]) || <span className="text-slate-300">—</span>}</span>)}
      <span />
    </div>
  );
  const rodape = (ls: Linha[], geral = false) => {
    const t = totaisDe(rel, ls);
    return t.length ? (
      <div className={`flex flex-wrap justify-end gap-x-6 gap-y-1 px-4 py-2 text-[13px] ${geral ? "border-t-2 border-slate-300 bg-slate-50 font-bold dark:bg-slate-900/40" : "text-slate-600 dark:text-slate-300"}`}>
        {t.map(([r, v]) => <span key={r}>{geral ? r.replace(/^Quantidade de/, "Total de") : r}: <b>{v}</b></span>)}
      </div>
    ) : null;
  };
  let corpo;
  if (agrupar && rel.agruparPor) {
    const blocos = new Map<string, Linha[]>();
    for (const l of daPagina) { const k = String(l[rel.agruparPor] ?? "—"); blocos.set(k, [...(blocos.get(k) ?? []), l]); }
    corpo = [...blocos.entries()].map(([k, ls]) => (
      <div key={k}>
        <div className="border-t border-slate-200 bg-slate-100/70 px-4 py-2 text-[13px] font-extrabold dark:border-slate-700 dark:bg-slate-900/50">{k}</div>
        {ls.map(linha)}
        {rodape(filtradas.filter((x) => String(x[rel.agruparPor as string] ?? "—") === k))}
      </div>
    ));
  } else corpo = daPagina.map(linha);
  const botaoPag = "h-[34px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-900 disabled:pointer-events-none disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200";
  const navegacao = (
    <div className="flex items-center gap-2">
      <button type="button" data-sem-permissao="paginação da tabela" onClick={() => setPagina(Math.max(1, atual - 1))} disabled={atual === 1} className={botaoPag}>Anterior</button>
      <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-[10px] bg-slate-900 px-2.5 text-[13px] font-bold text-white dark:bg-white dark:text-slate-900">{atual}</span>
      <span className="text-[13px]">de {paginas}</span>
      <button type="button" data-sem-permissao="paginação da tabela" onClick={() => setPagina(Math.min(paginas, atual + 1))} disabled={atual === paginas} className={botaoPag}>Próxima</button>
    </div>
  );
  return (
    <>
      {paginas > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] text-slate-500 dark:text-slate-400">
          <span>Página {atual} de {paginas} · {filtradas.length} registros</span>
          {navegacao}
        </div>
      )}
      <AvisoFiltrosColuna tabela={tabela} total={linhas.length} filtradas={filtradas.length} nota="Imprimir e Excel saem com o mesmo resultado" />
      <section className="overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
        <div className="overflow-x-auto"><div className="min-w-fit">
          <div style={grade} className="grid items-center gap-3 border-b border-[#eef2f6] bg-slate-50 px-4 py-3 text-xs font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            {visiveis.map((c) => <span key={c.id} className="min-w-0"><CabecalhoFiltro tabela={tabela} colunaId={c.id} className="uppercase tracking-[.04em]" alinhar={ehNumero(c.tipo) ? "direita" : "esquerda"} aviso={`Filtra as ${linhas.length} linhas do relatório. Imprimir e Excel saem com o mesmo resultado.`} /></span>)}
            <span className="flex justify-end"><EngrenagemColunas tabela={tabela} /></span>
          </div>
          {filtradas.length === 0
            ? <div className="px-6 py-14 text-center text-sm text-slate-500">Não existem dados a serem exibidos.</div>
            : corpo}
          {rodape(filtradas, true)}
        </div></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2f6] px-5 py-3.5 text-[13px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <span>
            Exibindo {daPagina.length ? (atual - 1) * tamanho + 1 : 0} a {(atual - 1) * tamanho + daPagina.length} de {filtradas.length} registros
            {filtradas.length !== linhas.length ? ` (filtrados de ${linhas.length})` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="hidden sm:inline">Linhas por página</span>
              <span className="relative">
                <select value={tamanho} onChange={(e) => { setTamanho(Number(e.target.value)); setPagina(1); }} className="h-[34px] appearance-none rounded-[10px] border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-semibold text-slate-700 outline-none focus:border-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                  {TAMANHOS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </span>
            </label>
            {navegacao}
          </div>
        </div>
      </section>
    </>
  );
}

/** `manter`: chaves da URL que são da tela em volta (ex.: a aba) e não podem se perder. */
export default function RelatoriosIgreja({ modulo, manter = [] }: { modulo: Modulo; manter?: string[] }) {
  const grupos = GRUPOS[modulo];
  const [params, setParams] = useSearchParams();
  const pode = usePode();
  const grupoId = params.get("grupo") ?? "";
  const grupo = grupos.find((g) => g.id === grupoId);
  const relId = params.get("rel") ?? grupo?.relatorios[0]?.id ?? "";
  const rel = grupo?.relatorios.find((r) => r.id === relId);
  const bloqueado = (g: GrupoDef) => { const k = permissaoGrupo(modulo, g.id); return !k || !pode(k); };

  const chaveManter = manter.join(",");
  const preservados = useMemo(() => {
    const v: Record<string, string> = {};
    for (const k of chaveManter.split(",").filter(Boolean)) { const x = params.get(k); if (x != null) v[k] = x; }
    return v;
  }, [params, chaveManter]);
  const doUrl = useMemo(() => { const v: Record<string, string> = {}; params.forEach((x, k) => { if (!RESERVADOS.includes(k) && !(k in preservados)) v[k] = x; }); return v; }, [params, preservados]);
  const [valores, setValores] = useState<Record<string, string>>(() => (grupo ? { ...padroes(grupo), ...doUrl } : doUrl));
  // Voltar/avançar do navegador trocando de grupo: os filtros passam a ser os do grupo da URL.
  const [grupoDosValores, setGrupoDosValores] = useState(grupoId);
  if (grupoDosValores !== grupoId) {
    setGrupoDosValores(grupoId);
    setValores(grupo ? { ...padroes(grupo), ...doUrl } : doUrl);
  }
  const [listas, setListas] = useState<Listas>({});
  const [fresco, setFresco] = useState<{ qs: string; r: Resultado } | null>(null);
  // Filtros ficam numa gaveta lateral (igual Consulta de Membros); a tabela fica sempre embaixo.
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState("");
  const pedido = useRef(0);
  const saida = useRef<Saida | null>(null);
  // Colunas visíveis na tela no momento do clique em Imprimir (null = modal fechado).
  const [impressaoAberta, setImpressaoAberta] = useState<string[] | null>(null);

  useEffect(() => { authFetch<Listas>(`${apiBase}/relatorios-igreja?modulo=${modulo}&lista=opcoes`).then(setListas).catch(() => undefined); }, [modulo]);

  // Volta para a tela com a mesma URL: reabre o último resultado sem consultar de novo.
  const qsAtual = params.toString();
  const temRelatorio = Boolean(grupo && rel);
  const resultado = useMemo<Resultado | null>(() => {
    if (!temRelatorio) return null;
    if (fresco?.qs === qsAtual) return fresco.r;
    if (typeof window === "undefined") return null;
    try { const salvo = sessionStorage.getItem(chaveCache(modulo, qsAtual)); return salvo ? (JSON.parse(salvo) as Resultado) : null; } catch { return null; }
  }, [temRelatorio, fresco, qsAtual, modulo]);

  const trocarGrupo = (id: string) => {
    const g = grupos.find((x) => x.id === id);
    setValores(g ? padroes(g) : {});
    setErro(""); setFiltrosAbertos(Boolean(id));
    setParams(id ? { ...preservados, grupo: id, rel: g?.relatorios[0]?.id ?? "" } : preservados);
  };
  const trocarRel = (id: string) => { setParams({ ...Object.fromEntries(params), rel: id }); };
  const setValor = (k: string, v: string) => setValores((p) => ({ ...p, [k]: v }));
  const filtrosVisiveis = grupo?.filtros.filter((f) => !f.so || f.so.includes(relId)) ?? [];
  const filtrosMudados = grupo ? (() => { const pad = padroes(grupo); return filtrosVisiveis.filter((f) => (valores[f.id] ?? "") !== (pad[f.id] ?? "")).length; })() : 0;
  const agrupar = Boolean(rel?.agruparPor) && (grupo?.filtros.some((f) => f.id === "agrupar") ? valores.agrupar === "1" : true);

  const buscar = async () => {
    if (!grupo || !rel) return;
    const n = ++pedido.current;
    const q = new URLSearchParams({ ...preservados, grupo: grupo.id, rel: rel.id });
    for (const [k, v] of Object.entries(valores)) if (v !== "" && v != null && v !== NENHUMA) q.set(k, v);
    setParams(q, { replace: true });
    setBuscando(true); setErro("");
    try {
      const api = new URLSearchParams(q); api.set("modulo", modulo);
      for (const k of Object.keys(preservados)) api.delete(k);
      const r = await authFetch<Resultado>(`${apiBase}/relatorios-igreja?${api}`);
      if (n !== pedido.current) return;
      setFresco({ qs: q.toString(), r });
      setFiltrosAbertos(false);
      try { sessionStorage.setItem(chaveCache(modulo, q.toString()), JSON.stringify(r)); } catch { /* sessão cheia: segue sem cache */ }
    } catch (e) {
      if (n === pedido.current) setErro(e instanceof Error ? e.message : "Não foi possível gerar o relatório.");
    } finally {
      if (n === pedido.current) setBuscando(false);
    }
  };

  const textoFiltros = () => filtrosVisiveis.filter((f) => valores[f.id] && valores[f.id] !== NENHUMA && f.tipo !== "marcar" && f.id !== "ordem").map((f) => {
    const v = valores[f.id];
    const ops = f.opcoes ?? listas[f.tipo] ?? [];
    const nomes = (MULTIPLA.has(f.tipo) ? v.split(SEP) : [v]).map((x) => ops.find((o) => o.valor === x)?.rotulo ?? x);
    return `${f.rotulo}: ${nomes.join(", ")}`;
  }).join(" · ");

  // Com igreja filtrada, o cabeçalho mostra essa igreja (e não a sede do campo).
  // Sem igreja filtrada o relatório é do campo inteiro: o nome da sede ali dava a entender que era só ela.
  const idsIgreja = (params.get("igreja") ?? "").split(SEP).filter(Boolean);
  const nomesIgreja = idsIgreja.map((id) => (listas.igreja ?? []).find((o) => o.valor === id)?.rotulo).filter(Boolean) as string[];
  const organizacao = nomesIgreja.length === 1 ? nomesIgreja[0]
    : nomesIgreja.length > 1 ? `${nomesIgreja.length} igrejas selecionadas — ${resultado?.organizacao ?? ""}`
    : `Todas as igrejas — ${resultado?.organizacao ?? ""}`;
  // Imprimir abre a personalização padrão do sistema (orientação, ordem, colunas, agrupamento).
  const imprimir = () => { if (resultado && rel) setImpressaoAberta((saida.current?.colunas ?? rel.colunas).map((c) => c.id)); };
  const imprimirComOpcoes = (orientacao: "portrait" | "landscape", ordem: string, colunas: string[], grupo?: boolean | string) => {
    if (!resultado || !rel) return;
    const t = saida.current ?? { linhas: resultado.linhas, colunas: rel.colunas };
    let linhas = t.linhas;
    const col = rel.colunas.find((c) => c.id === ordem);
    if (col) {
      const num = col.tipo === "numero" || col.tipo === "moeda" || col.tipo === "percentual";
      linhas = [...linhas].sort((a, b) => {
        const va = a[col.id], vb = b[col.id];
        if (va == null || va === "") return vb == null || vb === "" ? 0 : 1;
        if (vb == null || vb === "") return -1;
        return num ? Number(va) - Number(vb) : String(va).localeCompare(String(vb), "pt-BR", { numeric: true, sensitivity: "base" });
      });
    }
    setImpressaoAberta(null);
    imprimirRelatorio({ organizacao, rel, colunas: rel.colunas.filter((c) => colunas.includes(c.id)), linhas, agrupar: Boolean(rel.agruparPor) && grupo === rel.agruparPor, filtrosTexto: textoFiltros(), orientacao });
  };
  const excel = () => {
    if (!resultado || !rel) return;
    const t = saida.current ?? { linhas: resultado.linhas, colunas: rel.colunas };
    const cols = rel.agruparPor && agrupar && !t.colunas.some((c) => c.id === rel.agruparPor) ? [{ id: rel.agruparPor, rotulo: "Grupo" }, ...t.colunas] : t.colunas;
    const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.rotulo), ...t.linhas.map((l) => cols.map((c) => {
      const v = l[c.id]; const t = "tipo" in c ? c.tipo : undefined;
      if (v == null || v === "") return "";
      return t === "numero" || t === "moeda" || t === "percentual" ? Number(v) : formatar(c, v);
    }))]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Relatório");
    XLSX.writeFile(wb, `${grupo?.nome.replace(/[^\p{L}\p{N}]+/gu, "_")}_${rel.nome.replace(/[^\p{L}\p{N}]+/gu, "_")}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const sel = "h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white px-3.5 text-[15px] text-slate-900 outline-none focus:border-slate-900 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-white";
  const btnLinha = "flex min-h-[52px] flex-none items-center gap-2 rounded-2xl border-[1.5px] border-slate-200 bg-white px-[15px] text-sm font-semibold text-slate-900 hover:border-slate-900 disabled:cursor-not-allowed disabled:opacity-50 md:px-[18px] dark:border-slate-600 dark:bg-slate-800 dark:text-white";
  const liberado = Boolean(grupo) && !bloqueado(grupo as GrupoDef);

  return (
    <div className="space-y-3">
      {/* Uma linha só: grupo, relatório, filtros e ações — a tabela vem embaixo. */}
      <div className="flex flex-wrap items-stretch gap-2">
        <select aria-label="Grupo" title="Grupo" className={`${sel} min-w-0 flex-[1_1_220px] md:max-w-[300px]`} value={grupo?.id ?? ""} onChange={(e) => trocarGrupo(e.target.value)}>
          <option value="">Grupo de relatórios...</option>
          {grupos.map((g) => <option key={g.id} value={g.id}>{bloqueado(g) ? `🔒 ${g.nome}` : g.nome}</option>)}
        </select>
        <select aria-label="Relatório" title="Relatório" className={`${sel} min-w-0 flex-[2_1_260px]`} value={rel?.id ?? ""} onChange={(e) => trocarRel(e.target.value)} disabled={!grupo}>
          {!grupo && <option value="">Relatório...</option>}
          {grupo?.relatorios.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
        </select>
        {liberado && grupo && (
          <div className="flex flex-none flex-wrap gap-2">
            <button type="button" data-sem-permissao="abre a gaveta de filtros da tela" onClick={() => setFiltrosAbertos(true)} title="Filtros" className={`${btnLinha} ${filtrosMudados ? "!border-slate-900 dark:!border-slate-300" : ""}`}>
              <SlidersHorizontal className="h-[19px] w-[19px]" strokeWidth={2} />
              <span className="hidden md:inline">Filtros</span>
              {filtrosMudados > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1.5 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">{filtrosMudados}</span>}
            </button>
            {filtrosMudados > 0 && (
              <button type="button" data-sem-permissao="só limpa os filtros da tela" onClick={() => setValores(padroes(grupo))} title="Limpar filtros (aplica no Gerar)" aria-label="Limpar filtros" className="grid min-h-[52px] w-[52px] flex-none place-items-center rounded-2xl border-[1.5px] border-slate-200 bg-white text-slate-600 hover:border-slate-900 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FilterX className="h-[19px] w-[19px]" strokeWidth={2} />
              </button>
            )}
            <button type="button" data-sem-permissao="só consulta; a permissão é a do grupo escolhido, conferida na tela e na rota" onClick={() => void buscar()} disabled={buscando} title="Gerar relatório" className="flex min-h-[52px] flex-none items-center gap-2 rounded-2xl bg-slate-900 px-[15px] text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 md:px-[18px] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
              {buscando ? <Loader2 className="h-[19px] w-[19px] animate-spin" /> : <Search className="h-[19px] w-[19px]" strokeWidth={2.2} />}
              <span className="hidden md:inline">{buscando ? "Gerando..." : "Gerar relatório"}</span>
            </button>
            {modulo === "secretaria" ? (
              <>
                <Permissao chave="reports.relatorios_secretaria.imprimir" rotulo="Imprimir — Relatórios de Secretaria" herda="reports.relatorios_secretaria.aba"><button type="button" className={btnLinha} disabled={!resultado?.linhas.length} onClick={imprimir} title="Imprimir"><Printer className="h-[19px] w-[19px]" /><span className="hidden lg:inline">Imprimir</span></button></Permissao>
                <Permissao chave="reports.relatorios_secretaria.exportar" rotulo="Exportar Excel — Relatórios de Secretaria" herda="reports.relatorios_secretaria.aba"><button type="button" className={btnLinha} disabled={!resultado?.linhas.length} onClick={excel} title="Exportar Excel"><Download className="h-[19px] w-[19px]" /><span className="hidden lg:inline">Excel</span></button></Permissao>
              </>
            ) : (
              <>
                <Permissao chave="finance_reports.relatorios_tesouraria.imprimir" rotulo="Imprimir — Relatórios de Tesouraria" herda="finance_reports.relatorios_tesouraria.aba"><button type="button" className={btnLinha} disabled={!resultado?.linhas.length} onClick={imprimir} title="Imprimir"><Printer className="h-[19px] w-[19px]" /><span className="hidden lg:inline">Imprimir</span></button></Permissao>
                <Permissao chave="finance_reports.relatorios_tesouraria.exportar" rotulo="Exportar Excel — Relatórios de Tesouraria" herda="finance_reports.relatorios_tesouraria.aba"><button type="button" className={btnLinha} disabled={!resultado?.linhas.length} onClick={excel} title="Exportar Excel"><Download className="h-[19px] w-[19px]" /><span className="hidden lg:inline">Excel</span></button></Permissao>
              </>
            )}
          </div>
        )}
      </div>

      {erro && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</div>}

      {!grupo ? (
        <div className="rounded-[18px] border border-[#e8ecf1] bg-white px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
          {grupos.length ? "Selecione um grupo de relatórios." : "Nenhum relatório disponível ainda."}
        </div>
      ) : bloqueado(grupo) ? (
        <div className="flex items-center justify-center gap-2 rounded-[18px] border border-amber-200 bg-amber-50 px-6 py-10 text-center text-sm font-semibold text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          <Lock className="h-4 w-4" /> Você não tem permissão para este grupo de relatórios. Peça a liberação ao administrador.
        </div>
      ) : resultado && rel ? (
        <>
          {resultado.aviso && <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700">{resultado.aviso}</div>}
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div>
              <div className="text-[15px] font-extrabold">{organizacao}</div>
              <div className="text-sm text-slate-600 dark:text-slate-300">{rel.titulo ?? rel.nome}</div>
            </div>
          </div>
          <Tabela key={qsAtual} chave={`${modulo}.${grupo.id}.${rel.id}`} rel={rel} linhas={resultado.linhas} agrupar={agrupar} saidaRef={saida} />
        </>
      ) : (
        <div className="rounded-[18px] border border-[#e8ecf1] bg-white px-6 py-14 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
          Ajuste os filtros e clique em <b>Gerar relatório</b>.
          {rel?.nota && <p className="mt-2 text-xs">{rel.nota}</p>}
        </div>
      )}

      {impressaoAberta && rel && (
        <PrintModal
          open
          onClose={() => setImpressaoAberta(null)}
          onPrint={imprimirComOpcoes}
          sortOptions={[{ value: "", label: "Como está na tela" }, ...rel.colunas.map((c) => ({ value: c.id, label: c.rotulo }))]}
          columnOptions={rel.colunas.map((c) => ({ value: c.id, label: c.rotulo, defaultChecked: impressaoAberta.includes(c.id) }))}
          groupOptions={rel.agruparPor ? [{ value: rel.agruparPor, label: rotuloGrupo(rel) }] : undefined}
          defaultGroupBy={rel.agruparPor && agrupar ? rel.agruparPor : ""}
          defaultOrientation={rel.orientacao ?? (rel.colunas.length > 6 ? "landscape" : "portrait")}
        />
      )}

      {filtrosAbertos && grupo && liberado && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <style>{'@keyframes nmDrawerIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}'}</style>
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setFiltrosAbertos(false)} />
          <aside className="relative flex h-full w-[min(440px,100%)] animate-[nmDrawerIn_.25s_ease] flex-col bg-white shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] dark:bg-slate-800">
            <div className="flex items-center gap-3.5 border-b border-[#eef2f6] px-[22px] py-5 dark:border-slate-700">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                <SlidersHorizontal className="h-[22px] w-[22px]" strokeWidth={2} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-lg font-extrabold">Filtros</span>
                <span className="truncate text-[13px] text-slate-500 dark:text-slate-400">{rel?.nome ?? grupo.nome}</span>
              </div>
              <button type="button" data-sem-permissao="fecha a gaveta de filtros" onClick={() => setFiltrosAbertos(false)} aria-label="Fechar" className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden p-[22px] [&>label]:self-auto">
              {filtrosVisiveis.length === 0 && <p className="text-sm text-slate-500">Este relatório não tem filtros.</p>}
              {filtrosVisiveis.map((f) => <CampoFiltro key={f.id} f={f} valor={valores} setValor={setValor} listas={listas} />)}
              {rel?.nota && <p className="text-xs text-slate-500 dark:text-slate-400">{rel.nota}</p>}
            </div>
            <div className="flex gap-2 border-t border-[#eef2f6] px-[22px] py-4 dark:border-slate-700">
              <button type="button" data-sem-permissao="só limpa os filtros da tela" className={`${btn} h-11 flex-1 justify-center`} onClick={() => setValores(padroes(grupo))}><FilterX className="h-4 w-4" />Limpar</button>
              <button type="button" data-sem-permissao="só consulta; a permissão é a do grupo escolhido, conferida na tela e na rota" onClick={() => void buscar()} disabled={buscando} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-[10px] bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900">
                {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{buscando ? "Gerando..." : "Gerar relatório"}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
