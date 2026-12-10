/**
 * Painel Mobile › Eventos — planilha do ano: baixar o modelo, preencher e
 * importar. Mostra a prévia em tabela (linha por linha, com o erro de cada
 * uma) antes de gravar; grava só as linhas válidas e marcadas, pelo cadastro
 * normal de eventos (POST /api/mobile/eventos), que valida tudo de novo.
 *
 * Departamento e categoria vão pelo NOME (a planilha traz as listas válidas
 * nas abas "Departamentos" e "Categorias"). Evento que já existe (mesmo título
 * no mesmo dia) aparece como repetido e não é marcado.
 */
import { useState } from 'react';
import * as XLSX from 'xlsx';
import { CalendarPlus, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Permissao } from '../../lib/permissoes/Permissao';
import { api, type Pagina } from './api';

const COLUNAS = ['Título', 'Data início', 'Hora início', 'Data fim', 'Hora fim', 'Departamento', 'Categoria', 'Local', 'Endereço', 'Descrição', 'Destaque', 'Publicar no app'] as const;
// Célula como veio do Excel: texto, ou número (data/hora gravada como data do Excel).
type Linha = Record<(typeof COLUNAS)[number], string | number>;

interface Previa {
  n: number;
  titulo: string;
  inicio: Date | null;
  fim: Date | null;
  departamento: string;
  ministerioId: string | null;
  categoria: string | null;
  local: string;
  endereco: string;
  descricao: string;
  destaque: boolean;
  publicado: boolean;
  erros: string[];
  repetido: boolean;
}

const caixa = 'mb-4 rounded-2xl border border-[#e8ecf1] bg-white p-4 dark:border-slate-700 dark:bg-slate-800';
const botao = 'inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900';
const botaoClaro = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold hover:border-slate-900 disabled:opacity-50 dark:border-slate-600';

const chave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sim = (s: unknown) => /^(s|sim|x|1|true)$/i.test(String(s ?? '').trim());

/** "15/03/2027", "2027-03-15" ou número de série do Excel → data (sem hora). */
function lerData(v: unknown): Date | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s);
  if (m) {
    const ano = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(ano, Number(m[2]) - 1, Number(m[1]));
    return d.getMonth() === Number(m[2]) - 1 ? d : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (/^\d{5}(\.\d+)?$/.test(s)) { // série do Excel (dias desde 1899-12-30)
    const base = new Date(1899, 11, 30);
    base.setDate(base.getDate() + Math.floor(Number(s)));
    return base;
  }
  return null;
}

/** "19:30", "19h30", "19h" ou hora do Excel (fração do dia) → [19, 30]. */
function lerHora(v: unknown): [number, number] | null {
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return v >= 0 && v < 24 ? [v, 0] : null; // "19" digitado como número
    const min = Math.round((v - Math.floor(v)) * 1440);
    return min < 1440 ? [Math.floor(min / 60), min % 60] : null;
  }
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  const m = /^(\d{1,2})(?:[:h](\d{2})?)?$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2] ?? 0);
  return h < 24 && mi < 60 ? [h, mi] : null;
}

function comHora(d: Date | null, h: [number, number] | null): Date | null {
  if (!d) return null;
  const x = new Date(d);
  x.setHours(h?.[0] ?? 0, h?.[1] ?? 0, 0, 0);
  return x;
}

const dataBr = (d: Date | null) => (d ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export function ImportarEventos({ onImportou }: { onImportou: () => void }) {
  const [linhas, setLinhas] = useState<Previa[] | null>(null);
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [ocupado, setOcupado] = useState(false);

  async function listas() {
    const [mins, cats] = await Promise.all([
      api<{ id: string; nome: string }[]>('ministerios'),
      api<Pagina<{ nome: string }>>('categorias-evento?tudo=1&f_ativo=true'),
    ]);
    return { mins, cats: cats.linhas.map((c) => c.nome) };
  }

  async function baixarModelo() {
    setOcupado(true);
    try {
      const { mins, cats } = await listas();
      const wb = XLSX.utils.book_new();
      const dados = XLSX.utils.aoa_to_sheet([[...COLUNAS]]);
      dados['!cols'] = COLUNAS.map((c) => ({ wch: c === 'Descrição' ? 40 : c === 'Título' ? 34 : 16 }));
      XLSX.utils.book_append_sheet(wb, dados, 'Eventos');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Como preencher (uma linha por evento)'],
        ['Título', 'Obrigatório. Ex.: Congresso de Jovens 2027'],
        ['Data início', 'Obrigatória. dd/mm/aaaa'],
        ['Hora início', 'Obrigatória. HH:MM (ex.: 19:30)'],
        ['Data fim / Hora fim', 'Opcionais (eventos de mais de um dia)'],
        ['Departamento', 'Obrigatório. Copie o nome exato da aba "Departamentos"'],
        ['Categoria', 'Opcional. Copie da aba "Categorias" (filtro do app)'],
        ['Local / Endereço / Descrição', 'Opcionais'],
        ['Destaque', 'Sim ou Não (aparece em destaque no app)'],
        ['Publicar no app', 'Sim ou Não (Não = fica salvo sem aparecer)'],
        [],
        ['A imagem de cada evento é colocada depois, no cadastro do evento.'],
      ]), 'Instruções');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Departamento'], ...mins.map((m) => [m.nome])]), 'Departamentos');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Categoria'], ...cats.map((c) => [c])]), 'Categorias');
      XLSX.writeFile(wb, 'modelo-eventos-do-ano.xlsx');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function lerArquivo(arquivo: File | null) {
    if (!arquivo) return;
    setOcupado(true);
    try {
      // raw: data/hora do Excel chega como número (o texto que o SheetJS monta é
      // m/d/aa, americano, e trocaria dia e mês); CSV chega como texto, sem conversão.
      const wb = XLSX.read(await arquivo.arrayBuffer(), { type: 'array', raw: true });
      const ws = wb.Sheets['Eventos'] ?? wb.Sheets[wb.SheetNames[0]];
      const brutas = XLSX.utils.sheet_to_json<Linha>(ws, { defval: '', raw: true }).filter((r) => Object.values(r).some((v) => String(v).trim()));
      if (brutas.length === 0) throw new Error('A planilha não tem nenhuma linha preenchida na aba "Eventos".');
      if (brutas.length > 300) throw new Error('No máximo 300 eventos por planilha.');
      const { mins, cats } = await listas();
      const porNome = new Map<string, string | null>(mins.map((m) => [chave(m.nome), m.id]));
      // também aceita só o nome do ministério sem a igreja ("Jovens" para "Jovens · AD Campinas - SEDE"),
      // desde que só uma igreja tenha esse nome (null = ambíguo).
      const curtos = new Map<string, string[]>();
      for (const m of mins) { const c = chave(m.nome.split(' · ')[0]); curtos.set(c, [...(curtos.get(c) ?? []), m.id]); }
      for (const [c, ids] of curtos) if (!porNome.has(c)) porNome.set(c, ids.length === 1 ? ids[0] : null);
      const catPorNome = new Map(cats.map((c) => [chave(c), c]));

      const previas: Previa[] = brutas.map((r, i) => {
        const erros: string[] = [];
        const titulo = String(r['Título'] ?? '').trim();
        if (!titulo) erros.push('sem título');
        const di = lerData(r['Data início']);
        const hi = lerHora(r['Hora início']);
        if (!di) erros.push('data de início inválida');
        if (!hi) erros.push('hora de início inválida');
        const df = lerData(r['Data fim']);
        const hf = lerHora(r['Hora fim']);
        const temHf = String(r['Hora fim'] ?? '').trim() !== '';
        if (String(r['Data fim'] ?? '').trim() && !df) erros.push('data de fim inválida');
        if (temHf && !hf) erros.push('hora de fim inválida');
        if (temHf && !String(r['Data fim'] ?? '').trim()) erros.push('hora de fim sem data de fim');
        const inicio = comHora(di, hi);
        const fim = df ? comHora(df, hf) : null;
        if (inicio && fim && fim < inicio) erros.push('fim antes do início');
        const departamento = String(r['Departamento'] ?? '').trim();
        const achado = departamento ? porNome.get(chave(departamento)) : undefined;
        const ministerioId = achado ?? null;
        if (!departamento) erros.push('sem departamento');
        else if (achado === null) erros.push(`departamento "${departamento}" existe em mais de uma igreja; use o nome completo da aba "Departamentos"`);
        else if (!ministerioId) erros.push(`departamento "${departamento}" não existe`);
        const catTxt = String(r['Categoria'] ?? '').trim();
        const categoria = catTxt ? catPorNome.get(chave(catTxt)) ?? null : null;
        if (catTxt && !categoria) erros.push(`categoria "${catTxt}" não existe`);
        return {
          n: i + 2, titulo, inicio, fim, departamento, ministerioId, categoria,
          local: String(r['Local'] ?? '').trim(), endereco: String(r['Endereço'] ?? '').trim(), descricao: String(r['Descrição'] ?? '').trim(),
          destaque: sim(r['Destaque']), publicado: String(r['Publicar no app'] ?? '').trim() === '' ? true : sim(r['Publicar no app']),
          erros, repetido: false,
        };
      });

      // Repetidos: mesmo título no mesmo dia já cadastrado no período da planilha.
      const datas = previas.map((p) => p.inicio).filter(Boolean) as Date[];
      if (datas.length) {
        const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const de = new Date(Math.min(...datas.map((d) => d.getTime())));
        const ate = new Date(Math.max(...datas.map((d) => d.getTime())));
        // Todas as páginas do período (um ano pode ter mais de 200 eventos).
        const existentes: { titulo: string; inicio: string }[] = [];
        for (let pg = 1; ; pg++) {
          const r = await api<Pagina<{ titulo: string; inicio: string }>>(`eventos?pageSize=200&pagina=${pg}&de=${f(de)}&ate=${f(ate)}`);
          existentes.push(...r.linhas);
          if (r.linhas.length === 0 || existentes.length >= r.total) break;
        }
        const ja = new Set(existentes.map((e) => `${chave(e.titulo)}|${new Date(e.inicio).toDateString()}`));
        for (const p of previas) if (p.inicio && ja.has(`${chave(p.titulo)}|${p.inicio.toDateString()}`)) p.repetido = true;
      }
      setLinhas(previas);
      setMarcadas(new Set(previas.filter((p) => p.erros.length === 0 && !p.repetido).map((p) => p.n)));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function importar() {
    if (!linhas) return;
    setOcupado(true);
    let ok = 0;
    try {
      for (const p of linhas.filter((x) => marcadas.has(x.n) && x.erros.length === 0)) {
        await api('eventos', {
          method: 'POST',
          body: {
            titulo: p.titulo, inicio: p.inicio!.toISOString(), fim: p.fim ? p.fim.toISOString() : null,
            ministerioId: p.ministerioId, categoria: p.categoria, local: p.local || null, endereco: p.endereco || null,
            descricao: p.descricao || null, destaque: p.destaque, publicado: p.publicado,
          },
        });
        ok++;
        // Gravada: sai da seleção e vira "já cadastrada" (se parar adiante, reimportar não duplica).
        setMarcadas((m) => { const x = new Set(m); x.delete(p.n); return x; });
        setLinhas((ls) => ls && ls.map((x) => (x.n === p.n ? { ...x, repetido: true } : x)));
      }
      toast.success(`${ok} ${ok === 1 ? 'evento importado' : 'eventos importados'}.`);
      setLinhas(null);
      onImportou();
    } catch (e) {
      toast.error(`${ok} importados. Parou na linha seguinte: ${(e as Error).message}`);
    } finally {
      setOcupado(false);
    }
  }

  const validas = linhas?.filter((p) => p.erros.length === 0).length ?? 0;

  return (
    <div className={caixa}>
      <p className="mb-1 flex items-center gap-2 text-sm font-semibold"><CalendarPlus className="h-4 w-4" /> Eventos do ano por planilha</p>
      <p className="mb-3 text-xs text-slate-500">Baixe o modelo, preencha um evento por linha (o ano todo de uma vez) e importe. Você confere a prévia antes de gravar.</p>
      <div className="flex flex-wrap gap-2">
        <Permissao chave="tela_mobile_recursos.mobile_recurso.importar_eventos" rotulo="Importar eventos por planilha — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botaoClaro} disabled={ocupado} onClick={baixarModelo}><Download className="h-4 w-4" /> Baixar planilha modelo</button></Permissao>
        <label className={`${botaoClaro} cursor-pointer`}>
          {ocupado && !linhas ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />} Importar planilha preenchida
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { void lerArquivo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        </label>
      </div>

      {linhas && (
        <>
          <p className="mt-3 text-sm">{linhas.length} linhas · {validas} válidas · {linhas.filter((p) => p.repetido).length} já cadastradas · {marcadas.size} marcadas para importar</p>
          <div className="mt-2 max-h-[28rem] overflow-auto rounded-xl border border-slate-200 dark:border-slate-600">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-700">
                <tr><th className="p-2" /><th className="p-2">Linha</th><th className="p-2">Título</th><th className="p-2">Início</th><th className="p-2">Fim</th><th className="p-2">Departamento</th><th className="p-2">Categoria</th><th className="p-2">App</th><th className="p-2">Situação</th></tr>
              </thead>
              <tbody>
                {linhas.map((p) => (
                  <tr key={p.n} className={`border-t border-slate-100 dark:border-slate-700 ${p.erros.length ? 'bg-red-50 dark:bg-red-950/30' : p.repetido ? 'bg-amber-50 dark:bg-amber-950/30' : ''}`}>
                    <td className="p-2"><input type="checkbox" disabled={p.erros.length > 0} checked={marcadas.has(p.n)}
                      onChange={(e) => setMarcadas((m) => { const s = new Set(m); if (e.target.checked) s.add(p.n); else s.delete(p.n); return s; })} /></td>
                    <td className="p-2 text-slate-500">{p.n}</td>
                    <td className="p-2 font-semibold">{p.titulo || '—'}{p.destaque ? <span className="ml-1 rounded bg-slate-100 px-1 text-xs dark:bg-slate-700">destaque</span> : null}</td>
                    <td className="p-2 whitespace-nowrap">{dataBr(p.inicio)}</td>
                    <td className="p-2 whitespace-nowrap">{dataBr(p.fim)}</td>
                    <td className="p-2">{p.departamento || '—'}</td>
                    <td className="p-2">{p.categoria ?? '—'}</td>
                    <td className="p-2">{p.publicado ? 'Publica' : 'Não publica'}</td>
                    <td className="p-2 text-xs">{p.erros.length ? <span className="text-red-600">{p.erros.join('; ')}</span> : p.repetido ? 'Já cadastrado (desmarcado)' : 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex gap-2">
            <Permissao chave="tela_mobile_recursos.mobile_recurso.importar_eventos" rotulo="Importar eventos por planilha — Mobile Recurso" herda="tela_mobile_recursos.mobile_recurso.adicionar"><button type="button" className={botao} disabled={ocupado || marcadas.size === 0} onClick={importar}>{ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Importar {marcadas.size} eventos</button></Permissao>
            <button type="button" className={botaoClaro} onClick={() => setLinhas(null)}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  );
}
