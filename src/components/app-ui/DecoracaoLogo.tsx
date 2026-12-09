/**
 * Enfeite de data comemorativa na logo da barra do sistema (Configurações →
 * Datas comemorativas). Cada tema tem um enfeite no canto do quadrado da logo
 * e partículas caindo por cima dele, só na logo. Com "reduzir movimento" no
 * aparelho, as partículas ficam paradas.
 *
 * Uso: dentro do quadrado (relative + overflow-hidden) vai <QuedaNaLogo>; o
 * canto (<CantoDaLogo>) fica no wrapper relative do quadrado, por fora, para
 * poder passar da borda.
 */
import type { ReactNode } from 'react';
import type { TemaComemorativoId } from '../../lib/datasComemorativas';
import { usePrefereMenosMovimento } from '../../lib/useTemasComemorativos';

type Particula = 'bolinha' | 'floco' | 'coracao' | 'petala' | 'estrela' | 'confete' | 'brilho';

interface Enfeite {
  /** Enfeite do canto e onde ele fica em relação ao quadrado da logo. */
  canto: ReactNode;
  cantoCls: string;
  /** Partículas que caem (tipo e cor), em ordem de aparecimento. */
  queda: { tipo: Particula; cor: string }[];
}

const SOMBRA = 'drop-shadow-[0_1px_1px_rgba(15,23,42,.35)]';
const BADGE = `absolute -right-1.5 -top-1.5 h-[18px] w-[18px] ${SOMBRA}`;

// ── cantos ─────────────────────────────────────────────────────────────────
const NeveNoCanto = (
  <svg viewBox="0 0 40 18" className="h-full w-full">
    <path
      d="M2 9 C2 4.5, 5.5 1.5, 11 1.6 C16 1.7, 19 0.8, 24 1.2 C29 1.6, 33 2.4, 35 4.6 C36.5 6.4, 35 8, 32.5 7.8 C30.5 7.6, 29.5 8.6, 28.6 10.2 C27.8 11.6, 26 11.6, 25.6 10 C25.2 8.6, 23.6 8.2, 21.6 8.6 C19 9.2, 17.6 9.6, 16.4 11.4 C15.6 13.6, 14.6 15.6, 12.8 15.6 C11 15.6, 10.8 13.6, 10.8 12 C10.8 10.6, 9.6 10, 8 10.4 C6.4 10.8, 5.6 12.2, 4.2 12.2 C2.6 12.2, 2 11, 2 9 Z"
      fill="#ffffff" stroke="#cbd5e1" strokeWidth={0.6} />
    <path d="M6 5.2 C9 3.6, 14 3.4, 18 3.6" stroke="#e0f2fe" strokeWidth={1.2} strokeLinecap="round" fill="none" />
    <circle cx={30} cy={4.4} r={0.9} fill="#e0f2fe" />
  </svg>
);

const Coracao = ({ cor }: { cor: string }) => (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <path d="M10 17.5 C4 13, 1.5 9.8, 1.5 6.6 C1.5 4, 3.5 2.2, 5.9 2.2 C7.6 2.2, 9 3.1, 10 4.6 C11 3.1, 12.4 2.2, 14.1 2.2 C16.5 2.2, 18.5 4, 18.5 6.6 C18.5 9.8, 16 13, 10 17.5 Z" fill={cor} stroke="#fff" strokeWidth={1.2} />
  </svg>
);

const Flor = (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    {[0, 72, 144, 216, 288].map((r) => (
      <ellipse key={r} cx={10} cy={5.2} rx={3.4} ry={4.4} fill="#f9a8d4" stroke="#fff" strokeWidth={0.8} transform={`rotate(${r} 10 10)`} />
    ))}
    <circle cx={10} cy={10} r={2.8} fill="#fbbf24" stroke="#fff" strokeWidth={0.8} />
  </svg>
);

const Cruz = (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <path d="M8.2 1.5 H11.8 V6.5 H16.5 V10 H11.8 V18.5 H8.2 V10 H3.5 V6.5 H8.2 Z" fill="#e8c768" stroke="#fff" strokeWidth={1} strokeLinejoin="round" />
  </svg>
);

const Gravata = (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <path d="M7 1.5 H13 L11.6 5 H8.4 Z" fill="#1d4ed8" stroke="#fff" strokeWidth={0.9} strokeLinejoin="round" />
    <path d="M8.4 5 H11.6 L14 15 L10 18.5 L6 15 Z" fill="#2563eb" stroke="#fff" strokeWidth={0.9} strokeLinejoin="round" />
    <path d="M7.4 9.5 L12.8 8 M6.8 13 L13.4 11.2" stroke="#93c5fd" strokeWidth={0.9} />
  </svg>
);

const Balao = (
  <svg viewBox="0 0 20 22" className="h-full w-full">
    <path d="M10 1.5 C14.5 1.5, 17 4.8, 17 8.4 C17 12.5, 13.5 15.5, 10 15.8 C6.5 15.5, 3 12.5, 3 8.4 C3 4.8, 5.5 1.5, 10 1.5 Z" fill="#ef4444" stroke="#fff" strokeWidth={1} />
    <path d="M9 15.8 L11 15.8 L10 17.2 Z" fill="#ef4444" />
    <path d="M10 17.2 C9 18.6, 11 19.6, 10 21" stroke="#fff" strokeWidth={0.8} fill="none" />
    <path d="M6.6 6.4 C7.2 4.8, 8.4 4, 9.6 3.8" stroke="#fecaca" strokeWidth={1.1} strokeLinecap="round" fill="none" />
  </svg>
);

const Cajado = (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <path d="M8 19 V7 C8 2.5, 15.5 2.5, 15.5 7 C15.5 9.2, 13.6 9.8, 12.6 8.8" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" fill="none" />
    <path d="M8 19 V7 C8 2.5, 15.5 2.5, 15.5 7 C15.5 9.2, 13.6 9.8, 12.6 8.8" stroke="#c99a2e" strokeWidth={1.8} strokeLinecap="round" fill="none" />
  </svg>
);

const Biblia = (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <rect x={3.5} y={2} width={13} height={16} rx={1.6} fill="#7c2d12" stroke="#fff" strokeWidth={1} />
    <path d="M10 5.2 V12.6 M7.4 7.6 H12.6" stroke="#e8c768" strokeWidth={1.3} strokeLinecap="round" />
    <path d="M5.5 2.2 V17.8" stroke="#e8c768" strokeWidth={0.7} opacity={0.8} />
  </svg>
);

const Estrelinha = ({ cor }: { cor: string }) => (
  <svg viewBox="0 0 20 20" className="h-full w-full">
    <path d="M10 1.5 L12.3 7.2 L18.5 7.6 L13.7 11.5 L15.3 17.6 L10 14.2 L4.7 17.6 L6.3 11.5 L1.5 7.6 L7.7 7.2 Z" fill={cor} stroke="#fff" strokeWidth={0.9} strokeLinejoin="round" />
  </svg>
);

const OURO = '#e8c768';

const ENFEITES: Record<TemaComemorativoId, Enfeite> = {
  ano_novo: {
    canto: <Estrelinha cor={OURO} />, cantoCls: BADGE,
    queda: [{ tipo: 'confete', cor: OURO }, { tipo: 'brilho', cor: '#fff7d6' }, { tipo: 'confete', cor: '#f5f5f5' }],
  },
  pascoa: {
    canto: Cruz, cantoCls: BADGE,
    queda: [{ tipo: 'brilho', cor: OURO }, { tipo: 'bolinha', cor: '#fff7d6' }],
  },
  dia_das_maes: {
    canto: Flor, cantoCls: BADGE,
    queda: [{ tipo: 'petala', cor: '#f9a8d4' }, { tipo: 'petala', cor: '#fbcfe8' }, { tipo: 'bolinha', cor: '#fff' }],
  },
  dia_dos_namorados: {
    canto: <Coracao cor="#e11d48" />, cantoCls: BADGE,
    queda: [{ tipo: 'coracao', cor: '#fb7185' }, { tipo: 'coracao', cor: '#f43f5e' }, { tipo: 'bolinha', cor: '#fecdd3' }],
  },
  dia_do_pastor: {
    canto: Cajado, cantoCls: BADGE,
    queda: [{ tipo: 'brilho', cor: OURO }, { tipo: 'bolinha', cor: '#fff7d6' }],
  },
  dia_dos_pais: {
    canto: Gravata, cantoCls: BADGE,
    queda: [{ tipo: 'estrela', cor: '#93c5fd' }, { tipo: 'bolinha', cor: '#dbeafe' }, { tipo: 'estrela', cor: '#60a5fa' }],
  },
  dia_das_criancas: {
    canto: Balao, cantoCls: `absolute -right-2 -top-2.5 h-[22px] w-[20px] ${SOMBRA}`,
    queda: [{ tipo: 'confete', cor: '#facc15' }, { tipo: 'confete', cor: '#22c55e' }, { tipo: 'confete', cor: '#38bdf8' }, { tipo: 'confete', cor: '#f472b6' }],
  },
  dia_da_biblia: {
    canto: Biblia, cantoCls: BADGE,
    queda: [{ tipo: 'brilho', cor: OURO }, { tipo: 'bolinha', cor: '#fff7d6' }],
  },
  natal: {
    canto: NeveNoCanto, cantoCls: `absolute -left-1 -top-[5px] w-[34px] ${SOMBRA}`,
    // só flocos brancos
    queda: [{ tipo: 'floco', cor: '#ffffff' }],
  },
};

// ── partículas ─────────────────────────────────────────────────────────────
function Desenho({ tipo, cor }: { tipo: Particula; cor: string }) {
  switch (tipo) {
    case 'bolinha':
      return <span className="block h-full w-full rounded-full" style={{ background: cor, boxShadow: `0 0 3px ${cor}` }} />;
    case 'floco':
      return <svg viewBox="0 0 10 10" className="h-full w-full"><path d="M5 0.5 V9.5 M1.1 2.75 L8.9 7.25 M1.1 7.25 L8.9 2.75" stroke={cor} strokeWidth={1.1} strokeLinecap="round" /></svg>;
    case 'coracao':
      return <svg viewBox="0 0 20 20" className="h-full w-full"><path d="M10 17.5 C4 13, 1.5 9.8, 1.5 6.6 C1.5 4, 3.5 2.2, 5.9 2.2 C7.6 2.2, 9 3.1, 10 4.6 C11 3.1, 12.4 2.2, 14.1 2.2 C16.5 2.2, 18.5 4, 18.5 6.6 C18.5 9.8, 16 13, 10 17.5 Z" fill={cor} /></svg>;
    case 'petala':
      return <svg viewBox="0 0 10 10" className="h-full w-full"><path d="M5 0.5 C8.5 2.5, 8.5 7.5, 5 9.5 C1.5 7.5, 1.5 2.5, 5 0.5 Z" fill={cor} /></svg>;
    case 'estrela':
      return <svg viewBox="0 0 20 20" className="h-full w-full"><path d="M10 1.5 L12.3 7.2 L18.5 7.6 L13.7 11.5 L15.3 17.6 L10 14.2 L4.7 17.6 L6.3 11.5 L1.5 7.6 L7.7 7.2 Z" fill={cor} /></svg>;
    case 'confete':
      return <span className="block h-full w-[55%] rounded-[1px]" style={{ background: cor }} />;
    case 'brilho':
      return <svg viewBox="0 0 10 10" className="h-full w-full"><path d="M5 0.5 L6 4 L9.5 5 L6 6 L5 9.5 L4 6 L0.5 5 L4 4 Z" fill={cor} /></svg>;
  }
}

/** Posições e tempos fixos (sem sorteio): o enfeite é igual em toda recarga. */
const QUEDAS = [
  { x: 12, d: 0, t: 3.2, s: 3 },
  { x: 70, d: 0.8, t: 3.8, s: 7 },
  { x: 38, d: 1.6, t: 2.9, s: 2.5 },
  { x: 85, d: 2.2, t: 3.5, s: 3 },
  { x: 22, d: 2.9, t: 4.2, s: 6 },
  { x: 55, d: 0.4, t: 3.4, s: 2.5 },
  { x: 92, d: 1.2, t: 4.6, s: 5 },
  { x: 5, d: 3.4, t: 3.6, s: 3 },
  { x: 48, d: 2.6, t: 3.9, s: 4 },
];

/** Partículas caindo por cima do quadrado da logo (o pai: relative + overflow-hidden). */
export function QuedaNaLogo({ tema }: { tema: TemaComemorativoId }) {
  const parado = usePrefereMenosMovimento();
  const { queda } = ENFEITES[tema];
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden>
      <style>{`
        @keyframes queda-logo {
          0% { transform: translate(0, -8px) rotate(0deg); opacity: 0; }
          15% { opacity: 1; }
          50% { transform: translate(3px, 20px) rotate(90deg); }
          85% { opacity: .9; }
          100% { transform: translate(-2px, 50px) rotate(180deg); opacity: 0; }
        }
      `}</style>
      {QUEDAS.map((q, i) => {
        const p = queda[i % queda.length];
        // partícula com desenho (não bolinha) fica um pouco maior para ser vista
        const tam = p.tipo === 'bolinha' ? q.s : Math.max(q.s, 5);
        return (
          <span key={i} className="absolute"
            style={{
              left: `${q.x}%`, top: parado ? `${(i * 31) % 80}%` : 0, width: tam, height: tam,
              opacity: parado ? 0.75 : 0,
              animation: parado ? undefined : `queda-logo ${q.t}s linear ${q.d}s infinite`,
            }}>
            <Desenho tipo={p.tipo} cor={p.cor} />
          </span>
        );
      })}
    </span>
  );
}

/** Enfeite do canto (fora do quadrado, no wrapper relative dele). */
export function CantoDaLogo({ tema }: { tema: TemaComemorativoId }) {
  const e = ENFEITES[tema];
  return <span className={`pointer-events-none ${e.cantoCls}`} aria-hidden>{e.canto}</span>;
}
