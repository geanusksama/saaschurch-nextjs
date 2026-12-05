/**
 * Meta Oficial → Visão geral. Resume conexão, modelos e liberação, e o checklist
 * "Pronto para enviar" (montarChecklist em src/lib/meta/perfilComercial.ts).
 * Lê /api/meta/whatsapp/{conexao,config,modelos,perfil/prontidao}; a falha de uma chamada não derruba as outras.
 */
import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, CircleHelp, ExternalLink, Loader2, Smartphone, FileText, ShieldCheck } from 'lucide-react';
import { apiBase } from '../../../lib/apiBase';
import { cabecalhos } from '../../../lib/meta/clienteHttp';
import { LIMITES, QUALIDADES, type Qualidade } from '../WhatsAppOficial';
import { LINK_PAGAMENTOS_META, LINK_WHATSAPP_MANAGER, montarChecklist, nomeAprovado, type ItemChecklist, type Prontidao } from '../../../lib/meta/perfilComercial';

type Conexao = { conectado: false } | { conectado: true; numero: string | null; qualidade: Qualidade; limiteDiario: string | null };
type Modelo = { status: string; nome?: string };
type Pedido<T> = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'sem-permissao' } | { estado: 'ok'; dados: T };

const BASE = `${apiBase}/meta/whatsapp`;
const LINK_MANAGER = LINK_WHATSAPP_MANAGER;
const LINK_PAGAMENTOS = LINK_PAGAMENTOS_META;

const STATUS_NOME: Record<string, string> = {
  APPROVED: 'Aprovado',
  AVAILABLE_WITHOUT_REVIEW: 'Liberado sem revisão',
  PENDING_REVIEW: 'Em análise pela Meta',
  DECLINED: 'Recusado pela Meta',
  EXPIRED: 'Certificado expirado',
  NONE: 'Sem aprovação',
};

async function buscar<T>(caminho: string): Promise<Pedido<T>> {
  try {
    const r = await fetch(`${BASE}/${caminho}`, { headers: cabecalhos() });
    if (r.status === 403) return { estado: 'sem-permissao' };
    if (!r.ok) return { estado: 'erro' };
    return { estado: 'ok', dados: (await r.json()) as T };
  } catch {
    return { estado: 'erro' };
  }
}

const SEC_S = 'inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const SEC = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';
const cartao = 'rounded-[18px] border border-[#e8ecf1] bg-white p-5 md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800 space-y-3';
const titulo = 'flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100';

function Indisponivel() {
  return <p className="text-sm text-slate-500">Não foi possível carregar agora.</p>;
}

function Carregando() {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500">
      <Loader2 className="size-4 animate-spin" /> Carregando…
    </div>
  );
}

export default function VisaoGeral({ irPara, podeModelos }: { irPara: (aba: string) => void; podeModelos: boolean }) {
  const [conexao, setConexao] = useState<Pedido<Conexao>>({ estado: 'carregando' });
  const [config, setConfig] = useState<Pedido<{ conexaoLiberada?: boolean }>>({ estado: 'carregando' });
  const [modelos, setModelos] = useState<Pedido<{ modelos: Modelo[]; conectado: boolean }>>({ estado: 'carregando' });
  const [prontidao, setProntidao] = useState<Pedido<Prontidao>>({ estado: 'carregando' });

  useEffect(() => {
    let vivo = true;
    void buscar<Conexao>('conexao').then((p) => vivo && setConexao(p));
    void buscar<{ conexaoLiberada?: boolean }>('config').then((p) => vivo && setConfig(p));
    void buscar<Prontidao>('perfil/prontidao').then((p) => vivo && setProntidao(p));
    if (podeModelos) void buscar<{ modelos: Modelo[]; conectado: boolean }>('modelos').then((p) => vivo && setModelos(p));
    return () => {
      vivo = false;
    };
  }, [podeModelos]);

  const conectado = conexao.estado === 'ok' && conexao.dados.conectado;
  const liberada = config.estado === 'ok' && config.dados.conexaoLiberada === true;
  const lista = modelos.estado === 'ok' ? modelos.dados.modelos ?? [] : [];
  const contar = (s: string) => lista.filter((m) => m.status === s).length;
  const aprovados = contar('APPROVED');

  // 403 em /modelos = sem permissão: some o cartão e os itens de modelos.
  const verModelos = podeModelos && modelos.estado !== 'sem-permissao';
  const dadosProntidao = prontidao.estado === 'ok' ? prontidao.dados : null;
  const aniversarioAprovado = lista.some((m) => m.nome === 'aniversario' && m.status === 'APPROVED');
  const itens: ItemChecklist[] = [
    { id: 'liberada', feito: liberada, texto: 'Conexão liberada para a igreja', ajuda: liberada ? undefined : 'Aguarde a liberação pelo administrador do sistema.' },
    ...montarChecklist({
      conectado,
      prontidao: dadosProntidao,
      verModelos: verModelos && modelos.estado === 'ok',
      aprovados,
      aniversarioAprovado,
    }),
  ];
  const nomeStatus = dadosProntidao && dadosProntidao.conectado ? dadosProntidao.nomeStatus : null;
  const nomeExibicao = dadosProntidao && dadosProntidao.conectado ? dadosProntidao.nomeExibicao : null;

  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-1 ${verModelos ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
        <section className={cartao}>
          <h2 className={titulo}><Smartphone className="size-4" /> Conexão</h2>
          {conexao.estado === 'carregando' && <Carregando />}
          {conexao.estado === 'erro' && <Indisponivel />}
          {conexao.estado === 'ok' && !conexao.dados.conectado && (
            <p className="text-sm text-slate-500">Nenhum número conectado.</p>
          )}
          {conexao.estado === 'ok' && conexao.dados.conectado && (
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-slate-500">Número</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100">{conexao.dados.numero || '—'}</dd>
              </div>
              {(nomeExibicao || nomeStatus) && (
                <div>
                  <dt className="text-slate-500">Nome de exibição</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-100">
                    {nomeExibicao || '—'}
                    {nomeStatus && (
                      <span className={`ml-2 inline-flex h-[22px] items-center rounded-full border px-2 text-[11px] font-bold ${nomeAprovado(nomeStatus) ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                        {STATUS_NOME[nomeStatus] ?? nomeStatus}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500">Qualidade</dt>
                <dd>
                  <span className={`inline-flex h-[26px] items-center rounded-full border px-2.5 text-xs font-bold ${(QUALIDADES[conexao.dados.qualidade] ?? QUALIDADES.UNKNOWN).classe}`}>
                    {(QUALIDADES[conexao.dados.qualidade] ?? QUALIDADES.UNKNOWN).texto}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Limite diário</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-100">
                  {(conexao.dados.limiteDiario && LIMITES[conexao.dados.limiteDiario]) || '—'}
                </dd>
              </div>
            </dl>
          )}
        </section>

        {verModelos && (
        <section className={cartao}>
          <h2 className={titulo}><FileText className="size-4" /> Modelos</h2>
          {modelos.estado === 'carregando' && <Carregando />}
          {modelos.estado === 'erro' && <Indisponivel />}
          {modelos.estado === 'ok' && !modelos.dados.conectado && (
            <p className="text-sm text-slate-500">Conecte um número para ver os modelos.</p>
          )}
          {modelos.estado === 'ok' && modelos.dados.conectado && (
            <dl className="grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <dd className="text-[19px] font-extrabold leading-[1.15] tracking-[-.02em] text-emerald-700 dark:text-emerald-300">{aprovados}</dd>
                <dt className="text-xs text-slate-500">Aprovados</dt>
              </div>
              <div>
                <dd className="text-[19px] font-extrabold leading-[1.15] tracking-[-.02em] text-amber-700 dark:text-amber-300">{contar('PENDING')}</dd>
                <dt className="text-xs text-slate-500">Em análise</dt>
              </div>
              <div>
                <dd className="text-[19px] font-extrabold leading-[1.15] tracking-[-.02em] text-red-700 dark:text-red-300">{contar('REJECTED')}</dd>
                <dt className="text-xs text-slate-500">Recusados</dt>
              </div>
            </dl>
          )}
        </section>
        )}

        <section className={cartao}>
          <h2 className={titulo}><ShieldCheck className="size-4" /> Liberação</h2>
          {config.estado === 'carregando' && <Carregando />}
          {config.estado === 'erro' && <Indisponivel />}
          {config.estado === 'ok' && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {liberada
                ? 'A conexão com a Meta está liberada para esta igreja.'
                : 'A conexão ainda não foi liberada. Assim que for, o botão de conectar aparece.'}
            </p>
          )}
        </section>
      </div>

      <section className={cartao}>
        <h2 className={titulo}>Pronto para enviar</h2>
        {prontidao.estado === 'carregando' && <Carregando />}
        <ul className="space-y-2.5">
          {itens.map((p) => (
            <li key={p.id} className="flex items-start gap-2 text-sm">
              {p.feito === true && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Feito" />}
              {p.feito === false && <Circle className="mt-0.5 size-4 shrink-0 text-slate-400" aria-label="Pendente" />}
              {p.feito === null && <CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-500" aria-label="Conferir" />}
              <div className="min-w-0 flex-1">
                <span className={p.feito === true ? 'text-slate-500 line-through' : 'text-slate-700 dark:text-slate-200'}>{p.texto}</span>
                {p.feito !== true && p.ajuda && <p className="text-xs text-slate-500 dark:text-slate-400">{p.ajuda}</p>}
              </div>
              {p.feito !== true && p.aba && (
                <button type="button" onClick={() => irPara(p.aba as string)} className={SEC_S}>
                  Abrir
                </button>
              )}
              {p.feito !== true && !p.aba && p.link && (
                <a className={SEC_S} href={p.link} target="_blank" rel="noreferrer">
                  Abrir na Meta <ExternalLink className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={cartao}>
        <h2 className={titulo}>Atalhos na Meta</h2>
        <div className="flex flex-wrap gap-3 text-sm">
          <a className={SEC} href={LINK_MANAGER} target="_blank" rel="noreferrer">
            WhatsApp Manager <ExternalLink className="size-3.5" />
          </a>
          <a className={SEC} href={LINK_PAGAMENTOS} target="_blank" rel="noreferrer">
            Pagamentos da Meta <ExternalLink className="size-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
}
