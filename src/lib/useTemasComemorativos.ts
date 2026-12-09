/**
 * Temas de datas comemorativas ligados (público, sem login). Uma busca por
 * carregamento da página, compartilhada entre a home e a barra do sistema; a
 * tela de configuração avisa pelo evento abaixo quando muda, e quem estiver
 * aberto atualiza na hora.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { apiBase } from './apiBase';
import { lerEstadoTemas, TEMAS_DESLIGADOS, type EstadoTemas } from './datasComemorativas';

export const EVENTO_TEMAS = 'mrm-temas-comemorativos';
let pendente: Promise<EstadoTemas> | null = null;

function buscar(forcar = false): Promise<EstadoTemas> {
  if (!pendente || forcar) {
    pendente = fetch(`${apiBase}/public/datas-comemorativas`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : TEMAS_DESLIGADOS))
      .then(lerEstadoTemas)
      .catch(() => TEMAS_DESLIGADOS);
  }
  return pendente;
}

export function avisarTemasMudaram(estado: EstadoTemas) {
  pendente = Promise.resolve(estado);
  window.dispatchEvent(new CustomEvent<EstadoTemas>(EVENTO_TEMAS, { detail: estado }));
}

export function useTemasComemorativos(): EstadoTemas {
  const [temas, setTemas] = useState<EstadoTemas>(TEMAS_DESLIGADOS);
  useEffect(() => {
    let vivo = true;
    buscar().then((t) => vivo && setTemas(t));
    const ouvir = (e: Event) => setTemas((e as CustomEvent<EstadoTemas>).detail);
    window.addEventListener(EVENTO_TEMAS, ouvir);
    return () => { vivo = false; window.removeEventListener(EVENTO_TEMAS, ouvir); };
  }, []);
  return temas;
}

/** "Reduzir movimento" do sistema operacional: sem animação. */
const MQ_MENOS_MOVIMENTO = '(prefers-reduced-motion: reduce)';
function assinarMenosMovimento(f: () => void) {
  const mq = window.matchMedia(MQ_MENOS_MOVIMENTO);
  mq.addEventListener('change', f);
  return () => mq.removeEventListener('change', f);
}
export function usePrefereMenosMovimento(): boolean {
  return useSyncExternalStore(assinarMenosMovimento, () => window.matchMedia(MQ_MENOS_MOVIMENTO).matches, () => false);
}
