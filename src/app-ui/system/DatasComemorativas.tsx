/**
 * Configurações → Datas comemorativas. Liga/desliga os temas de época
 * (src/lib/datasComemorativas.ts) que enfeitam a home pública e a barra do
 * sistema. Configuração geral do servidor: vale para todos os campos dele.
 */
import { useEffect, useState } from 'react';
import { ExternalLink, Gift, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiBase } from '../../lib/apiBase';
import { Permissao } from '../../lib/permissoes/Permissao';
import { TEMAS_COMEMORATIVOS, lerEstadoTemas, soEsteTema, TEMAS_DESLIGADOS, type EstadoTemas, type TemaComemorativoId } from '../../lib/datasComemorativas';
import { avisarTemasMudaram } from '../../lib/useTemasComemorativos';

function authHeaders(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('mrm_token'); } catch { /* sem storage */ }
  return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

export default function DatasComemorativas() {
  const [temas, setTemas] = useState<EstadoTemas>(TEMAS_DESLIGADOS);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState<TemaComemorativoId | null>(null);

  useEffect(() => {
    fetch(`${apiBase}/public/datas-comemorativas`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setTemas(lerEstadoTemas(j)))
      .catch(() => toast.error('Não foi possível ler as datas comemorativas.'))
      .finally(() => setCarregando(false));
  }, []);

  async function alternar(id: TemaComemorativoId) {
    // Só um tema por vez: ligar um desliga os outros.
    const novo = soEsteTema(id, !temas[id]);
    setSalvando(id);
    try {
      const r = await fetch(`${apiBase}/datas-comemorativas`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(novo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Falha ao salvar.');
      const salvo = lerEstadoTemas(j);
      setTemas(salvo);
      avisarTemasMudaram(salvo);
      const nome = TEMAS_COMEMORATIVOS.find((t) => t.id === id)?.nome;
      toast.success(salvo[id] ? `${nome} ligado. Os outros temas foram desligados.` : `${nome} desligado.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(null);
    }
  }

  return (
    <div className="p-6 max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Datas Comemorativas</h1>
          <p className="text-slate-500 dark:text-slate-400">
            Temas de época na logo do sistema (o Natal também muda a home pública). Um por vez: ligar um desliga os outros. Vale para todos os campos deste servidor.
          </p>
        </div>
        <a href="/" target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
          <ExternalLink className="h-4 w-4" /> Ver a home
        </a>
      </div>

      {carregando ? (
        <div className="flex h-40 items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando…
        </div>
      ) : (
        <div className="space-y-3">
          {TEMAS_COMEMORATIVOS.map((t) => {
            const ligado = temas[t.id];
            return (
              <div key={t.id} className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className={`grid h-11 w-11 flex-none place-items-center rounded-xl ${ligado ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'}`}>
                  <Gift className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white">{t.nome}</h3>
                    <span className="text-xs text-slate-400">{t.quando}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ligado ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'}`}>
                      {ligado ? 'Aparecendo' : 'Oculto'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.descricao}</p>
                </div>
                <Permissao chave="settings_datas_comemorativas.datas_comemorativas.mostrar_ocultar" rotulo="Mostrar/ocultar tema — Datas Comemorativas" herda="settings_datas_comemorativas.edit">
                  <button type="button" role="switch" aria-checked={ligado} aria-label={`${ligado ? 'Ocultar' : 'Mostrar'} ${t.nome}`}
                    disabled={salvando !== null} onClick={() => void alternar(t.id)}
                    className={`relative mt-1 h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-60 ${ligado ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
                    <span className={`absolute top-0.5 grid h-6 w-6 place-items-center rounded-full bg-white shadow transition-all ${ligado ? 'left-[22px]' : 'left-0.5'}`}>
                      {salvando === t.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />}
                    </span>
                  </button>
                </Permissao>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
