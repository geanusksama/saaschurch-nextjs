import { Download, Loader2, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Permissao } from '../../../lib/permissoes/Permissao';

const ZOOM_MIN = 1;
const ZOOM_MAX = 6;

/** A foto do jeito que está na tela: sem giro sai o arquivo original. */
async function fotoParaBaixar(url: string, giro: number): Promise<Blob> {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Não foi possível baixar a foto.');
  const original = await r.blob();
  if (giro === 0) return original;
  const img = await createImageBitmap(original);
  const deitada = giro % 180 !== 0;
  const tela = document.createElement('canvas');
  tela.width = deitada ? img.height : img.width;
  tela.height = deitada ? img.width : img.height;
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error('Não foi possível girar a foto.');
  // JPEG não tem transparência: sem fundo, ela sairia preta.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.translate(tela.width / 2, tela.height / 2);
  ctx.rotate((giro * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return new Promise((pronto, falha) => tela.toBlob((b) => (b ? pronto(b) : falha(new Error('Não foi possível girar a foto.'))), 'image/jpeg', 0.95));
}

/** Foto em tela cheia: aproximar, arrastar, girar e baixar. Girar não muda o cadastro. */
export function VisualizadorFoto({ url, nome, onClose }: { url: string; nome: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(ZOOM_MIN);
  const [giro, setGiro] = useState(0);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState('');
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const fechar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    fechar.current?.focus();
    return () => anterior?.focus?.();
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onClose]);

  const aproximar = (novo: number) => {
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novo));
    setZoom(z);
    if (z === ZOOM_MIN) setPos({ x: 0, y: 0 });
  };
  const girar = (graus: number) => { setGiro(giro + graus); setPos({ x: 0, y: 0 }); };
  const mover = (e: PointerEvent) => {
    if (arrasto.current) setPos({ x: e.clientX - arrasto.current.x, y: e.clientY - arrasto.current.y });
  };

  const baixar = async () => {
    setBaixando(true);
    setErro('');
    try {
      const blob = await fotoParaBaixar(url, ((giro % 360) + 360) % 360);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      const extensao = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      link.download = `${nome.trim().replace(/[\\/:*?"<>|]+/g, '') || 'foto'}.${extensao}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível baixar a foto.');
    } finally {
      setBaixando(false);
    }
  };

  const classe = 'grid h-11 w-11 flex-none place-items-center rounded-full text-white hover:bg-white/20 disabled:opacity-40';
  const botao = (rotulo: string, icone: ReactNode, acao: () => void, desligado = false) => (
    <button type="button" title={rotulo} aria-label={rotulo} onClick={acao} disabled={desligado} className={classe}>{icone}</button>
  );

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Foto de ${nome}`} className="fixed inset-0 z-[80] flex flex-col" style={{ background: 'rgba(2,6,23,.92)' }}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <span className="min-w-0 truncate text-[15px] font-semibold">{nome}</span>
        <button ref={fechar} type="button" title="Fechar" aria-label="Fechar" onClick={onClose} className={classe}><X className="h-5 w-5" /></button>
      </div>
      <div
        className="flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden"
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        onWheel={(e) => aproximar(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`Foto de ${nome}`}
          draggable={false}
          onDoubleClick={() => aproximar(zoom > ZOOM_MIN ? ZOOM_MIN : 2.5)}
          onPointerDown={(e) => {
            if (zoom === ZOOM_MIN) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            arrasto.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
          }}
          onPointerMove={mover}
          onPointerUp={() => { arrasto.current = null; }}
          onPointerCancel={() => { arrasto.current = null; }}
          className={`select-none rounded-lg object-contain ${zoom > ZOOM_MIN ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
          // Quadrado do menor lado: girada, a foto continua cabendo na tela.
          style={{ width: 'min(92vw, 72vh)', height: 'min(92vw, 72vh)', transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom}) rotate(${giro}deg)` }}
        />
      </div>
      {erro && <p role="alert" className="px-4 pb-1 text-center text-sm text-white">{erro}</p>}
      <div className="flex items-center justify-center gap-1.5 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
        {botao('Afastar', <ZoomOut className="h-5 w-5" />, () => aproximar(zoom / 1.4), zoom === ZOOM_MIN)}
        <span className="w-14 text-center text-sm tabular-nums text-white">{Math.round(zoom * 100)}%</span>
        {botao('Aproximar', <ZoomIn className="h-5 w-5" />, () => aproximar(zoom * 1.4), zoom === ZOOM_MAX)}
        {botao('Girar para a esquerda', <RotateCcw className="h-5 w-5" />, () => girar(-90))}
        {botao('Girar para a direita', <RotateCw className="h-5 w-5" />, () => girar(90))}
        <Permissao chave="members.members.baixar_foto" rotulo="Baixar foto do membro — Members" herda="members.view">
          <button type="button" title="Baixar foto" aria-label="Baixar foto" onClick={() => void baixar()} disabled={baixando} className={classe}>
            {baixando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
          </button>
        </Permissao>
      </div>
    </div>,
    document.body,
  );
}
