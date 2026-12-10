/**
 * Prévia do cartão convite no formulário do painel (Mobile › Igreja e
 * liderança › Cartões convite). Mesmo desenho do app
 * (appv3/app/lib/features/invite/convite_sheet.dart): área de 1140 x 718,
 * margens 60/68, corpo em Archivo, título na fonte escolhida. Escala para a
 * largura do painel.
 */
import { useEffect, useRef, useState } from 'react';

type Row = Record<string, unknown>;

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Carrega a fonte do Google Fonts (família + peso). Família que não tem o peso
 * pedido faz o Google responder 400: aí carrega a família só com o peso padrão,
 * como o app (google_fonts usa o peso mais próximo).
 */
function useFonte(familia: string, peso = 400) {
  useEffect(() => {
    if (!familia) return;
    const id = `gf-${familia.replace(/\W/g, '-')}-${peso}`;
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(familia)}:wght@${peso}&display=swap`;
    l.onerror = () => { l.onerror = null; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(familia)}&display=swap`; };
    document.head.appendChild(l);
  }, [familia, peso]);
}

/** Mesma linha do app (ModeloConvite.quando): "Domingo, 14 dez · 10h00". */
function quando(v: Row): string {
  const hora = String(v.hora ?? '');
  const [h, m] = hora.split(':');
  const hh = h ? `${Number(h)}h${(m ?? '00').padStart(2, '0')}` : '[HORA]';
  let d = v.dataFixa ? new Date(`${String(v.dataFixa).slice(0, 10)}T12:00:00`) : null;
  if (!d || Number.isNaN(d.getTime())) {
    // próxima ocorrência do dia da semana (hoje conta se a hora ainda não passou)
    const agora = new Date();
    d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), Number(h) || 0, Number(m) || 0);
    let delta = (Number(v.diaSemana ?? 0) - d.getDay() + 7) % 7;
    if (delta === 0 && d < agora) delta = 7;
    d.setDate(d.getDate() + delta);
  }
  return `${DIAS[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]} · ${hh}`;
}

/** Nome do campo ativo no painel (o app escreve "AD <campo>"). */
function campoAtivo(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('mrm_active_field_name') || '';
}

export function PreviaConvite({ v, campo = campoAtivo() || 'do campo' }: { v: Row; campo?: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.4);
  const fonte = String(v.fonteTitulo || 'Archivo');
  useFonte('Archivo', 400);
  useFonte('Archivo', 500);
  useFonte('Archivo', 600);
  useFonte('Archivo', 700);
  useFonte(fonte, Number(v.tituloPeso || 700));
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setEscala(el.clientWidth / 1140));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const texto = String(v.corTexto || '#FFFFFF');
  const suave = String(v.corSuave || '#BDBDC2');
  // Sem endereço no cadastro o app usa o da igreja da pessoa.
  const endereco = String(v.endereco || 'Endereço da igreja\n(vazio = o de cada igreja)');
  const corpo = { fontFamily: "'Archivo', Arial, sans-serif" };

  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 mb-1">Prévia no app</p>
      <div ref={caixa} className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: '1140 / 718' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1140, height: 718, transform: `scale(${escala})`, transformOrigin: 'top left',
          background: String(v.corFundo || '#0B0B0B'), color: texto, ...corpo }}>
          {v.fundoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={String(v.fundoUrl)} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : null}
          <div style={{ position: 'relative', width: 1140, height: 718, boxSizing: 'border-box', padding: '60px 68px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 28, lineHeight: '36px', letterSpacing: 3, color: suave }}>LHE CONVIDAMOS</div>
                <div style={{ fontSize: 34, lineHeight: '36px', fontWeight: 700, letterSpacing: 1 }}>AD {campo.toUpperCase()}</div>
              </div>
              <div style={{ margin: 0, fontFamily: `'${fonte}', Archivo, Arial, sans-serif`, fontSize: Number(v.tituloTamanho || 104), fontWeight: Number(v.tituloPeso || 700),
                lineHeight: Number(String(v.tituloLinha || 1).replace(',', '.')) || 1, letterSpacing: '-0.01em', whiteSpace: 'pre-line', maxWidth: 620, maxHeight: 288, overflow: 'hidden' }}>
                {String(v.titulo || 'Título do culto')}
              </div>
              <div style={{ fontSize: 40, lineHeight: '48px', fontWeight: 600 }}>{quando(v)}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                <div style={{ fontSize: 30, lineHeight: '38px', fontWeight: 500, whiteSpace: 'pre-line' }}>{endereco}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 24, lineHeight: '30px', letterSpacing: 3, color: suave }}>CONVIDADO</div>
                  <div style={{ fontSize: 46, lineHeight: '50px', fontWeight: 700, letterSpacing: 1 }}>MARIA SILVA</div>
                </div>
              </div>
              <div style={{ fontSize: 30, lineHeight: '38px', textAlign: 'right', color: suave }}>Aumente o crédito na sua<br />vida celestial</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
