'use client'

import {
  useState, useRef, useEffect, useCallback,
  KeyboardEvent, ChangeEvent,
} from 'react'
import {
  MessageSquare, Search, Send, Paperclip, MoreVertical,
  CheckCheck, Check, Clock, X, Plus, RefreshCw,
  Image as ImageIcon, Video, FileText, Mic, StopCircle,
  ChevronDown, Loader2, Volume2, Download, Trash2, Smartphone,
  ImageOff, Smile, Reply, Forward, Star, Tag, Archive,
  BellOff, ChevronRight, CheckSquare, Square, AlertTriangle, Bot, UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { useWhatsAppConversations } from '@/hooks/useWhatsAppConversations'
import { useWhatsAppMessages } from '@/hooks/useWhatsAppMessages'
import { useWhatsAppInstances } from '@/hooks/useWhatsAppInstances'
import type { WhatsAppConversation, WhatsAppMessage } from '@/types/whatsapp'
import { Permissao, usePode } from '../../../lib/permissoes/Permissao';
import { definirPermissao } from '../../../lib/permissoes/definir';
import RelatoriosAtendimento from './RelatoriosAtendimento';
import { origemDaConversa, type OrigemConversa } from '@/lib/whatsapp/origemConversa';

const PERM_FILTRO_NUMERO = definirPermissao({ chave: 'whatsapp_inbox.whats_app_inbox.filtro_numero', rotulo: 'Filtro por número (Z-API / Oficial) — Whats App Inbox', herda: 'whatsapp_inbox.view' })
const PERM_PASSAR_AGENTE = definirPermissao({ chave: 'whatsapp_inbox.whats_app_inbox.passar_para_agente', rotulo: 'Passar conversa para agente de IA — Whats App Inbox', herda: 'whatsapp_inbox.view' })

// ── helpers ───────────────────────────────────────────────────────────────────

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']

function formatTime(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function StatusIcon({ status, outbound }: { status: string; outbound?: boolean }) {
  const dim = outbound ? 'text-blue-200' : 'text-slate-400'
  if (status === 'read')      return <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
  if (status === 'delivered') return <CheckCheck className={`w-3.5 h-3.5 ${dim}`} />
  if (status === 'sent')      return <Check className={`w-3.5 h-3.5 ${dim}`} />
  if (status === 'failed')    return <X className="w-3.5 h-3.5 text-red-400" />
  return <Clock className={`w-3.5 h-3.5 ${dim} animate-pulse`} />
}

const AVATAR_COLORS = [
  'from-blue-500 to-blue-600', 'from-violet-500 to-purple-600',
  'from-emerald-500 to-teal-600', 'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-600', 'from-cyan-500 to-sky-600',
]
function avatarColor(str: string) {
  let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) & 0xffff
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
function getInitials(name?: string | null, phone?: string) {
  if (name) {
    const words = name.trim().split(/\s+/).filter(w => /[a-zA-ZÀ-ÿ]/i.test(w[0] ?? ''))
    return words.slice(0, 2).map(w => w[0].toUpperCase()).join('') || name[0]?.toUpperCase() || '?'
  }
  return phone ? phone.replace(/\D/g, '').slice(-2) : '?'
}

// ── Audio player with error fallback ─────────────────────────────────────────

function AudioPlayer({ url, isOut }: { url?: string | null; isOut: boolean }) {
  const [err, setErr] = useState(false)
  if (!url) return (
    <div className="flex items-center gap-2 py-1 opacity-60 text-xs">
      <Mic className="w-4 h-4" /> Áudio indisponível
    </div>
  )
  return (
    <div className="flex items-center gap-2 py-1">
      <Mic className="w-4 h-4 flex-shrink-0 opacity-70" />
      {err ? (
        <a href={url} target="_blank" rel="noreferrer"
          className={`text-xs flex items-center gap-1 ${isOut ? 'text-blue-100 hover:text-white' : 'text-blue-600 hover:underline'}`}>
          <Download className="w-3.5 h-3.5" /> Baixar áudio
        </a>
      ) : (
        <audio controls src={url} className="h-8 max-w-full" onError={() => setErr(true)} />
      )}
    </div>
  )
}

// ── Message 3-dot menu ────────────────────────────────────────────────────────

function MsgMenu({ msg, isOut, onReply, onForward, onDelete, onReact }: {
  msg: WhatsAppMessage; isOut: boolean
  onReply: (m: WhatsAppMessage) => void
  onForward: (m: WhatsAppMessage) => void
  onDelete: (id: string) => void
  onReact: (id: string, e: string) => void
}) {
  const [open, setOpen]         = useState(false)
  const [emojiMode, setEmojiMode] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setEmojiMode(false) } }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const handleDownload = () => {
    if (!msg.media_url) return
    const a = document.createElement('a'); a.href = msg.media_url; a.download = msg.content ?? 'arquivo'; a.click()
  }

  return (
    <div ref={ref} className="relative flex-shrink-0 self-start mt-1.5">
      <button
        onClick={e => { e.stopPropagation(); setOpen(v => !v); setEmojiMode(false) }}
        className="p-0.5 text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-400 rounded-full transition-colors"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          className={`absolute ${isOut ? 'right-full mr-1' : 'left-full ml-1'} top-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-30 overflow-hidden`}
          style={{ minWidth: '165px' }}
          onClick={e => e.stopPropagation()}
        >
          {emojiMode ? (
            <div className="flex items-center gap-0.5 px-2 py-2">
              {REACTIONS.map(e => (
                <button key={e} onClick={() => { onReact(msg.id, e); setOpen(false); setEmojiMode(false) }}
                  className="text-lg hover:scale-125 transition-transform px-0.5">{e}</button>
              ))}
              <button onClick={() => setEmojiMode(false)} className="ml-1 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
              <button onClick={() => setEmojiMode(true)}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                <Smile className="w-4 h-4 text-yellow-500" /> Reagir <ChevronRight className="w-3.5 h-3.5 ml-auto text-slate-400" />
              </button>
              <button onClick={() => { onReply(msg); setOpen(false) }}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                <Reply className="w-4 h-4 text-blue-500" /> Responder
              </button>
              <button onClick={() => { onForward(msg); setOpen(false) }}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                <Forward className="w-4 h-4 text-green-500" /> Encaminhar
              </button>
              {msg.media_url && (
                <Permissao chave="whatsapp_inbox.whats_app_inbox.baixar" rotulo="Baixar — Whats App Inbox" herda="whatsapp_inbox.view">
                  <button onClick={() => { handleDownload(); setOpen(false) }}
                    className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                    <Download className="w-4 h-4 text-purple-500" /> Baixar
                  </button>
                </Permissao>
              )}
              <div className="border-t border-slate-100 dark:border-slate-700" />
              <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                <button onClick={() => { onDelete(msg.id); setOpen(false) }}
                  className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20">
                  <Trash2 className="w-4 h-4" /> Excluir
                </button>
              </Permissao>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── MessageBubble ─────────────────────────────────────────────────────────────

function MessageBubble({ msg, onDelete, onReply, onForward, onReact }: {
  msg: WhatsAppMessage
  onDelete: (id: string) => void
  onReply: (msg: WhatsAppMessage) => void
  onForward: (msg: WhatsAppMessage) => void
  onReact: (id: string, emoji: string) => void
}) {
  const [imgError, setImgError] = useState(false)
  const isOut     = msg.direction === 'outbound'
  const isDeleted = msg.status === 'deleted'

  const meta      = (msg.metadata as Record<string, unknown>) ?? {}
  const reactions = meta.reactions as Record<string, number> | undefined
  const replyContent = meta.reply_to_content as string | undefined
  const replySender  = meta.reply_to_sender  as string | undefined

  const bubbleCls = isOut
    ? 'bg-blue-600 text-white rounded-br-none'
    : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-none border border-slate-200 dark:border-slate-600'
  const timeClr = isOut ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'

  return (
    <div className={`flex ${isOut ? 'justify-end' : 'justify-start'} mb-2 px-2`}>
      <div className={`flex flex-col ${isOut ? 'items-end' : 'items-start'} max-w-[72%]`}>
        <div className={`flex items-start gap-1 ${isOut ? 'flex-row-reverse' : 'flex-row'}`}>

          {/* ⋮ sempre visível */}
          {!isDeleted && (
            <MsgMenu msg={msg} isOut={isOut}
              onReply={onReply} onForward={onForward} onDelete={onDelete} onReact={onReact} />
          )}

          {/* Bubble */}
          <div className={`min-w-[80px] px-3 py-2 rounded-2xl shadow-sm ${bubbleCls}`}>
            {isDeleted ? (
              <p className="text-sm italic opacity-60">Mensagem excluída</p>
            ) : (
              <>
                {/* Quote */}
                {replyContent && (
                  <div className={`border-l-2 ${isOut ? 'border-blue-300 bg-blue-700/30' : 'border-blue-500 bg-slate-100 dark:bg-slate-600'} rounded pl-2 pr-1 py-1 mb-2`}>
                    {replySender && <p className="text-[10px] font-semibold text-blue-400 mb-0.5">{replySender}</p>}
                    <p className="text-xs opacity-80 line-clamp-2">{replyContent}</p>
                  </div>
                )}

                {msg.type === 'image' && msg.media_url && !imgError && (
                  <a href={msg.media_url} target="_blank" rel="noreferrer">
                    <img src={msg.media_url} alt="imagem"
                      className="max-w-full rounded-xl mb-1 max-h-56 object-cover cursor-zoom-in"
                      onError={() => setImgError(true)} />
                  </a>
                )}
                {msg.type === 'image' && (imgError || !msg.media_url) && (
                  <div className="flex items-center gap-2 py-1 opacity-60 text-xs">
                    <ImageOff className="w-4 h-4" /> Imagem indisponível
                  </div>
                )}
                {msg.type === 'video' && msg.media_url && (
                  <video controls src={msg.media_url} className="max-w-full rounded-xl mb-1 max-h-56" />
                )}
                {msg.type === 'audio' && (
                  <AudioPlayer url={msg.media_url} isOut={isOut} />
                )}
                {msg.type === 'document' && (
                  <a href={msg.media_url ?? '#'} target="_blank" rel="noreferrer" download
                    className={`flex items-center gap-2 py-1 text-sm ${isOut ? 'text-blue-100 hover:text-white' : 'text-blue-600 dark:text-blue-400 hover:underline'}`}>
                    <FileText className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate max-w-[180px]">{msg.content ?? 'documento'}</span>
                    <Download className="w-3.5 h-3.5 flex-shrink-0" />
                  </a>
                )}
                {msg.type === 'sticker' && msg.media_url && (
                  <img src={msg.media_url} alt="sticker" className="w-28 h-28 object-contain" />
                )}
                {(!msg.type || msg.type === 'text' || msg.type === 'link') && msg.content && (
                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                )}
                {(msg.type === 'image' || msg.type === 'video') && msg.media_url && msg.content && (
                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed mt-1 opacity-90">{msg.content}</p>
                )}
              </>
            )}
            <div className={`flex items-center justify-end gap-1 mt-0.5 ${timeClr}`}>
              <span className="text-[10px]">{formatTime(msg.created_at)}</span>
              {isOut && !isDeleted && <StatusIcon status={msg.status} outbound />}
            </div>
          </div>
        </div>

        {/* Reactions */}
        {reactions && Object.keys(reactions).length > 0 && (
          <div className="flex gap-1 mt-1 flex-wrap">
            {Object.entries(reactions).map(([emoji, count]) => (
              <button key={emoji} onClick={() => onReact(msg.id, emoji)}
                className="bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-full px-1.5 py-0.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-600">
                {emoji}{count > 1 ? ` ${count}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Conversation item + menu ──────────────────────────────────────────────────

type ConvAction = 'favorite' | 'label' | 'archive' | 'markUnread' | 'delete'

// Faixa e etiqueta de cada conversa na lista: verde = Z-API, azul = número oficial (Meta).
const ORIGEM_VISUAL: Record<OrigemConversa, { faixa: string; etiqueta: string | null; classe: string }> = {
  zapi:         { faixa: 'border-l-[3px] border-l-emerald-500', etiqueta: 'Z-API',   classe: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
  oficial:      { faixa: 'border-l-[3px] border-l-sky-500',     etiqueta: 'Oficial', classe: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300' },
  desconhecida: { faixa: '',                                     etiqueta: null,      classe: '' },
}

function ConversationItem({ conv, origem, active, onClick, onAction, selectionMode, checked, onToggleSelect }: {
  conv: WhatsAppConversation; origem: OrigemConversa; active: boolean
  onClick: () => void
  onAction: (action: ConvAction, id: string) => void
  selectionMode: boolean
  checked: boolean
  onToggleSelect: (id: string) => void
}) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const name     = conv.contact_name ?? conv.phone
  const initials = getInitials(conv.contact_name, conv.phone)
  const grad     = avatarColor(name)
  const isFav    = !!(conv.metadata as Record<string, unknown> | null)?.is_favorite

  useEffect(() => {
    if (!showMenu) return
    const handler = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowMenu(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showMenu])

  const actions: { icon: React.ReactNode; label: string; action: ConvAction; danger?: boolean }[] = [
    { icon: <Star className="w-4 h-4 text-amber-500" />, label: isFav ? 'Remover favorito' : 'Favoritar', action: 'favorite' },
    { icon: <Tag className="w-4 h-4 text-blue-500" />, label: 'Etiquetar', action: 'label' },
    { icon: <Archive className="w-4 h-4 text-slate-500" />, label: 'Arquivar', action: 'archive' },
    { icon: <BellOff className="w-4 h-4 text-slate-500" />, label: 'Marcar como não lida', action: 'markUnread' },
    { icon: <Trash2 className="w-4 h-4 text-red-500" />, label: 'Excluir', action: 'delete', danger: true },
  ]

  return (
    <div className={`group relative border-b border-slate-100 dark:border-slate-700 ${active && !selectionMode ? 'border-l-4 border-l-blue-500 bg-blue-50 dark:bg-slate-700' : `${ORIGEM_VISUAL[origem].faixa} ${checked ? 'bg-red-50 dark:bg-red-900/15' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}`}>
      {/* No modo selecao o clique marca a conversa em vez de abri-la */}
      <button onClick={() => (selectionMode ? onToggleSelect(conv.id) : onClick())}
        className="w-full px-3 py-3 flex items-center gap-3 text-left">
        {selectionMode && (
          checked
            ? <CheckSquare className="w-5 h-5 text-red-600 flex-shrink-0" />
            : <Square className="w-5 h-5 text-slate-300 dark:text-slate-600 flex-shrink-0" />
        )}
        <div className={`w-11 h-11 bg-gradient-to-br ${grad} rounded-full flex items-center justify-center text-white font-semibold text-sm flex-shrink-0 relative`}>
          {initials}
          {isFav && <span className="absolute -top-0.5 -right-0.5 text-xs">⭐</span>}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-0.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm truncate flex items-center gap-1">
              {conv.ai_enabled && conv.ai_agent_id && <span title="Atendida por agente de IA"><Bot className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" /></span>}
              <span className="truncate">{name}</span>
            </p>
            <span className="flex-shrink-0 ml-1 flex items-center gap-1">
              {ORIGEM_VISUAL[origem].etiqueta && (
                <span className={`text-[10px] font-semibold px-1.5 py-px rounded ${ORIGEM_VISUAL[origem].classe}`}>{ORIGEM_VISUAL[origem].etiqueta}</span>
              )}
              <span className="text-[11px] text-slate-400">{formatTime(conv.last_message_at)}</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{conv.last_message ?? '...'}</p>
            {(conv.unread_count ?? 0) > 0 && (
              <span className="bg-blue-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 flex-shrink-0">
                {conv.unread_count}
              </span>
            )}
          </div>
        </div>
        {/* Spacer for ⋮ button */}
        <div className="w-5 flex-shrink-0" />
      </button>

      {/* ⋮ botão da conversa — escondido no modo selecao */}
      <div ref={menuRef} className={`absolute right-2 top-1/2 -translate-y-1/2 z-10 ${selectionMode ? 'hidden' : ''}`}>
        <button
          onClick={e => { e.stopPropagation(); setShowMenu(v => !v) }}
          className="p-1 text-slate-300 hover:text-slate-600 dark:text-slate-600 dark:hover:text-slate-300 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        {showMenu && (
          <div className="absolute right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 z-40 min-w-[200px]"
            onClick={e => e.stopPropagation()}>
            {actions.map(({ icon, label, action, danger }) => (
              <button key={action}
                onClick={() => { onAction(action, conv.id); setShowMenu(false) }}
                className={`w-full px-4 py-2.5 flex items-center gap-3 text-sm ${danger ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'} ${action === 'delete' ? 'border-t border-slate-100 dark:border-slate-700 mt-1 pt-2.5' : ''}`}>
                {icon} {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Audio recorder hook ───────────────────────────────────────────────────────

function useAudioRecorder() {
  const [recording, setRecording] = useState(false)
  const [duration, setDuration]   = useState(0)
  const mediaRef  = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null)

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
      const mr = new MediaRecorder(stream, { mimeType: mime })
      chunksRef.current = []
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      mr.start(200); mediaRef.current = mr
      setRecording(true); setDuration(0)
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000)
    } catch { toast.error('Permissão de microfone negada.') }
  }, [])

  const stop = useCallback((): Promise<File | null> => new Promise(resolve => {
    const mr = mediaRef.current
    if (!mr) return resolve(null)
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType })
      resolve(new File([blob], `audio-${Date.now()}.webm`, { type: mr.mimeType }))
      mr.stream.getTracks().forEach(t => t.stop())
    }
    mr.stop()
    if (timerRef.current) clearInterval(timerRef.current)
    setRecording(false); setDuration(0)
  }), [])

  const cancel = useCallback(() => {
    const mr = mediaRef.current; if (!mr) return
    mr.onstop = null; mr.stop()
    mr.stream.getTracks().forEach(t => t.stop())
    if (timerRef.current) clearInterval(timerRef.current)
    setRecording(false); setDuration(0)
  }, [])

  const fmtDur = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`
  return { recording, duration: fmtDur(duration), start, stop, cancel }
}

// ── Main ──────────────────────────────────────────────────────────────────────

type StatusFilter = 'open' | 'closed' | 'all' | 'ia'
type AttachType   = 'image' | 'video' | 'document' | 'audio'

export default function WhatsAppInbox() {
  const { conversations, isLoading: convLoading, refetch, markAsRead, closeConversation, reopenConversation, createConversation } = useWhatsAppConversations()
  const { instances } = useWhatsAppInstances()

  const [selectedConvId, setSelectedConvId] = useState<string | null>(null)
  // aba da Caixa: abre em Relatórios (pedido do dono); sem a permissão, Conversas
  const [aba, setAba] = useState<'relatorios' | 'conversas'>('relatorios')
  const selectedConv = conversations.find(c => c.id === selectedConvId) ?? null
  const { messages, isLoading: msgLoading, hasMore, loadMore, sendMessage, removeMessages } = useWhatsAppMessages(selectedConvId)

  // Seleção de mensagens para apagar (várias ou todas) — exclusão definitiva no sistema
  const [selecionandoMsgs, setSelecionandoMsgs] = useState(false)
  const [msgsMarcadas, setMsgsMarcadas] = useState<Set<string>>(new Set())
  const [confirmarApagar, setConfirmarApagar] = useState<null | 'selecionadas' | 'todas'>(null)
  const [apagandoMsgs, setApagandoMsgs] = useState(false)
  const sairSelecaoMsgs = () => { setSelecionandoMsgs(false); setMsgsMarcadas(new Set()) }
  const alternarMsg = (id: string) => setMsgsMarcadas(prev => {
    const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n
  })

  const [text, setText]                   = useState('')
  const [sending, setSending]             = useState(false)
  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState<StatusFilter>('open')
  // filtro por número: só aparece quando o campo tem número oficial conectado
  const [filtroNumero, setFiltroNumero]   = useState<'todos' | 'zapi' | 'oficial'>('todos')
  const [showNewConv, setShowNewConv]     = useState(false)
  const [newPhone, setNewPhone]           = useState('')
  const [newName, setNewName]             = useState('')
  const [newInstanceId, setNewInstanceId] = useState('')
  const [creatingConv, setCreatingConv]   = useState(false)
  const [showAttach, setShowAttach]       = useState(false)
  const [uploading, setUploading]         = useState(false)
  const [showConvMenu, setShowConvMenu]   = useState(false)
  // Selecao multipla da lista (exclusao definitiva em lote)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds]     = useState<Set<string>>(new Set())
  const [showBulkConfirm, setShowBulkConfirm] = useState(false)
  const [bulkDeleting, setBulkDeleting]   = useState(false)
  const [replyTo, setReplyTo]             = useState<WhatsAppMessage | null>(null)
  const [forwardMsg, setForwardMsg]       = useState<WhatsAppMessage | null>(null)
  const [showForwardModal, setShowForwardModal] = useState(false)

  // Agentes de IA — para mostrar quem atende e permitir assumir/devolver
  const [agentes, setAgentes] = useState<{ id: string; name: string }[]>([])
  const [trocandoAgente, setTrocandoAgente] = useState(false)
  const pode = usePode()
  const abaAtiva = aba === 'relatorios' && pode('whatsapp_inbox.whats_app_inbox.relatorios') ? 'relatorios' : 'conversas'

  const imgRef = useRef<HTMLInputElement>(null)
  const vidRef = useRef<HTMLInputElement>(null)
  const docRef = useRef<HTMLInputElement>(null)
  const audRef = useRef<HTMLInputElement>(null)

  const bottomRef   = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const token = typeof window !== 'undefined' ? localStorage.getItem('mrm_token') ?? '' : ''
  const { recording, duration, start: startRec, stop: stopRec, cancel: cancelRec } = useAudioRecorder()

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  useEffect(() => {
    if (!token) return
    fetch('/api/ai/agents', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(r => r.json())
      .then(d => setAgentes(Array.isArray(d) ? d.filter((a: { isActive?: boolean }) => a.isActive !== false).map((a: { id: string; name: string }) => ({ id: a.id, name: a.name })) : []))
      .catch(() => setAgentes([]))
  }, [token])

  // agentId null = a equipe assume (IA para de responder); id = agente atende
  const trocarAgente = async (convId: string, agentId: string | null) => {
    setTrocandoAgente(true)
    try {
      const res = await fetch('/api/whatsapp/conversations/assign-ai', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationIds: [convId], agentId }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error ?? 'Falha ao alterar o atendimento')
      toast.success(agentId ? 'Conversa entregue ao agente.' : 'Você assumiu a conversa. O agente parou de responder.')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Falha ao alterar o atendimento') }
    finally { setTrocandoAgente(false) }
  }

  useEffect(() => {
    const el = textareaRef.current; if (!el) return
    el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }, [text])

  const handleSelectConv = (conv: WhatsAppConversation) => {
    setSelectedConvId(conv.id); setShowConvMenu(false); setReplyTo(null); sairSelecaoMsgs()
    if ((conv.unread_count ?? 0) > 0) markAsRead(conv.id)
  }

  const handleConvAction = async (action: ConvAction, id: string) => {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    if (action === 'delete') {
      const res = await fetch(`/api/whatsapp/conversations/${id}`, { method: 'DELETE', headers })
      if (res.ok) { if (selectedConvId === id) setSelectedConvId(null); toast.success('Conversa excluída.') }
      else toast.error('Não foi possível excluir.')
    } else if (action === 'markUnread') {
      await fetch(`/api/whatsapp/conversations/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ unread_count: 1 }) })
      toast.success('Marcada como não lida.')
    } else if (action === 'archive') {
      await fetch(`/api/whatsapp/conversations/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ status: 'archived' }) })
      if (selectedConvId === id) setSelectedConvId(null)
      toast.success('Conversa arquivada.')
    } else if (action === 'favorite') {
      const conv = conversations.find(c => c.id === id)
      const meta = (conv?.metadata as Record<string, unknown>) ?? {}
      const isFav = !!meta.is_favorite
      await fetch(`/api/whatsapp/conversations/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ metadata: { ...meta, is_favorite: !isFav } }) })
      toast.success(isFav ? 'Removido dos favoritos.' : 'Adicionado aos favoritos.')
    } else if (action === 'label') {
      toast.info('Etiquetas em breve.')
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const exitSelection = () => { setSelectionMode(false); setSelectedIds(new Set()) }

  // Exclusao definitiva do lote. As mensagens somem junto (FK em cascata).
  const handleBulkDelete = async () => {
    if (bulkDeleting || selectedIds.size === 0) return
    setBulkDeleting(true)
    const ids = Array.from(selectedIds)
    try {
      const res = await fetch('/api/whatsapp/conversations/bulk-delete', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        toast.error(data.error || 'Não foi possível excluir.')
        return
      }

      if (selectedConvId && selectedIds.has(selectedConvId)) setSelectedConvId(null)
      toast.success(`${data.deleted} conversa${data.deleted === 1 ? '' : 's'} excluída${data.deleted === 1 ? '' : 's'}.`)
      if (data.deleted < data.requested) {
        toast.warning(`${data.requested - data.deleted} não puderam ser excluídas.`)
      }
      setShowBulkConfirm(false)
      exitSelection()
      refetch()
    } catch {
      toast.error('Falha de conexão. Tente novamente.')
    } finally {
      setBulkDeleting(false)
    }
  }

  const handleSend = async () => {
    const content = text.trim(); if (!content || sending) return
    setSending(true); setText('')
    try {
      const extras = replyTo ? {
        replyToId: replyTo.id,
        replyToContent: replyTo.content ?? `[${replyTo.type}]`,
        replyToSender: replyTo.direction === 'inbound' ? (selectedConv?.contact_name ?? selectedConv?.phone ?? '') : 'Você',
      } : undefined
      await sendMessage(content, 'text', extras); setReplyTo(null)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Falha ao enviar'); setText(content) }
    finally { setSending(false) }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const uploadAndSend = async (file: File, type: AttachType) => {
    if (!selectedConvId) return; setUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const r = await fetch('/api/whatsapp/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd })
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error ?? 'Falha no upload') }
      const { url, fileName } = await r.json()
      await sendMessage(fileName ?? file.name, type, { mediaUrl: url, fileName })
      toast.success('Arquivo enviado!')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Falha ao enviar arquivo') }
    finally { setUploading(false) }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, type: AttachType) => {
    const file = e.target.files?.[0]; if (file) uploadAndSend(file, type); e.target.value = ''
  }
  const pickFile = (ref: React.RefObject<HTMLInputElement | null>) => { setShowAttach(false); setTimeout(() => ref.current?.click(), 10) }
  const handleStopRecording = async () => { const file = await stopRec(); if (file) await uploadAndSend(file, 'audio') }

  const apagarMensagens = async (alvo: string[] | 'todas') => {
    if (!selectedConvId) return
    setApagandoMsgs(true)
    try {
      const res = await fetch('/api/whatsapp/messages/bulk-delete', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(alvo === 'todas' ? { conversationId: selectedConvId, todas: true } : { conversationId: selectedConvId, ids: alvo }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(data.error || 'Não foi possível excluir.'); return }
      removeMessages(alvo === 'todas' ? 'all' : alvo)
      toast.success(`${data.deleted} mensage${data.deleted === 1 ? 'm excluída' : 'ns excluídas'}.`)
      sairSelecaoMsgs(); setConfirmarApagar(null); refetch()
    } catch {
      toast.error('Falha de conexão. Tente novamente.')
    } finally {
      setApagandoMsgs(false)
    }
  }

  const handleDeleteMessage = async (msgId: string) => { await apagarMensagens([msgId]) }

  const handleReact = async (msgId: string, emoji: string) => {
    await fetch(`/api/whatsapp/messages/${msgId}`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction: emoji }),
    }).catch(() => null)
  }

  const handleForwardTo = async (targetConvId: string) => {
    if (!forwardMsg) return; setShowForwardModal(false)
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: targetConvId, content: forwardMsg.content ?? `[${forwardMsg.type}]`, type: forwardMsg.type ?? 'text', mediaUrl: forwardMsg.media_url }),
      })
      if (!res.ok) throw new Error()
      toast.success('Mensagem encaminhada!')
    } catch { toast.error('Falha ao encaminhar.') }
  }

  const handleNewConversation = async () => {
    if (!newPhone || !newInstanceId) return; setCreatingConv(true)
    try {
      const conv = await createConversation({ instance_id: newInstanceId, phone: newPhone.replace(/\D/g, ''), contact_name: newName || undefined })
      setSelectedConvId(conv.id); setShowNewConv(false); setNewPhone(''); setNewName(''); setStatusFilter('open')
      toast.success('Conversa criada!')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro ao criar conversa') }
    finally { setCreatingConv(false) }
  }

  const temOficial = instances.some(i => i.provider === 'meta')
  const origemDe = (c: WhatsAppConversation) => origemDaConversa(c, instances)
  const doNumero = filtroNumero === 'todos' || !temOficial
    ? conversations
    : conversations.filter(c => origemDe(c) === filtroNumero)

  const filtered = doNumero.filter(c => {
    if (c.status === 'archived' && statusFilter !== 'all') return false
    if (statusFilter === 'ia' && !(c.ai_enabled && c.ai_agent_id)) return false
    if (statusFilter === 'open'   && c.status !== 'open')   return false
    if (statusFilter === 'closed' && c.status !== 'closed') return false
    if (!search) return true
    const q = search.toLowerCase()
    return (c.contact_name ?? '').toLowerCase().includes(q) || c.phone.includes(q) || (c.last_message ?? '').toLowerCase().includes(q)
  })

  const counts   = {
    open:   doNumero.filter(c => c.status === 'open').length,
    closed: doNumero.filter(c => c.status === 'closed').length,
    all:    doNumero.filter(c => c.status !== 'archived').length,
    ia:     doNumero.filter(c => (c.status as string) !== 'archived' && c.ai_enabled && c.ai_agent_id).length,
  }
  const unread   = conversations.filter(c => (c.unread_count ?? 0) > 0).length
  const isClosed = selectedConv?.status === 'closed'

  const convInstance = selectedConv ? (selectedConv.instance ?? instances.find(i => i.id === selectedConv.instance_id)) : null
  const convName = selectedConv ? (selectedConv.contact_name ?? selectedConv.phone) : ''
  const convGrad = selectedConv ? avatarColor(convName) : 'from-blue-500 to-blue-600'

  return (
    <div className="flex flex-col" style={{ height: 'calc(100vh - 4rem)', padding: '1rem' }}>

      {/* Hidden file inputs */}
      <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={e => handleFileChange(e, 'image')} />
      <input ref={vidRef} type="file" accept="video/*" className="hidden" onChange={e => handleFileChange(e, 'video')} />
      <input ref={docRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" className="hidden" onChange={e => handleFileChange(e, 'document')} />
      <input ref={audRef} type="file" accept="audio/*" className="hidden" onChange={e => handleFileChange(e, 'audio')} />

      {/* Forward modal */}
      {showForwardModal && forwardMsg && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowForwardModal(false)}>
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-2">
              <Forward className="w-5 h-5 text-blue-500" /> Encaminhar mensagem
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 truncate italic">"{forwardMsg.content ?? `[${forwardMsg.type}]`}"</p>
            <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-700">
              {conversations.filter(c => c.id !== selectedConvId && c.status !== 'archived').map(c => (
                <button key={c.id} onClick={() => handleForwardTo(c.id)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700 text-left">
                  <div className={`w-9 h-9 bg-gradient-to-br ${avatarColor(c.contact_name ?? c.phone)} rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0`}>
                    {getInitials(c.contact_name, c.phone)}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{c.contact_name ?? c.phone}</p>
                </button>
              ))}
            </div>
            <button onClick={() => setShowForwardModal(false)} className="mt-4 w-full text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">Cancelar</button>
          </div>
        </div>
      )}

      {/* New conv modal */}
      {showNewConv && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowNewConv(false)}>
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-blue-500" /> Nova Conversa
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Número (DDI+DDD+número)</label>
                <input value={newPhone} onChange={e => setNewPhone(e.target.value)} placeholder="5511999990001"
                  className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nome (opcional)</label>
                <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="João Silva"
                  className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Instância WhatsApp</label>
                <select value={newInstanceId} onChange={e => setNewInstanceId(e.target.value)}
                  className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">Selecionar...</option>
                  {instances.map(i => <option key={i.id} value={i.id}>{i.name}{i.phone_number ? ` — ${i.phone_number}` : ''}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <button onClick={() => setShowNewConv(false)} className="flex-1 px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 rounded-lg text-sm hover:bg-slate-50 dark:hover:bg-slate-700">Cancelar</button>
              <button onClick={handleNewConversation} disabled={!newPhone || !newInstanceId || creatingConv}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-1">
                {creatingConv && <Loader2 className="w-4 h-4 animate-spin" />}
                {creatingConv ? 'Criando...' : 'Iniciar conversa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação de apagar mensagens (selecionadas ou todas) — sem volta */}
      {confirmarApagar && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" onClick={() => { if (!apagandoMsgs) setConfirmarApagar(null) }}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-sm w-full p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <p className="font-bold text-slate-900 dark:text-slate-100">
                {confirmarApagar === 'todas' ? 'Apagar todas as mensagens desta conversa?' : `Apagar ${msgsMarcadas.size} mensage${msgsMarcadas.size === 1 ? 'm' : 'ns'}?`}
              </p>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-5">
              Some só do sistema — no WhatsApp da pessoa continua.
              {confirmarApagar === 'todas' && ' A memória do agente nesta conversa também é zerada.'}
              <strong className="text-slate-700 dark:text-slate-200"> Não tem como desfazer.</strong>
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmarApagar(null)} disabled={apagandoMsgs}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 disabled:opacity-50">
                Cancelar
              </button>
              <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                <button onClick={() => apagarMensagens(confirmarApagar === 'todas' ? 'todas' : [...msgsMarcadas])} disabled={apagandoMsgs}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 flex items-center justify-center gap-2">
                  {apagandoMsgs ? <><Loader2 className="w-4 h-4 animate-spin" /> Apagando…</> : 'Apagar'}
                </button>
              </Permissao>
            </div>
          </div>
        </div>
      )}

      {/* Confirmacao da exclusao em massa — acao sem volta */}
      {showBulkConfirm && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
          onClick={() => { if (!bulkDeleting) setShowBulkConfirm(false) }}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-sm w-full p-5"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <p className="font-bold text-slate-900 dark:text-slate-100">
                Excluir {selectedIds.size} conversa{selectedIds.size === 1 ? '' : 's'}?
              </p>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-5">
              Todas as mensagens dessas conversas serão apagadas junto.
              <strong className="text-slate-700 dark:text-slate-200"> Não tem como desfazer.</strong>
            </p>
            <div className="flex gap-2">
              <button onClick={() => setShowBulkConfirm(false)} disabled={bulkDeleting}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50">
                Cancelar
              </button>
              <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                <button onClick={handleBulkDelete} disabled={bulkDeleting}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 flex items-center justify-center gap-2">
                  {bulkDeleting ? <><Loader2 className="w-4 h-4 animate-spin" /> Excluindo…</> : 'Excluir'}
                </button>
              </Permissao>
            </div>
          </div>
        </div>
      )}

      {/* Abas: Relatórios (primeira) e Conversas */}
      <div className="flex gap-1 mb-3 flex-shrink-0">
        <Permissao chave="whatsapp_inbox.whats_app_inbox.relatorios" rotulo="Relatórios do atendimento — Whats App Inbox" herda="whatsapp_inbox.view">
          <button type="button" onClick={() => setAba('relatorios')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${abaAtiva === 'relatorios' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}>
            Relatórios
          </button>
        </Permissao>
        <button type="button" onClick={() => setAba('conversas')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${abaAtiva === 'conversas' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}>
          Conversas
        </button>
      </div>

      {abaAtiva === 'relatorios' ? (
        <RelatoriosAtendimento onAbrirConversa={(id) => { setSelectedConvId(id); setAba('conversas') }} />
      ) : (
      <div className="flex flex-1 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden min-h-0"
        onClick={() => setShowAttach(false)}>

        {/* ── Sidebar ── */}
        <div className="w-[310px] border-r border-slate-200 dark:border-slate-700 flex flex-col flex-shrink-0 bg-white dark:bg-slate-800">
          <div className="p-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
                <MessageSquare className="w-4 h-4 text-white" />
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">WhatsApp</p>
                {unread > 0 && <p className="text-[11px] text-blue-600 font-medium">{unread} não lida{unread > 1 ? 's' : ''}</p>}
              </div>
            </div>
            <div className="flex gap-1">
              <button onClick={e => { e.stopPropagation(); if (selectionMode) exitSelection(); else setSelectionMode(true) }}
                title={selectionMode ? 'Cancelar seleção' : 'Selecionar conversas'}
                className={`p-1.5 rounded-lg ${selectionMode ? 'bg-red-100 dark:bg-red-900/30 text-red-600' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                <CheckSquare className="w-4 h-4" />
              </button>
              <button onClick={e => { e.stopPropagation(); refetch() }} className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg"><RefreshCw className="w-4 h-4" /></button>
              <button onClick={e => { e.stopPropagation(); setShowNewConv(true) }} className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700"><Plus className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Barra do modo selecao — atua sobre a lista filtrada em exibicao */}
          {selectionMode && (
            <div className="px-3 py-2 border-b border-red-100 dark:border-red-900/30 bg-red-50 dark:bg-red-900/15 flex items-center justify-between gap-2">
              <button
                onClick={e => {
                  e.stopPropagation()
                  const todasMarcadas = filtered.length > 0 && filtered.every(c => selectedIds.has(c.id))
                  setSelectedIds(todasMarcadas ? new Set() : new Set(filtered.map(c => c.id)))
                }}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white">
                {filtered.length > 0 && filtered.every(c => selectedIds.has(c.id))
                  ? <CheckSquare className="w-4 h-4 text-red-600" />
                  : <Square className="w-4 h-4 text-slate-400" />}
                Todas ({filtered.length})
              </button>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{selectedIds.size} sel.</span>
                <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                  <button
                    onClick={e => { e.stopPropagation(); setShowBulkConfirm(true) }}
                    disabled={selectedIds.size === 0}
                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-40 disabled:hover:bg-red-600 flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                  </button>
                </Permissao>
              </div>
            </div>
          )}

          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-700">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar conversas..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          {temOficial && pode(PERM_FILTRO_NUMERO) && (
              <div className="flex gap-1 px-3 pt-2" role="group" aria-label="Filtrar por número">
                {([
                  { key: 'todos', label: 'Todos', ativo: 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' },
                  { key: 'zapi', label: 'Z-API', ativo: 'bg-emerald-600 text-white' },
                  { key: 'oficial', label: 'Oficial Meta', ativo: 'bg-sky-600 text-white' },
                ] as const).map(({ key, label, ativo }) => (
                  <button key={key} type="button" aria-pressed={filtroNumero === key} onClick={() => setFiltroNumero(key)}
                    className={`flex-1 h-7 rounded-lg text-[11px] font-semibold transition-colors ${filtroNumero === key ? ativo : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600'}`}>
                    {label}
                  </button>
                ))}
              </div>
          )}

          <div className="flex border-b border-slate-100 dark:border-slate-700">
            {([
              { key: 'open', label: 'Abertas', count: counts.open },
              { key: 'closed', label: 'Encerradas', count: counts.closed },
              { key: 'all', label: 'Todas', count: counts.all },
              { key: 'ia', label: 'Com IA', count: counts.ia },
            ] as { key: StatusFilter; label: string; count: number }[]).map(({ key, label, count }) => (
              <button key={key} onClick={() => setStatusFilter(key)}
                className={`flex-1 py-2 text-xs font-medium relative transition-colors ${statusFilter === key ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>
                {label}
                {count > 0 && <span className={`ml-1 text-[10px] px-1 rounded-full ${statusFilter === key ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'}`}>{count}</span>}
                {statusFilter === key && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500" />}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto">
            {convLoading ? (
              <div className="p-4 text-center text-slate-400 text-xs flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
            ) : filtered.length === 0 ? (
              <div className="p-6 text-center text-slate-400 text-sm">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p>Nenhuma conversa</p>
                <Permissao chave="whatsapp_inbox.whats_app_inbox.nova_conversa" rotulo="+ Nova conversa — Whats App Inbox" herda="whatsapp_inbox.view">
                  <button onClick={() => setShowNewConv(true)} className="mt-3 text-xs text-blue-600 hover:underline">+ Nova conversa</button>
                </Permissao>
              </div>
            ) : filtered.map(conv => (
              <ConversationItem key={conv.id} conv={conv} origem={temOficial ? origemDe(conv) : 'desconhecida'} active={conv.id === selectedConvId}
                onClick={() => handleSelectConv(conv)} onAction={handleConvAction}
                selectionMode={selectionMode} checked={selectedIds.has(conv.id)} onToggleSelect={toggleSelect} />
            ))}
          </div>
        </div>

        {/* ── Chat Area ── */}
        {selectedConv ? (
          <div className="flex-1 flex flex-col min-w-0 min-h-0">

            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-white dark:bg-slate-800 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 bg-gradient-to-br ${convGrad} rounded-full flex items-center justify-center text-white font-semibold text-sm flex-shrink-0`}>
                  {getInitials(selectedConv.contact_name, selectedConv.phone)}
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{selectedConv.contact_name ?? selectedConv.phone}</p>
                  {selectedConv.contact_name && <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedConv.phone}</p>}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedConv.ai_enabled && selectedConv.ai_agent_id ? (
                  <div className="flex items-center gap-1.5">
                    <span className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200 rounded-lg">
                      <Bot className="w-3.5 h-3.5" />
                      {agentes.find(a => a.id === selectedConv.ai_agent_id)?.name ?? 'Agente de IA'}
                    </span>
                    <Permissao chave="whatsapp_inbox.whats_app_inbox.assumir_atendimento" rotulo="Assumir atendimento da IA — Whats App Inbox" herda="whatsapp_inbox.view">
                      <button onClick={() => trocarAgente(selectedConv.id, null)} disabled={trocandoAgente}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50">
                        <UserCheck className="w-3.5 h-3.5" /> Assumir
                      </button>
                    </Permissao>
                  </div>
                ) : agentes.length > 0 && pode(PERM_PASSAR_AGENTE) && (
                  <select value="" disabled={trocandoAgente}
                      onChange={e => { if (e.target.value) trocarAgente(selectedConv.id, e.target.value) }}
                      className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg">
                      <option value="">Passar para agente…</option>
                      {agentes.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                )}
                {convInstance && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 rounded-lg">
                    <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <div>
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-300 leading-none">{convInstance.name}</p>
                      {convInstance.phone_number && <p className="text-[10px] text-blue-500 dark:text-blue-400 leading-none mt-0.5">{convInstance.phone_number}</p>}
                    </div>
                  </div>
                )}
                {isClosed ? (
                  <button onClick={() => reopenConversation(selectedConv.id)} className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">Reabrir</button>
                ) : (
                  <button onClick={() => closeConversation(selectedConv.id)} className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg font-medium">Encerrar</button>
                )}
                <div className="relative">
                  <button onClick={e => { e.stopPropagation(); setShowConvMenu(v => !v) }} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg">
                    <MoreVertical className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  </button>
                  {showConvMenu && (
                    <div className="absolute right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 z-30 min-w-[220px]" onClick={e => e.stopPropagation()}>
                      <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                        <button onClick={() => { setSelecionandoMsgs(true); setMsgsMarcadas(new Set()); setShowConvMenu(false) }}
                          className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                          <CheckSquare className="w-4 h-4" /> Selecionar mensagens
                        </button>
                      </Permissao>
                      <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                        <button onClick={() => { setConfirmarApagar('todas'); setShowConvMenu(false) }}
                          className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20">
                          <Trash2 className="w-4 h-4" /> Apagar todas as mensagens
                        </button>
                      </Permissao>
                      <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir_conversa" rotulo="Excluir conversa — Whats App Inbox" herda="whatsapp_inbox.view">
                        <button onClick={() => { handleConvAction('delete', selectedConv.id); setShowConvMenu(false) }}
                          className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20">
                          <Trash2 className="w-4 h-4" /> Excluir conversa
                        </button>
                      </Permissao>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {hasMore && (
              <div className="text-center py-1.5 bg-slate-50 dark:bg-slate-900/50 flex-shrink-0">
                <button onClick={loadMore} disabled={msgLoading} className="text-xs text-blue-600 hover:underline flex items-center gap-1 mx-auto">
                  {msgLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronDown className="w-3 h-3" />} Carregar anteriores
                </button>
              </div>
            )}

            {/* Barra da seleção de mensagens */}
            {selecionandoMsgs && (
              <div className="px-4 py-2 border-b border-red-100 dark:border-red-900/30 bg-red-50 dark:bg-red-900/15 flex items-center justify-between gap-2 flex-shrink-0">
                <button onClick={() => setMsgsMarcadas(messages.length && messages.every(m => msgsMarcadas.has(m.id)) ? new Set() : new Set(messages.map(m => m.id)))}
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900">
                  {messages.length > 0 && messages.every(m => msgsMarcadas.has(m.id)) ? <CheckSquare className="w-4 h-4 text-red-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  Todas as carregadas ({messages.length})
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">{msgsMarcadas.size} sel.</span>
                  <Permissao chave="whatsapp_inbox.whats_app_inbox.excluir" rotulo="Excluir — Whats App Inbox" herda="whatsapp_inbox.view">
                    <button onClick={() => setConfirmarApagar('selecionadas')} disabled={msgsMarcadas.size === 0}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-40 flex items-center gap-1">
                      <Trash2 className="w-3.5 h-3.5" /> Excluir
                    </button>
                  </Permissao>
                  <button onClick={sairSelecaoMsgs} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-600 hover:bg-slate-50">Cancelar</button>
                </div>
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto py-4 bg-slate-100 dark:bg-slate-900 min-h-0">
              {msgLoading && messages.length === 0 ? (
                <div className="text-center text-slate-500 text-sm py-8 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
              ) : messages.length === 0 ? (
                <div className="text-center text-slate-400 text-sm py-8">Nenhuma mensagem ainda.</div>
              ) : messages.map(msg => selecionandoMsgs ? (
                <div key={msg.id} onClick={() => alternarMsg(msg.id)}
                  className={`flex items-center gap-1 cursor-pointer ${msgsMarcadas.has(msg.id) ? 'bg-red-50/80 dark:bg-red-900/20' : ''}`}>
                  <span className="pl-3 flex-shrink-0">
                    {msgsMarcadas.has(msg.id) ? <CheckSquare className="w-5 h-5 text-red-600" /> : <Square className="w-5 h-5 text-slate-300" />}
                  </span>
                  <div className="flex-1 min-w-0 pointer-events-none">
                    <MessageBubble msg={msg} onDelete={() => {}} onReply={() => {}} onForward={() => {}} onReact={() => {}} />
                  </div>
                </div>
              ) : (
                <MessageBubble key={msg.id} msg={msg}
                  onDelete={handleDeleteMessage}
                  onReply={m => { setReplyTo(m); textareaRef.current?.focus() }}
                  onForward={m => { setForwardMsg(m); setShowForwardModal(true) }}
                  onReact={handleReact}
                />
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="p-3 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 relative flex-shrink-0">
              {uploading && (
                <div className="absolute inset-0 bg-white/80 dark:bg-slate-800/80 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300 z-10">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-500" /> Enviando arquivo...
                </div>
              )}

              {isClosed && (
                <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl px-4 py-2 mb-2 text-sm text-amber-700 dark:text-amber-400">
                  <span>Conversa encerrada</span>
                  <button onClick={() => reopenConversation(selectedConv.id)} className="ml-3 px-3 py-1 bg-blue-600 text-white rounded-lg text-xs hover:bg-blue-700 font-medium">Reabrir para responder</button>
                </div>
              )}

              {replyTo && (
                <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-700 border-l-4 border-blue-500 rounded-xl px-3 py-2 mb-2">
                  <Reply className="w-4 h-4 text-blue-500 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {replyTo.direction === 'inbound' ? (selectedConv?.contact_name ?? selectedConv?.phone) : 'Você'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">{replyTo.content ?? `[${replyTo.type}]`}</p>
                  </div>
                  <button onClick={() => setReplyTo(null)} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-full flex-shrink-0">
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              )}

              {recording ? (
                <div className="flex items-center gap-3 px-3 py-2 bg-slate-50 dark:bg-slate-700 rounded-xl border border-red-200 dark:border-red-700">
                  <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-sm text-red-600 dark:text-red-400 font-mono font-medium">{duration}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex-1">Gravando áudio...</span>
                  <button onClick={cancelRec} className="p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg"><X className="w-4 h-4" /></button>
                  <Permissao chave="whatsapp_inbox.whats_app_inbox.enviar" rotulo="Enviar — Whats App Inbox" herda="whatsapp_inbox.view">
                    <button onClick={handleStopRecording} className="px-3 py-1 bg-red-500 text-white rounded-lg text-xs font-medium hover:bg-red-600 flex items-center gap-1">
                      <StopCircle className="w-3.5 h-3.5" /> Enviar
                    </button>
                  </Permissao>
                </div>
              ) : (
                <div className="flex items-end gap-2">
                  <div className="relative flex-shrink-0">
                    <button onClick={e => { e.stopPropagation(); setShowAttach(v => !v) }} disabled={isClosed}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors disabled:opacity-40">
                      <Paperclip className="w-5 h-5" />
                    </button>
                    {showAttach && (
                      <div className="absolute bottom-full mb-2 left-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl py-2 z-30 min-w-[210px]" onClick={e => e.stopPropagation()}>
                        {([
                          { icon: ImageIcon, label: 'Imagem', color: 'text-violet-500', ref: imgRef },
                          { icon: Video, label: 'Vídeo', color: 'text-red-500', ref: vidRef },
                          { icon: FileText, label: 'Documento', color: 'text-blue-500', ref: docRef },
                          { icon: Volume2, label: 'Áudio do computador', color: 'text-orange-500', ref: audRef },
                        ]).map(({ icon: Icon, label, color, ref }) => (
                          <button key={label} onClick={() => pickFile(ref)}
                            className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm text-slate-700 dark:text-slate-200">
                            <Icon className={`w-5 h-5 ${color}`} /> {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <textarea ref={textareaRef} value={text} onChange={e => setText(e.target.value)} onKeyDown={handleKeyDown}
                    placeholder={isClosed ? 'Reabra a conversa para enviar mensagens' : 'Digite uma mensagem... (Enter para enviar)'}
                    disabled={isClosed || sending} rows={1}
                    className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none overflow-y-auto disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ minHeight: '42px', maxHeight: '120px' }} />

                  {text.trim() ? (
                    <Permissao chave="whatsapp_inbox.whats_app_inbox.enviar_mensagem" rotulo="Enviar mensagem — Whats App Inbox" herda="whatsapp_inbox.view">
                      <button onClick={handleSend} disabled={sending || isClosed} className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 flex-shrink-0">
                        {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                      </button>
                    </Permissao>
                  ) : (
                    <button onClick={startRec} disabled={isClosed} className="p-2.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-40 flex-shrink-0">
                      <Mic className="w-5 h-5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900">
            <div className="w-20 h-20 bg-slate-200 dark:bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4">
              <MessageSquare className="w-10 h-10 text-slate-400" />
            </div>
            <p className="font-semibold text-slate-600 dark:text-slate-300 text-lg">WhatsApp Inbox</p>
            <p className="text-sm mt-1 text-slate-400 dark:text-slate-500 text-center max-w-xs">Selecione uma conversa ou inicie uma nova.</p>
            <Permissao chave="whatsapp_inbox.whats_app_inbox.nova_conversa_2" rotulo="Nova Conversa — Whats App Inbox" herda="whatsapp_inbox.view">
              <button onClick={() => setShowNewConv(true)} className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium">
                <Plus className="w-4 h-4" /> Nova Conversa
              </button>
            </Permissao>
          </div>
        )}
      </div>
      )}
    </div>
  )
}
