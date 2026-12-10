/**
 * Menu Mobile › uma tela (Secretaria, Eventos, Loja...). A tela é só um
 * cabeçalho com abas; cada aba é um recurso de src/lib/mobile/definicoes.ts
 * desenhado por MobileRecurso.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Smartphone } from 'lucide-react';
import { RECURSOS, TELAS, type TelaDef } from '../../lib/mobile/definicoes';
import { MobileRecurso } from './MobileRecurso';
import { GerarQuestoes, ImportarYoutube, ModelosAviso } from './Extras';
import { ImportarEventos } from './ImportarEventos';
import ContasApp from './ContasApp';

/** Cabeçalho das telas Mobile, no padrão das telas de consulta (Contas do app, Membros). */
export function CabecalhoMobile({ titulo, sub }: { titulo: string; sub: string }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-[#e8ecf1] bg-white px-4 py-3 md:px-7 md:py-3.5 dark:border-slate-700 dark:bg-slate-800">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-slate-100 text-slate-700 md:h-10 md:w-10 dark:bg-slate-700 dark:text-slate-200">
          <Smartphone className="h-5 w-5" strokeWidth={1.8} />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="hidden whitespace-nowrap text-xs text-slate-500 md:block dark:text-slate-400">Mobile</span>
          <h1 className="truncate text-[17px] font-bold">{titulo}</h1>
          <p className="truncate text-xs text-slate-500 lg:hidden dark:text-slate-400">{sub}</p>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <p className="hidden max-w-md text-right text-xs text-slate-500 lg:block dark:text-slate-400">{sub}</p>
        {/* Imprimir e Novo da aba aberta entram aqui (MobileRecurso, por portal), como em Membros. */}
        <div id="mobile-acoes-cabecalho" className="flex flex-none items-center gap-2" />
      </div>
    </header>
  );
}

export function Abas({ abas, atual, onTrocar }: { abas: [string, string][]; atual: string; onTrocar: (k: string) => void }) {
  if (abas.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-1 mb-4 border-b border-[#e8ecf1] dark:border-slate-700">
      {abas.map(([k, rotulo]) => (
        <button key={k} onClick={() => onTrocar(k)}
          className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-bold transition-colors ${
            atual === k
              ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}>
          {rotulo}
        </button>
      ))}
    </div>
  );
}

export default function MobileTela() {
  const { tela = '' } = useParams();
  const def = TELAS[tela];
  if (!def) return <div className="p-6 text-sm text-slate-500">Tela não encontrada.</div>;
  // Contas do app tem tela própria, no padrão de consulta (abas + Buscar).
  if (def.chave === 'contas') return <ContasApp />;
  // key: trocar de tela pelo menu recomeça na primeira aba
  return <Tela key={def.chave} def={def} />;
}

function Tela({ def }: { def: TelaDef }) {
  const [aba, setAba] = useState(def.recursos[0]);
  // muda quando uma ferramenta de cima grava (importar, modelo, questões): a lista recarrega
  const [versao, setVersao] = useState(0);
  const recarregar = () => setVersao((v) => v + 1);
  // Avisos: uma aba para escrever e enviar, outra com a lista dos enviados.
  const [abaAviso, setAbaAviso] = useState<'enviar' | 'enviados'>('enviar');
  return (
    <div className="flex min-h-full flex-col bg-[#f4f6f8] text-slate-900 antialiased dark:bg-slate-900 dark:text-slate-100">
      <CabecalhoMobile titulo={def.titulo} sub={def.sub} />
      <div className="box-border flex w-full flex-1 flex-col px-3 pb-10 pt-3 md:px-7 md:pt-4">
      {/* Dízimos/ofertas pagos online (Asaas) ficam em Pagamentos; o link já abre filtrado. */}
      {def.chave === 'tesouraria' && (
        <Link to="/app-ui/pagamentos/vendas?finalidade=DIZIMO"
          className="inline-flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-700 underline-offset-2 hover:underline dark:text-slate-300">
          Ver dízimos e ofertas pagos online (Pix/cartão pelo Asaas) →
        </Link>
      )}
      <Abas abas={def.recursos.map((r) => [r, RECURSOS[r].titulo])} atual={aba} onTrocar={setAba} />
      {aba === 'eventos' && <ImportarEventos onImportou={recarregar} />}
      {aba === 'midias' && <ImportarYoutube onImportou={recarregar} />}
      {aba === 'alertas' && (
        <Abas abas={[['enviar', 'Enviar aviso'], ['enviados', 'Avisos enviados']]} atual={abaAviso} onTrocar={(k) => setAbaAviso(k as 'enviar' | 'enviados')} />
      )}
      {aba === 'alertas' && abaAviso === 'enviar' && <ModelosAviso onEnviou={() => { recarregar(); setAbaAviso('enviados'); }} />}
      {aba === 'jogos' && <GerarQuestoes onSalvou={recarregar} />}
      {aba && !(aba === 'alertas' && abaAviso === 'enviar') && <MobileRecurso key={`${aba}-${versao}`} recurso={aba} />}
      </div>
    </div>
  );
}
