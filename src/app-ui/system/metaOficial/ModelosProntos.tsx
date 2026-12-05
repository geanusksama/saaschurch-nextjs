/**
 * Meta Oficial → Modelos → Modelos prontos: tabela do kit inicial (spec 2026-12-05 §3.5).
 * Abrir um leva ao editor para revisar; marcar vários e "Enviar selecionados" manda todos
 * para a Meta analisar, com confirmação antes. A análise não tem custo.
 */
import { useMemo, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../../components/app-ui/shared/ConfirmDialog';
import { CabecalhoFiltro, EngrenagemColunas, useTabelaColunas, type ColunaTabela } from '../../../components/app-ui/shared/FiltroColunas';
import { MODELOS_INICIAIS, type ModeloInicial } from '../../../lib/meta/modelosIniciais';
import type { RascunhoModelo } from '../../../lib/meta/modelos';
import { cabecalhos, lerErro } from '../../../lib/meta/clienteHttp';
import { Permissao } from '../../../lib/permissoes/Permissao';

const ROTULO_CATEGORIA: Record<string, string> = { MARKETING: 'Marketing', UTILITY: 'Utilidade' };
const thCls = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-[.04em] whitespace-nowrap';
const botaoSec = 'inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

type Linha = ModeloInicial & { existe: boolean };

export default function ModelosProntos({ base, nomesExistentes, conectado, onRevisar, onEnviados, onFechar }: {
  base: string;
  nomesExistentes: string[];
  conectado: boolean;
  onRevisar: (r: RascunhoModelo, titulo: string) => void;
  onEnviados: () => void;
  onFechar: () => void;
}) {
  const linhas = useMemo<Linha[]>(
    () => MODELOS_INICIAIS.map((m) => ({ ...m, existe: nomesExistentes.includes(m.rascunho.nome) })),
    [nomesExistentes],
  );
  const colunas = useMemo<ColunaTabela<Linha>[]>(() => [
    { id: 'titulo', rotulo: 'Modelo', fixa: true, campos: [{ id: 'titulo', rotulo: 'Modelo', valor: (l) => l.titulo }] },
    { id: 'categoria', rotulo: 'Categoria', campos: [{ id: 'categoria', rotulo: 'Categoria', valor: (l) => ROTULO_CATEGORIA[l.rascunho.categoria] }] },
    { id: 'texto', rotulo: 'Texto', campos: [{ id: 'texto', rotulo: 'Texto', valor: (l) => l.rascunho.corpo, listarValores: false }] },
    { id: 'situacao', rotulo: 'Situação', campos: [{ id: 'situacao', rotulo: 'Situação', valor: (l) => (l.existe ? 'Já na lista' : 'Disponível') }] },
  ], []);
  const tabela = useTabelaColunas<Linha>({ chave: 'meta-modelos-prontos', colunas, linhas });
  const [sel, setSel] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const disponiveis = tabela.linhas.filter((l) => !l.existe);
  const marcados = linhas.filter((l) => sel.includes(l.rascunho.nome) && !l.existe);
  const todas = disponiveis.length > 0 && disponiveis.every((l) => sel.includes(l.rascunho.nome));

  const enviar = async () => {
    setEnviando(true);
    let ok = 0;
    const falhas: string[] = [];
    for (const m of marcados) {
      try {
        const r = await fetch(base, { method: 'POST', headers: cabecalhos(true), body: JSON.stringify(m.rascunho) });
        if (r.ok) ok++;
        else falhas.push(`${m.titulo}: ${await lerErro(r)}`);
      } catch {
        falhas.push(`${m.titulo}: sem conexão com o servidor`);
      }
    }
    setEnviando(false);
    setConfirmar(false);
    setSel([]);
    if (ok) toast.success(`${ok} ${ok === 1 ? 'modelo enviado' : 'modelos enviados'} para a análise da Meta.`);
    falhas.forEach((f) => toast.error(f));
    onEnviados();
  };

  return (
    <section aria-label="Modelos prontos" className="overflow-hidden rounded-[18px] border border-[#e8ecf1] bg-white md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eef2f6] px-5 py-3.5 dark:border-slate-700">
        <div>
          <h3 className="text-[15px] font-bold">Modelos prontos para começar</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Revise um por um ou marque vários e envie para a Meta aprovar. A análise não tem custo; o envio às pessoas é cobrado pela Meta conforme a categoria.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {marcados.length > 0 && (
            <Permissao chave="whatsapp_oficial.modelos.kit_inicial" rotulo="Modelos prontos (kit inicial)" herda="whatsapp_oficial.modelos.criar">
              <button type="button" disabled={!conectado || enviando} onClick={() => setConfirmar(true)}
                className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900">
                {enviando ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Enviar {marcados.length} para aprovação
              </button>
            </Permissao>
          )}
          <button type="button" aria-label="Fechar modelos prontos" className={botaoSec} onClick={onFechar}><X className="size-4" /></button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[#eef2f6] bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
            <tr>
              <th className="w-10 px-4 py-3">
                <input type="checkbox" className="h-4 w-4 accent-slate-900" title="Selecionar todos os disponíveis" checked={todas} disabled={!disponiveis.length}
                  onChange={(e) => setSel(e.target.checked ? disponiveis.map((l) => l.rascunho.nome) : [])} />
              </th>
              {colunas.filter((c) => c.fixa || tabela.visivel(c.id)).map((c) => (
                <th key={c.id} className={thCls}><CabecalhoFiltro tabela={tabela} colunaId={c.id} /></th>
              ))}
              <th className="w-10 px-2 py-3 text-right"><EngrenagemColunas tabela={tabela} /></th>
            </tr>
          </thead>
          <tbody>
            {tabela.linhas.length === 0 ? (
              <tr><td colSpan={6} className="px-6 py-10 text-center text-slate-500">Nenhum modelo pronto passa nos filtros de coluna.</td></tr>
            ) : tabela.linhas.map((l) => (
              <tr key={l.rascunho.nome} className="border-t border-[#f1f5f9] align-top first:border-t-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40">
                <td className="w-10 px-4 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-slate-900" disabled={l.existe} checked={sel.includes(l.rascunho.nome)}
                    onChange={(e) => setSel((s) => (e.target.checked ? [...s, l.rascunho.nome] : s.filter((x) => x !== l.rascunho.nome)))} />
                </td>
                <td className="px-4 py-3">
                  <span className="block text-[15px] font-bold">{l.titulo}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{l.descricao}</span>
                </td>
                {tabela.visivel('categoria') && <td className="px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300">{ROTULO_CATEGORIA[l.rascunho.categoria]}</td>}
                {tabela.visivel('texto') && <td className="max-w-[520px] px-4 py-3 text-[13px] text-slate-700 dark:text-slate-300"><span className="line-clamp-2">{l.rascunho.corpo}</span></td>}
                {tabela.visivel('situacao') && (
                  <td className="px-4 py-3 text-[13px]">
                    {l.existe ? <span className="font-semibold text-emerald-700 dark:text-emerald-300">Já na lista</span> : <span className="text-slate-500">Disponível</span>}
                  </td>
                )}
                <td className="px-2 py-3 text-right">
                  {!l.existe && (
                    <button type="button" className={botaoSec} disabled={!conectado} onClick={() => onRevisar(l.rascunho, `Revisar modelo pronto: ${l.titulo}`)}>Revisar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={confirmar}
        variant="info"
        loading={enviando}
        title={`Enviar ${marcados.length} ${marcados.length === 1 ? 'modelo' : 'modelos'} para a Meta?`}
        message={`${marcados.map((m) => m.titulo).join(', ')}. A Meta analisa e aprova ou recusa; a análise não tem custo. Os textos vão como estão — para mudar algum, use Revisar.`}
        confirmLabel="Enviar para aprovação"
        onConfirm={() => void enviar()}
        onCancel={() => setConfirmar(false)}
      />
    </section>
  );
}
