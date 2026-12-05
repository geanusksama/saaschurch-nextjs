/**
 * Gestão Pastoral — hub com abas em dois grupos (Atendimento: Pipeline, Distribuição,
 * Dashboard; Disparos: Envio em Massa, Cronograma, Envios, Importações):
 *  - Pipeline: quadro Kanban de atendimento (PastoralKanban, inalterado)
 *  - Envio em Massa: campanhas de WhatsApp (PastoralMassSend)
 *  - Envios: histórico de envios + conversas + agente de IA (PastoralSendHistory)
 *  - Distribuição: liga cada contato importado ao GF mais perto da casa dele
 *    (PastoralDistribuicao)
 *  - Cronograma: matriz do acompanhamento de 1º mês + resultado dos disparos
 *    automáticos (PastoralCronograma)
 *
 * As duas últimas abas são gated pela permissão 'whatsapp_campaigns' (grupo
 * Comunicação no permissionCatalog) — perfis sem view nessa chave só veem Pipeline.
 *
 * Spec da aba de envio: docs/modules/whatsapp-mass-send/SPEC.md
 */

import { useState, useEffect } from 'react';
import { LayoutGrid, Send, MessagesSquare, FileSpreadsheet, CalendarClock, LayoutDashboard, MapPin, CakeSlice } from 'lucide-react';
import PastoralKanban from './PastoralKanban';
import PastoralMassSend from './PastoralMassSend';
import PastoralSendHistory from './PastoralSendHistory';
import PastoralImports from './PastoralImports';
import PastoralDistribuicao from './PastoralDistribuicao';
import PastoralCronograma from './PastoralCronograma';
import PastoralDashboard from './PastoralDashboard';
import PastoralAniversariantes from './PastoralAniversariantes';
import { usePermissions } from '../../lib/usePermissions';
import { Permissao, usePode } from '../../lib/permissoes/Permissao';

type HubTab = 'pipeline' | 'mass-send' | 'aniversariantes' | 'sends' | 'imports' | 'distribuicao' | 'cronograma' | 'dashboard';

/** Abas agrupadas (05/12/2026): Atendimento (dia a dia pastoral) e Disparos (WhatsApp). */
const GRUPO_DA_ABA: Record<HubTab, 'atendimento' | 'disparos'> = {
  pipeline: 'atendimento', distribuicao: 'atendimento', dashboard: 'atendimento',
  'mass-send': 'disparos', aniversariantes: 'disparos', cronograma: 'disparos', sends: 'disparos', imports: 'disparos',
};

function currentProfileType(): string {
  try {
    return JSON.parse(localStorage.getItem('mrm_user') || '{}').profileType || 'church';
  } catch {
    return 'church';
  }
}

export default function PastoralHub() {
  const [tab, setTab] = useState<HubTab>('pipeline');
  const { canView } = usePermissions(currentProfileType());
  const canMassSend = canView('whatsapp_campaigns');
  const pode = usePode();

  // se o usuário perder acesso (ou nunca teve) enquanto está numa aba restrita, volta ao Pipeline
  useEffect(() => {
    if (!canMassSend && tab !== 'pipeline') setTab('pipeline');
  }, [canMassSend, tab]);

  const tabBtn = (id: HubTab, Icone: typeof LayoutGrid, rotulo: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors
        ${tab === id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
    >
      <Icone className="w-4 h-4" />
      {rotulo}
    </button>
  );

  const grupo = GRUPO_DA_ABA[tab];
  // Disparos abre no Envio em Massa; sem essa permissão, no Cronograma (sempre visível ao grupo)
  const abrirDisparos = () => setTab(pode('pastoral_visits.pastoral_hub.envio_em_massa') ? 'mass-send' : 'cronograma');

  return (
    <div className="flex flex-col gap-3 h-full">
      <div className="flex flex-col gap-2">
        {canMassSend && (
          <div className="flex items-center gap-1 w-fit" role="group" aria-label="Grupos da Gestão">
            {([
              { id: 'atendimento', rotulo: 'Atendimento', abrir: () => setTab('pipeline') },
              { id: 'disparos', rotulo: 'Disparos', abrir: abrirDisparos },
            ] as const).map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={grupo === g.id}
                onClick={() => { if (grupo !== g.id) g.abrir(); }}
                className={`h-8 px-4 rounded-full text-xs font-bold uppercase tracking-wide transition-colors
                  ${grupo === g.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}
              >
                {g.rotulo}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1 w-fit">
          {grupo === 'atendimento' && (
            <>
              {tabBtn('pipeline', LayoutGrid, 'Pipeline')}
              {canMassSend && (
                <>
                  {tabBtn('distribuicao', MapPin, 'Distribuição')}
                  {tabBtn('dashboard', LayoutDashboard, 'Dashboard')}
                </>
              )}
            </>
          )}
          {grupo === 'disparos' && canMassSend && (
            <>
              <Permissao chave="pastoral_visits.pastoral_hub.envio_em_massa" rotulo="Envio em Massa — Pastoral Hub" herda="whatsapp_campaigns.view">
                <button
                  type="button"
                  onClick={() => setTab('mass-send')}
                  className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors ${tab === 'mass-send' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Send className="w-4 h-4" />
                  Envio em Massa
                </button>
              </Permissao>
              <Permissao chave="pastoral_visits.pastoral_hub.aniversariantes" rotulo="Aniversariantes (parabéns automático) — Pastoral Hub" herda="whatsapp_oficial.envio.view">
                <button
                  type="button"
                  onClick={() => setTab('aniversariantes')}
                  className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors ${tab === 'aniversariantes' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <CakeSlice className="w-4 h-4" />
                  Aniversariantes
                </button>
              </Permissao>
              {tabBtn('cronograma', CalendarClock, 'Cronograma')}
              <Permissao chave="pastoral_visits.pastoral_hub.envios" rotulo="Envios — Pastoral Hub" herda="pastoral_visits.view">
                <button
                  type="button"
                  onClick={() => setTab('sends')}
                  className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors ${tab === 'sends' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <MessagesSquare className="w-4 h-4" />
                  Envios
                </button>
              </Permissao>
              <Permissao chave="pastoral_visits.pastoral_hub.importacoes" rotulo="Importações — Pastoral Hub" herda="pastoral_visits.view">
                <button
                  type="button"
                  onClick={() => setTab('imports')}
                  className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors ${tab === 'imports' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Importações
                </button>
              </Permissao>
            </>
          )}
        </div>
      </div>

      {/* mantém o kanban montado ao alternar (preserva filtros); a aba de envio
          também permanece montada para não interromper o loop de orquestração */}
      <div className={tab === 'pipeline' ? 'flex-1 min-h-0' : 'hidden'}>
        <PastoralKanban />
      </div>
      {canMassSend && (
        <>
          <div className={tab === 'mass-send' ? 'flex-1 min-h-0' : 'hidden'}>
            <PastoralMassSend />
          </div>
          <div className={tab === 'sends' ? 'flex-1 min-h-0' : 'hidden'}>
            <PastoralSendHistory />
          </div>
          {/* Importações e Cronograma são montadas só quando abertas — as
              consultas dessas telas são sob demanda */}
          {tab === 'imports' && (
            <div className="flex-1 min-h-0">
              <PastoralImports />
            </div>
          )}
          {tab === 'aniversariantes' && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <PastoralAniversariantes />
            </div>
          )}
          {tab === 'distribuicao' && (
            <div className="flex-1 min-h-0">
              <PastoralDistribuicao />
            </div>
          )}
          {tab === 'cronograma' && (
            <div className="flex-1 min-h-0">
              <PastoralCronograma />
            </div>
          )}
          {tab === 'dashboard' && (
            <div className="flex-1 min-h-0">
              <PastoralDashboard />
            </div>
          )}
        </>
      )}
    </div>
  );
}
