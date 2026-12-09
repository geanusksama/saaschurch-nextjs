/**
 * Tema de Natal da home pública (Configurações → Datas comemorativas).
 *
 * No lugar dos símbolos bíblicos flutuantes, a história do nascimento em
 * relances, no mesmo traço fino deles. Quatro atos de ~9 s que se emendam e
 * recomeçam sem parar (ciclo de 36 s):
 *   1. a estrela de Belém — "Vimos a sua estrela no oriente" (Mt 2:2)
 *   2. os anjos anunciando — "Glória a Deus nas alturas" (Lc 2:14)
 *   3. os pastores com as ovelhas — "Havia pastores no campo" (Lc 2:8)
 *   4. o presépio: Maria, José e o menino na manjedoura — "Hoje vos nasceu o
 *      Salvador" (Lc 2:11)
 * Cada ato aparece devagar, fica alguns segundos flutuando e some. Com
 * "reduzir movimento" ligado no aparelho, fica só o presépio, parado.
 */
import type { ReactNode } from 'react';
import { usePrefereMenosMovimento } from '../../lib/useTemasComemorativos';

const TRACO = { stroke: 'currentColor', fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

// ── figuras (viewBox 0 0 100 100, traço fino como os símbolos da home) ─────

function Estrela() {
  return (
    <g {...TRACO} strokeWidth={1.6}>
      <path d="M50 4 L53.5 40 L86 44 L53.5 48 L50 96 L46.5 48 L14 44 L46.5 40 Z" />
      <path d="M50 44 L63 31 M50 44 L37 31 M50 44 L61 57 M50 44 L39 57" strokeWidth={1.2} />
      <circle cx={50} cy={44} r={3.2} />
      <path d="M50 58 L50 96" strokeWidth={0.8} opacity={0.7} />
    </g>
  );
}

function Brilho() {
  return <path {...TRACO} strokeWidth={2} d="M50 30 L50 70 M30 50 L70 50 M42 42 L58 58 M58 42 L42 58" />;
}

function AnjoTrombeta() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <ellipse cx={38} cy={13} rx={8} ry={2.4} />
      <circle cx={38} cy={24} r={6} />
      <path d="M32 31 C28 50, 24 70, 19 90 L57 90 C53 70, 49 50, 45 31" />
      <path d="M36 40 C20 30, 7 35, 4 50 C12 46, 18 48, 22 52 C14 55, 10 61, 10 68 C20 61, 28 58, 33 56" />
      <path d="M42 40 C49 36, 55 30, 60 24" />
      <path d="M44 25 L78 17 M78 17 L89 9 L91 25 Z" />
      <path d="M94 11 C97 15, 97 19, 94 23" strokeWidth={1.2} />
      <path d="M37 50 L34 88 M44 52 L47 88" strokeWidth={1.2} />
    </g>
  );
}

function AnjoLouvor() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <ellipse cx={50} cy={11} rx={8} ry={2.4} />
      <circle cx={50} cy={22} r={6} />
      <path d="M44 29 C40 50, 36 70, 31 90 L69 90 C64 70, 60 50, 56 29" />
      <path d="M45 37 C30 25, 13 27, 6 42 C14 40, 21 42, 25 46 C17 50, 13 56, 13 63 C23 56, 33 54, 41 50" />
      <path d="M55 37 C70 25, 87 27, 94 42 C86 40, 79 42, 75 46 C83 50, 87 56, 87 63 C77 56, 67 54, 59 50" />
      <path d="M46 35 L36 18 M54 35 L64 18" />
      <path d="M47 50 L44 88 M53 50 L56 88" strokeWidth={1.2} />
    </g>
  );
}

function Pastor() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <path d="M33 30 C31 17, 39 10, 47 11 C54 12, 58 19, 56 27" />
      <circle cx={46} cy={24} r={6.5} />
      <path d="M41 30 C43 35, 48 36, 51 31" strokeWidth={1.3} />
      <path d="M37 32 C31 50, 29 70, 28 91 L60 91 C60 70, 58 50, 53 32" />
      <path d="M33 59 L58 59" />
      <path d="M53 44 L71 50" />
      <path d="M72 92 L72 22 C72 11, 85 11, 85 21 C85 27, 80 28, 78 25" />
      <path d="M40 62 L38 89 M49 62 L50 89" strokeWidth={1.2} />
    </g>
  );
}

function Ovelha() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <path d="M26 66 C18 66, 13 59, 16 52 C11 47, 14 39, 22 39 C23 31, 31 26, 39 28 C42 21, 51 19, 57 24 C64 21, 71 26, 69 33 C76 33, 80 40, 76 46 C80 51, 76 59, 69 58 C68 65, 60 68, 54 64 C48 69, 38 69, 34 64 C31 67, 28 67, 26 66 Z" />
      <path d="M74 42 C80 37, 91 41, 91 49 C91 55, 85 58, 80 55" />
      <path d="M79 41 L75 34" />
      <circle cx={85} cy={46} r={0.9} fill="currentColor" />
      <path d="M28 66 L28 81 M38 68 L38 83 M56 66 L56 82 M66 61 L66 79" />
    </g>
  );
}

function Maria() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <path d="M30 32 C29 17, 41 10, 50 13 C57 16, 60 23, 57 31 C61 45, 64 61, 72 80 L22 80 C24 62, 27 46, 30 32" />
      <path d="M44 20 C49 20, 53 24, 53 29 C53 33, 49 35, 45 34" />
      <path d="M50 46 L59 38 L61 48" />
      <path d="M36 44 C35 56, 36 68, 38 79" strokeWidth={1.2} />
      <path d="M16 82 L78 82" strokeWidth={1.2} />
    </g>
  );
}

function Jose() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <path d="M47 23 C46 12, 63 10, 66 21 L68 31" />
      <circle cx={57} cy={23} r={6.5} />
      <path d="M51 29 C52 37, 61 38, 63 29" />
      <path d="M49 33 C45 50, 43 70, 41 91 L71 91 C69 70, 67 50, 63 33" />
      <path d="M49 46 L31 41" />
      <path d="M30 93 L30 12 C30 8, 26 7, 25 10" />
      <path d="M56 42 L55 89 M63 45 L65 89" strokeWidth={1.2} />
    </g>
  );
}

function Manjedoura() {
  return (
    <g {...TRACO} strokeWidth={1.8}>
      <path d="M38 26 L38 21 M28 30 L24 26 M48 30 L52 26 M24 40 L19 39" strokeWidth={1.3} />
      <circle cx={38} cy={43} r={10.5} strokeWidth={1} strokeDasharray="2 2.5" />
      <circle cx={38} cy={43} r={6} />
      <path d="M43 39 C51 37, 61 38, 69 42 C73 45, 71 51, 64 52 C55 54, 47 53, 42 50" />
      <path d="M50 38 L52 52 M59 38 L61 52" strokeWidth={1.2} />
      <path d="M16 53 L84 53 L75 67 L25 67 Z" />
      <path d="M22 53 L18 45 M30 53 L28 44 M70 53 L73 44 M78 53 L83 46" strokeWidth={1.2} />
      <path d="M22 60 L36 92 M36 60 L22 92 M64 60 L78 92 M78 60 L64 92" />
    </g>
  );
}

function Estabulo() {
  return (
    <g {...TRACO} strokeWidth={1.6}>
      <path d="M6 42 L50 12 L94 42" />
      <path d="M12 40 L88 40" />
      <path d="M16 38 L16 94 M84 38 L84 94" />
      <path d="M50 12 L50 40 M30 26 L30 40 M70 26 L70 40" strokeWidth={1.1} />
      <path d="M4 95 L96 95" strokeWidth={1.1} />
    </g>
  );
}

// ── montagem ────────────────────────────────────────────────────────────────

interface Peca { el: ReactNode; x: number; y: number; w: number; cor: string; espelha?: boolean; flut?: number }

function Figura({ p }: { p: Peca }) {
  return (
    <div className="absolute" style={{ left: p.x, top: p.y, width: p.w, height: p.w, color: p.cor, animation: `natal-flutua ${p.flut ?? 7}s ease-in-out infinite` }}>
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" style={p.espelha ? { transform: 'scaleX(-1)' } : undefined}>{p.el}</svg>
    </div>
  );
}

const OURO = '#e8c768';
const CEU = '#bfdbfe';
const BRANCO = '#f1f5f9';
const TERRA = '#f2b36b';
const ROSA = '#f9a8d4';

interface Ato { pos: React.CSSProperties; w: number; h: number; pecas: Peca[]; texto?: { t: string; ref: string; x: number; y: number; cor: string } }

const ATOS: Ato[] = [
  {
    pos: { top: '9%', left: '36%' }, w: 260, h: 240,
    pecas: [
      { el: <Estrela />, x: 50, y: 10, w: 170, cor: OURO, flut: 9 },
      { el: <Brilho />, x: 10, y: 30, w: 30, cor: OURO, flut: 5 },
      { el: <Brilho />, x: 215, y: 120, w: 24, cor: OURO, flut: 6 },
      { el: <Brilho />, x: 30, y: 180, w: 20, cor: CEU, flut: 4 },
    ],
    texto: { t: 'Vimos a sua estrela no oriente', ref: 'Mateus 2:2', x: 0, y: 200, cor: OURO },
  },
  {
    pos: { top: '7%', left: '4%' }, w: 370, h: 250,
    pecas: [
      { el: <AnjoTrombeta />, x: 0, y: 30, w: 150, cor: CEU },
      { el: <AnjoLouvor />, x: 150, y: 0, w: 140, cor: BRANCO, flut: 8 },
      { el: <AnjoTrombeta />, x: 270, y: 50, w: 90, cor: CEU, espelha: true, flut: 6 },
    ],
    texto: { t: 'Glória a Deus nas alturas', ref: 'Lucas 2:14', x: 30, y: 215, cor: CEU },
  },
  {
    pos: { bottom: '8%', left: '5%' }, w: 400, h: 200,
    pecas: [
      { el: <Pastor />, x: 0, y: 0, w: 160, cor: TERRA, flut: 9 },
      { el: <Ovelha />, x: 150, y: 80, w: 100, cor: BRANCO },
      { el: <Ovelha />, x: 245, y: 95, w: 80, cor: BRANCO, espelha: true, flut: 6 },
      { el: <Pastor />, x: 290, y: 20, w: 110, cor: TERRA, espelha: true, flut: 8 },
    ],
    texto: { t: 'Havia pastores no campo', ref: 'Lucas 2:8', x: 20, y: -34, cor: TERRA },
  },
  {
    pos: { bottom: '3%', right: '7%' }, w: 420, h: 350,
    pecas: [
      { el: <Estrela />, x: 10, y: 30, w: 60, cor: OURO, flut: 9 },
      { el: <Estabulo />, x: 60, y: 20, w: 300, cor: OURO, flut: 12 },
      { el: <Maria />, x: 95, y: 190, w: 110, cor: ROSA, flut: 9 },
      { el: <Manjedoura />, x: 165, y: 205, w: 100, cor: OURO, flut: 10 },
      { el: <Jose />, x: 240, y: 180, w: 115, cor: TERRA, flut: 9 },
    ],
    texto: { t: 'Hoje vos nasceu o Salvador', ref: 'Lucas 2:11', x: 95, y: 318, cor: OURO },
  },
];

const CICLO = 36; // segundos; cada ato ocupa 1/4 e se emenda no próximo

export function NatalCena({ isDark }: { isDark: boolean }) {
  const parado = usePrefereMenosMovimento();
  const pico = isDark ? 0.34 : 0.26;
  const atos = parado ? [ATOS[3]] : ATOS;

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden>
      <style>{`
        @keyframes natal-ato {
          0% { opacity: 0; } 6% { opacity: var(--pico); } 22% { opacity: var(--pico); } 28% { opacity: 0; } 100% { opacity: 0; }
        }
        @keyframes natal-flutua {
          0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); }
        }
        @keyframes natal-cintila {
          0%, 100% { opacity: .15; transform: scale(.8); } 50% { opacity: .9; transform: scale(1.15); }
        }
      `}</style>

      {/* céu: estrelinhas cintilando o tempo todo */}
      {!parado && Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="absolute rounded-full"
          style={{
            left: `${(i * 37 + 11) % 96}%`, top: `${(i * 23 + 7) % 60}%`,
            width: i % 3 ? 2 : 3, height: i % 3 ? 2 : 3,
            background: isDark ? '#fef3c7' : '#d4af37',
            opacity: 0.2, animation: `natal-cintila ${3 + (i % 4)}s ease-in-out ${i * 0.7}s infinite`,
          }} />
      ))}

      {atos.map((a, i) => (
        <div key={i} className="absolute"
          style={{
            ...a.pos, width: a.w, height: a.h,
            ['--pico' as string]: pico,
            ...(parado
              ? { opacity: pico }
              : { opacity: 0, animation: `natal-ato ${CICLO}s ease-in-out ${(i * CICLO) / 4}s infinite` }),
          }}>
          <div className="relative h-full w-full origin-center scale-[.62] sm:scale-75 lg:scale-[.85] xl:scale-100">
            {a.pecas.map((p, j) => <Figura key={j} p={p} />)}
            {a.texto && (
              <p className="absolute hidden whitespace-nowrap font-serif italic tracking-wide sm:block"
                style={{ left: a.texto.x, top: a.texto.y, color: a.texto.cor, fontSize: 20 }}>
                {a.texto.t}
                <span className="ml-2 font-sans text-[13px] not-italic tracking-normal opacity-80">{a.texto.ref}</span>
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
