import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { FOTO_MAX_MM, FOTO_MIN_MM, FOTO_PADRAO_MM, FOTO_RAZAO, ajustarFotos } from '../../lib/impressao/fichaMembro';

/**
 * Alças da foto. A foto fica presa no canto superior esquerdo, então só há
 * alça nos lados para onde ela pode crescer. `dx`/`dy`: quanto da largura cada
 * milímetro arrastado vale — todas mudam largura e altura juntas.
 */
const DIAGONAL = 1 + FOTO_RAZAO * FOTO_RAZAO;
const ALCAS = [
  { id: 'direita', classe: 'left-full top-1/2 cursor-ew-resize', dx: 1, dy: 0 },
  { id: 'baixo', classe: 'left-1/2 top-full cursor-ns-resize', dx: 0, dy: 1 / FOTO_RAZAO },
  { id: 'canto superior', classe: 'left-full top-0 cursor-ew-resize', dx: 1, dy: 0 },
  { id: 'canto esquerdo', classe: 'left-0 top-full cursor-ns-resize', dx: 0, dy: 1 / FOTO_RAZAO },
  { id: 'diagonal', classe: 'left-full top-full cursor-nwse-resize', dx: 1 / DIAGONAL, dy: FOTO_RAZAO / DIAGONAL },
] as const;

const PX_POR_MM = 96 / 25.4;
const ALTURA_A4 = 1123;

/** Folha A4 reduzida, com a foto redimensionável pelas alças ou pela barra. */
export function PreviaFicha({ html, comFoto, largura, onLargura }: {
  html: string;
  comFoto: boolean;
  /** Largura escolhida para a foto, em mm. */
  largura: number;
  onLargura: (mm: number) => void;
}) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const folha = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ x: number; y: number; largura: number; dx: number; dy: number } | null>(null);
  // O que coube NESTA ficha: pode ser menos que o escolhido.
  const [aplicada, setAplicada] = useState(largura);
  const [altura, setAltura] = useState(ALTURA_A4);

  const aplicar = (mm: number) => {
    const doc = quadro.current?.contentDocument;
    if (!doc?.body) return mm;
    const [coube = mm] = ajustarFotos(doc, mm);
    setAplicada(coube);
    setAltura(Math.max(ALTURA_A4, Math.ceil(doc.body.getBoundingClientRect().height)));
    return coube;
  };
  const escolher = (mm: number) => onLargura(aplicar(Math.min(FOTO_MAX_MM, Math.max(FOTO_MIN_MM, mm))));

  const pegar = (e: PointerEvent<HTMLSpanElement>, dx: number, dy: number) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { x: e.clientX, y: e.clientY, largura: aplicada, dx, dy };
  };
  const arrastar = (e: PointerEvent<HTMLSpanElement>) => {
    const a = arrasto.current;
    const el = folha.current;
    if (!a || !el) return;
    const mmPorPx = el.offsetWidth / el.getBoundingClientRect().width / PX_POR_MM;
    escolher(a.largura + ((e.clientX - a.x) * a.dx + (e.clientY - a.y) * a.dy) * mmPorPx);
  };
  const soltar = () => { arrasto.current = null; };
  const teclas = (e: KeyboardEvent) => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    escolher(aplicada + passo);
  };

  return (
    <>
      {comFoto && (
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <label className="flex min-w-0 flex-1 items-center gap-2">
            <span className="whitespace-nowrap">Tamanho da foto</span>
            <input type="range" min={FOTO_MIN_MM} max={FOTO_MAX_MM} step={1} value={Math.round(aplicada)} onChange={(e) => escolher(Number(e.target.value))} className="min-w-0 flex-1 accent-slate-900 dark:accent-white" />
          </label>
          <span className="tabular-nums">{Math.round(aplicada)} × {Math.round(aplicada * FOTO_RAZAO)} mm</span>
          <button type="button" disabled={Math.round(aplicada) === FOTO_PADRAO_MM} onClick={() => escolher(FOTO_PADRAO_MM)} className="font-semibold text-slate-900 hover:underline disabled:opacity-40 dark:text-white">Normal</button>
        </div>
      )}
      {/* A4 = 794 x 1123 px, reduzida para caber no modal. */}
      <div className="h-[449px] w-[318px] flex-none overflow-y-auto overflow-x-hidden bg-white shadow-md [--escala:.4] md:h-[674px] md:w-[476px] md:[--escala:.6]">
        <div className="overflow-hidden" style={{ height: `calc(${altura}px * var(--escala))` }}>
          <div ref={folha} className="relative w-[794px] origin-top-left" style={{ height: altura, transform: 'scale(var(--escala))' }}>
            {/* allow-same-origin só para medir e ajustar a foto: sem allow-scripts, nada roda ali dentro. */}
            <iframe ref={quadro} title="Prévia da ficha" sandbox="allow-same-origin" srcDoc={html} onLoad={() => aplicar(largura)} className="pointer-events-none block w-[794px] border-0" style={{ height: altura }} />
            {comFoto && (
              <div
                role="slider"
                tabIndex={0}
                aria-label="Tamanho da foto"
                aria-valuemin={FOTO_MIN_MM}
                aria-valuemax={FOTO_MAX_MM}
                aria-valuenow={Math.round(aplicada)}
                onKeyDown={teclas}
                className="absolute outline-2 outline-dashed outline-sky-600"
                style={{ left: '12.5mm', top: '12.5mm', width: `${aplicada}mm`, height: `${aplicada * FOTO_RAZAO}mm` }}
              >
                {ALCAS.map((a) => (
                  <span
                    key={a.id}
                    title="Arraste para mudar o tamanho da foto"
                    onPointerDown={(e) => pegar(e, a.dx, a.dy)}
                    onPointerMove={arrastar}
                    onPointerUp={soltar}
                    onPointerCancel={soltar}
                    className={`absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center ${a.classe}`}
                  >
                    {/* Cor fixa: o tema repinta as bordas e a alça sumia sobre a foto. */}
                    <span className="h-5 w-5 rounded-[4px]" style={{ background: '#0284c7', border: '3px solid #fff', boxShadow: '0 0 0 2px #0284c7' }} />
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
