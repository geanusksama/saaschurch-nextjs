/**
 * Pipeline de Atendimento Pastoral — Quadro Kanban
 *
 * Módulo EXCLUSIVO do pastoral. NÃO compartilha dados com a Secretaria/CRM.
 */

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Filter,
  MoreHorizontal,
  Heart,
  Phone,
  Mail,
  MessageCircle,
  Clock,
  Flag,
  Star,
  AlertTriangle,
  CheckCircle2,
  Circle,
  XCircle,
  Loader2,
  User,
  RefreshCw,
  LayoutGrid,
  List,
  Zap,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  Printer,
  Trash2,
  CalendarClock,
  CalendarX,
} from 'lucide-react';
import {
  type PastoralPipelineColumn,
  type PastoralAttendance,
  type AttendanceType,
  type ColumnKey,
  type Priority,
  ATTENDANCE_TYPE_LABELS,
  ATTENDANCE_TYPE_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  PERSON_PROFILE_LABELS,
  type PersonProfile,
  PERSON_PROFILE_COLORS,
  getCurrentChurchId,
  listPastoralColumns,
  listPastoralAttendances,
  movePastoralAttendance,
  updatePastoralAttendance,
  listPastoralNotes,
  listPastoralActivities,
  listPastoralTimeline,
  bulkDeletePastoralAttendances,
} from '../../lib/pastoralKanbanService';
import { supabase } from '../../lib/supabaseClient';
import { ConfirmDialog } from '../../components/app-ui/shared/ConfirmDialog';
import { toast } from 'sonner';
import { PastoralAttendanceDetail } from './PastoralAttendanceDetail';
import { PastoralAttendanceNew } from './PastoralAttendanceNew';
import { AttachJourneyModal } from './AttachJourneyModal';
import { Permissao } from '../../lib/permissoes/Permissao';

// ─── Menu ⋯ (card e coluna) ──────────────────────────────────────────────────

/** Menuzinho ancorado que fecha ao clicar fora — usado no ⋯ do card e da coluna. */
function DotsMenu({
  children,
  align = 'right',
  title,
}: {
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        title={title}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className="p-0.5 rounded hover:bg-slate-100 text-slate-400"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-30 top-full mt-1 ${align === 'right' ? 'right-0' : 'left-0'}
            min-w-[210px] bg-white rounded-xl border border-slate-200 shadow-lg py-1`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  hint,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-start gap-2 disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <span className="mt-0.5 flex-shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate">{label}</span>
        {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
      </span>
    </button>
  );
}

// ─── Ícone de coluna ─────────────────────────────────────────────────────────

function ColumnIcon({ columnKey }: { columnKey: ColumnKey }) {
  if (columnKey === 'todo')      return <Circle       className="w-3 h-3" />;
  if (columnKey === 'doing')     return <Zap          className="w-3 h-3" />;
  if (columnKey === 'done')      return <CheckCircle2 className="w-3 h-3" />;
  if (columnKey === 'cancelled') return <XCircle      className="w-3 h-3" />;
  return null;
}

// ─── Card de atendimento ──────────────────────────────────────────────────────

/** Andamento do cronograma de uma pessoa (vem de /api/pastoral/journeys/progress). */
export type JourneyProgress = {
  enrollmentId: string;
  profile: string;
  status: string;
  sent: number;
  total: number;
  errors: number;
  pending: number;
  week: number | null;
  currentStep: number | null;
  currentLabel: string | null;
  nextAt: string | null;
  certificateIssued: boolean;
};

function AttendanceCard({
  card,
  progress,
  onDragStart,
  onClick,
  onStar,
  onAttachJourney,
  onRemoveJourney,
}: {
  card: PastoralAttendance;
  progress?: JourneyProgress;
  onDragStart: (e: React.DragEvent, card: PastoralAttendance) => void;
  onClick: (card: PastoralAttendance) => void;
  onStar: (card: PastoralAttendance) => void;
  onAttachJourney: (card: PastoralAttendance) => void;
  onRemoveJourney: (card: PastoralAttendance) => void;
}) {
  const personName =
    card.members?.full_name ||
    card.visitor_name ||
    card.title ||
    'Sem identificação';

  const typeColor = ATTENDANCE_TYPE_COLORS[card.attendance_type] ?? '#6366f1';
  const isOverdue =
    card.sla_date &&
    new Date(card.sla_date) < new Date() &&
    card.status !== 'done' &&
    card.status !== 'cancelled';

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, card)}
      onClick={() => onClick(card)}
      className={`group bg-white rounded-lg border cursor-grab active:cursor-grabbing
        hover:shadow-md transition-all duration-150 select-none
        ${isOverdue ? 'border-red-200' : 'border-slate-200'}
        ${card.is_starred ? 'ring-1 ring-amber-300' : ''}
      `}
    >
      <div className="p-3">
        {/* Type badge + star */}
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wide"
            style={{ backgroundColor: `${typeColor}18`, color: typeColor }}
          >
            {ATTENDANCE_TYPE_LABELS[card.attendance_type] ?? card.attendance_type}
          </span>
          <div className="flex items-center gap-1">
            {isOverdue && <AlertTriangle className="w-3 h-3 text-red-500" />}
            {(card.priority === 'urgent' || card.priority === 'high') && (
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: PRIORITY_COLORS[card.priority] }} />
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onStar(card); }}
              className="opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <Star className={`w-3 h-3 ${card.is_starred ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
            </button>
            {/* ⋯ do card: anexar ou remover o cronograma desta pessoa */}
            <DotsMenu title="Ações do atendimento">
              {(close) => (
                <>
                  <MenuItem
                    icon={<CalendarClock className="w-4 h-4 text-violet-500" />}
                    label={progress ? 'Trocar cronograma' : 'Anexar cronograma'}
                    hint={
                      card.person_profile
                        ? PERSON_PROFILE_LABELS[card.person_profile]
                        : 'classificar o grupo de chegada'
                    }
                    onClick={() => { close(); onAttachJourney(card); }}
                  />
                  {/* só faz sentido remover o que está anexado */}
                  {progress && (
                    <MenuItem
                      icon={<CalendarX className="w-4 h-4 text-rose-500" />}
                      label="Remover cronograma"
                      hint={
                        progress.sent > 0
                          ? `${progress.sent} já enviada(s) · cancela o que falta`
                          : 'nada enviado ainda'
                      }
                      onClick={() => { close(); onRemoveJourney(card); }}
                    />
                  )}
                </>
              )}
            </DotsMenu>
          </div>
        </div>

        {/* Name */}
        <p className="font-bold text-slate-800 text-sm leading-tight mb-1">
          {personName.toUpperCase()}
        </p>

        {/* Grupo de chegada — quando classificado, é o que rege o cronograma */}
        {card.person_profile && PERSON_PROFILE_LABELS[card.person_profile] && (
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide mb-1"
            style={{
              backgroundColor: `${PERSON_PROFILE_COLORS[card.person_profile]}18`,
              color: PERSON_PROFILE_COLORS[card.person_profile],
            }}
          >
            {PERSON_PROFILE_LABELS[card.person_profile]}
          </span>
        )}

        {/* Andamento do cronograma: em que semana está e quantas já saíram */}
        {progress && (
          <div className="mb-1.5 mt-0.5">
            <div className="flex items-center gap-1.5 text-[11px] mb-1">
              <CalendarClock className="w-3 h-3 text-violet-500 flex-shrink-0" />
              <span className="font-semibold text-violet-700">
                {progress.week ? `Semana ${progress.week}` : 'Cronograma'}
              </span>
              <span className="text-slate-400">
                {progress.sent}/{progress.total} enviadas
              </span>
              {progress.status === 'paused' && (
                <span className="text-amber-600 font-semibold">· pausado</span>
              )}
              {progress.certificateIssued && (
                <span title="Certificado de Acolhimento emitido" className="ml-auto">🏅</span>
              )}
            </div>
            <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-violet-500 rounded-full transition-all"
                style={{ width: `${Math.round((progress.sent / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
            {progress.errors > 0 && (
              <p className="text-[10px] text-red-500 mt-0.5">{progress.errors} falha(s) de envio</p>
            )}
          </div>
        )}

        {/* Title/subtitle */}
        {card.title && card.title !== personName && (
          <p className="text-xs text-slate-500 mb-1 truncate">{card.title}</p>
        )}

        {/* Responsible */}
        {card.users?.full_name && (
          <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
            <User className="w-3 h-3" />{card.users.full_name}
          </p>
        )}

        {/* Church */}
        {card.churches?.name && (
          <p className="text-xs text-slate-400 mb-1 flex items-center gap-1 truncate">
            <Heart className="w-3 h-3 flex-shrink-0" />{card.churches.name}
          </p>
        )}

        {/* Footer: date + quick actions */}
        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100">
          <span className={`text-xs ${isOverdue ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>
            {card.sla_date ? new Date(card.sla_date).toLocaleDateString('pt-BR') : new Date(card.created_at).toLocaleDateString('pt-BR')}
          </span>
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            {card.phone && (
              <button onClick={(e) => { e.stopPropagation(); window.open(`https://wa.me/${card.phone?.replace(/\D/g,'')}`, '_blank'); }}
                className="p-1 rounded hover:bg-green-50 hover:text-green-600 text-slate-400 transition-colors">
                <MessageCircle className="w-3 h-3" />
              </button>
            )}
            {card.phone && (
              <button onClick={(e) => { e.stopPropagation(); window.open(`tel:${card.phone}`, '_blank'); }}
                className="p-1 rounded hover:bg-blue-50 hover:text-blue-600 text-slate-400 transition-colors">
                <Phone className="w-3 h-3" />
              </button>
            )}
            {card.email && (
              <button onClick={(e) => { e.stopPropagation(); window.open(`mailto:${card.email}`, '_blank'); }}
                className="p-1 rounded hover:bg-purple-50 hover:text-purple-600 text-slate-400 transition-colors">
                <Mail className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Coluna do Kanban ─────────────────────────────────────────────────────────

function KanbanColumn({
  column,
  cards,
  onDragOver,
  onDrop,
  onDragStart,
  onCardClick,
  onStar,
  onNewCard,
  onAttachJourney,
  onRemoveJourney,
  progressMap,
}: {
  column: PastoralPipelineColumn;
  cards: PastoralAttendance[];
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, column: PastoralPipelineColumn) => void;
  onDragStart: (e: React.DragEvent, card: PastoralAttendance) => void;
  onCardClick: (card: PastoralAttendance) => void;
  onStar: (card: PastoralAttendance) => void;
  onNewCard: (column: PastoralPipelineColumn) => void;
  onAttachJourney: (cards: PastoralAttendance[], title: string) => void;
  onRemoveJourney: (cards: PastoralAttendance[], label: string) => void;
  progressMap: Record<string, JourneyProgress>;
}) {
  const [isDragOver, setIsDragOver] = useState(false);

  return (
    <div className="flex flex-col w-full sm:w-72 sm:max-w-[18rem] flex-shrink-0">
      {/* Column header — compact, secretaria style */}
      <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg mb-2">
        <span style={{ color: column.color }}>
          <ColumnIcon columnKey={column.column_key} />
        </span>
        <span className="font-semibold text-slate-700 text-sm flex-1 truncate">
          {column.name}
        </span>
        <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
          {cards.length}
        </span>
        <button className="p-0.5 rounded hover:bg-slate-100 text-slate-400">
          <Search className="w-3.5 h-3.5" />
        </button>
        {/* ⋯ da coluna: anexa ou remove o cronograma dos cards visíveis nela */}
        <DotsMenu title={`Ações da coluna ${column.name}`}>
          {(close) => {
            const comCronograma = cards.filter((c) => progressMap[c.id]);
            return (
              <>
                <MenuItem
                  icon={<CalendarClock className="w-4 h-4 text-violet-500" />}
                  label="Anexar cronograma à coluna"
                  hint={`${cards.length} atendimento(s) desta coluna`}
                  disabled={!cards.length}
                  onClick={() => { close(); onAttachJourney(cards, `Cronograma · coluna ${column.name}`); }}
                />
                <MenuItem
                  icon={<CalendarX className="w-4 h-4 text-rose-500" />}
                  label="Remover cronograma da coluna"
                  hint={
                    comCronograma.length
                      ? `${comCronograma.length} com cronograma anexado`
                      : 'nenhum card desta coluna tem cronograma'
                  }
                  disabled={!comCronograma.length}
                  onClick={() => {
                    close();
                    onRemoveJourney(comCronograma, `coluna ${column.name}`);
                  }}
                />
              </>
            );
          }}
        </DotsMenu>
      </div>

      {/* Cards area */}
      <div
        className={`flex flex-col gap-2 flex-1 min-h-[120px] rounded-lg p-1.5 transition-all ${
          isDragOver ? 'bg-blue-50 border-2 border-dashed border-blue-300' : 'bg-slate-100/60'
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); onDragOver(e); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => { setIsDragOver(false); onDrop(e, column); }}
      >
        {cards.map((card) => (
          <AttendanceCard
            key={card.id}
            card={card}
            progress={progressMap[card.id]}
            onDragStart={onDragStart}
            onClick={onCardClick}
            onStar={onStar}
            onAttachJourney={(c) => onAttachJourney([c], 'Anexar cronograma')}
            onRemoveJourney={(c) => onRemoveJourney([c], 'este atendimento')}
          />
        ))}

        {/* Add card button */}
        {(column.column_key === 'todo' || column.column_key === 'doing') && (
          <Permissao chave="pastoral_visits.pastoral_kanban.novo_atendimento" rotulo="Novo atendimento — Pastoral Kanban" herda="pastoral_visits.view">
            <button
              onClick={() => onNewCard(column)}
              className="flex items-center gap-1.5 px-3 py-2 rounded border-2 border-dashed border-slate-200 text-slate-400 hover:border-green-300 hover:text-green-600 hover:bg-white transition-all text-sm"
            >
              <Plus className="w-4 h-4" />
              Novo atendimento
            </button>
          </Permissao>
        )}
      </div>
    </div>
  );
}
// ─── Componente principal ─────────────────────────────────────────────────────

export default function PastoralKanban() {
  const churchId = getCurrentChurchId();
  const queryClient = useQueryClient();

  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('mrm_user') || '{}');
    } catch {
      return {};
    }
  }, []);
  // ── Escopo desta tela (regra própria do Pipeline Pastoral) ──────────────────
  // master  → todas as igrejas do SEU campo (mesmo estando lotado na sede);
  //           sem campo definido, enxerga tudo.
  // demais  → SOMENTE a própria igreja, inclusive quem tem nível campo
  //           (ex.: secretário da sede vê só a sede).
  const isMaster = user.profileType === 'master';

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<AttendanceType | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<Priority | 'all'>('all');
  // grupo de chegada e fase do cronograma — filtros do acompanhamento
  const [filterProfile, setFilterProfile] = useState<PersonProfile | 'all' | 'none'>('all');
  const [filterWeek, setFilterWeek] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const _now = new Date();
  const _firstDay = new Date(_now.getFullYear(), _now.getMonth(), 1).toISOString().slice(0, 10);
  const _lastDay = new Date(_now.getFullYear(), _now.getMonth() + 1, 0).toISOString().slice(0, 10);
  const [dateFrom, setDateFrom] = useState(_firstDay);
  const [dateTo, setDateTo] = useState(_lastDay);
  const [selectedRegionals, setSelectedRegionals] = useState<string[]>([]);
  const [filterChurchId, setFilterChurchId] = useState<string>(() => {
    try {
      const u = JSON.parse(localStorage.getItem('mrm_user') || '{}');
      // quem não é master fica travado na própria igreja
      if (u.profileType !== 'master' && u.churchId) {
        return u.churchId;
      }
    } catch {}
    return '';
  });
  const [showRegionalDropdown, setShowRegionalDropdown] = useState(false);
  const [showChurchDropdown, setShowChurchDropdown] = useState(false);
  const regionalDropdownRef = useRef<HTMLDivElement>(null);
  const churchDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click (bubble phase + contains check)
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (regionalDropdownRef.current && !regionalDropdownRef.current.contains(e.target as Node)) {
        setShowRegionalDropdown(false);
      }
      if (churchDropdownRef.current && !churchDropdownRef.current.contains(e.target as Node)) {
        setShowChurchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);
  const [selectedCard, setSelectedCard] = useState<PastoralAttendance | null>(null);
  const [newCardColumn, setNewCardColumn] = useState<PastoralPipelineColumn | null>(null);
  // cards a anexar ao cronograma (1 pelo ⋯ do card, N pelo ⋯ da coluna)
  const [journeyTarget, setJourneyTarget] = useState<{ cards: PastoralAttendance[]; title: string } | null>(null);
  // remoção do cronograma: um card ou todos os da coluna que tenham cronograma
  const [journeyRemoveTarget, setJourneyRemoveTarget] = useState<
    { cards: PastoralAttendance[]; label: string } | null
  >(null);
  const [isPrinting, setIsPrinting] = useState(false);

  const dragCardRef = useRef<PastoralAttendance | null>(null);

  // Regionais + Churches queries for filters with tenant isolation
  const { data: regionais = [] } = useQuery({
    queryKey: ['regionais-list', user],
    queryFn: async () => {
      let q = supabase.from('regionais').select('id, name').order('name');
      // o campo do usuário manda — inclusive para o master (ele vê o campo dele,
      // não o sistema inteiro)
      if (user.campoId) {
        q = q.eq('campo_id', user.campoId);
      }
      const { data } = await q;
      return (data ?? []) as { id: string; name: string }[];
    },
    staleTime: 60_000,
  });

  const { data: allChurches = [] } = useQuery({
    queryKey: ['churches-by-regionals', selectedRegionals, user],
    queryFn: async () => {
      let q = supabase.from('churches').select('id, name, regional_id').order('name');
      if (selectedRegionals.length > 0) {
        q = q.in('regional_id', selectedRegionals);
      } else if (user.campoId) {
        // igrejas do campo do usuário — vale também para o master, para não
        // listar igreja de outro campo (ex.: Curitiba para quem é de Campinas)
        const { data: regionaisOfCampo } = await supabase
          .from('regionais')
          .select('id')
          .eq('campo_id', user.campoId);
        const regIds = regionaisOfCampo?.map((r) => r.id) || [];
        q = q.in('regional_id', regIds);
      }
      const { data } = await q.limit(500);
      return (data ?? []) as { id: string; name: string; regional_id: string }[];
    },
    staleTime: 30_000,
  });

  // Igreja de referência do quadro. O master pode não ter igreja vinculada
  // (acontece ao trocar de campo), então caímos na igreja filtrada ou na
  // primeira do campo — as 4 colunas são iguais em qualquer igreja.
  const boardChurchId = filterChurchId || churchId || (isMaster ? allChurches[0]?.id : null) || null;
  // Igrejas que o quadro pode ler: master = campo inteiro; demais = a sua.
  const scopeChurchIds = isMaster ? allChurches.map((c) => c.id) : churchId ? [churchId] : [];

  // Queries
  const { data: columns = [], isLoading: loadingColumns } = useQuery({
    queryKey: ['pastoral-kanban-columns', boardChurchId],
    enabled: !!boardChurchId,
    queryFn: () => listPastoralColumns(boardChurchId!),
    staleTime: 30_000,
  });

  // Cada igreja tem o seu próprio jogo de colunas. Como o quadro desenha as
  // colunas de UMA igreja e pode mostrar cards de várias, o encaixe é feito
  // pela chave da coluna (todo/doing/done/cancelled), não pelo id.
  const { data: scopeColumns = [] } = useQuery({
    queryKey: ['pastoral-kanban-columns-scope', scopeChurchIds],
    enabled: scopeChurchIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from('pastoral_pipeline_columns')
        .select('id, church_id, column_key')
        .in('church_id', scopeChurchIds);
      return (data ?? []) as { id: string; church_id: string; column_key: ColumnKey }[];
    },
    staleTime: 60_000,
  });

  const columnKeyById = useMemo(
    () => new Map(scopeColumns.map((c) => [c.id, c.column_key])),
    [scopeColumns],
  );
  const columnIdByChurchKey = useMemo(
    () => new Map(scopeColumns.map((c) => [`${c.church_id}:${c.column_key}`, c.id])),
    [scopeColumns],
  );
  const STATUS_TO_COLUMN_KEY: Record<string, ColumnKey> = {
    open: 'todo', doing: 'doing', done: 'done', cancelled: 'cancelled',
  };
  /** Chave da coluna onde o card deve aparecer (cai no status se a coluna sumiu). */
  const cardColumnKey = useCallback(
    (card: PastoralAttendance): ColumnKey | null =>
      (card.column_id ? columnKeyById.get(card.column_id) : null) ?? STATUS_TO_COLUMN_KEY[card.status] ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columnKeyById],
  );

  const { data: allCards = [], isLoading: loadingCards } = useQuery({
    queryKey: ['pastoral-kanban-cards', churchId, filterChurchId, search, filterType, filterPriority, scopeChurchIds, isMaster],
    enabled: isMaster ? !!filterChurchId || scopeChurchIds.length > 0 : !!churchId,
    queryFn: () => {
      // uma igreja selecionada no filtro (ou usuário comum) → busca direta
      const single = filterChurchId || (isMaster ? '' : churchId);
      if (single) {
        return listPastoralAttendances({
          churchId: single,
          search,
          attendanceType: filterType,
          priority: filterPriority,
        });
      }
      // master sem filtro → todas as igrejas do campo. Lista vazia jamais pode
      // virar "sem filtro", senão vazaria card de outro campo.
      if (!scopeChurchIds.length) return [];
      return listPastoralAttendances({
        churchIds: scopeChurchIds,
        search,
        attendanceType: filterType,
        priority: filterPriority,
      });
    },
    staleTime: 10_000,
  });

  // Badges do topo: contadas a partir do que está em vista. Antes vinham de uma
  // query presa a uma única igreja, o que não fecha com o master vendo o campo.
  const summary = useMemo(() => {
    const now = new Date();
    const openish = (s: string) => s !== 'done' && s !== 'cancelled';
    return {
      open: allCards.filter((c) => c.status === 'open').length,
      doing: allCards.filter((c) => c.status === 'doing').length,
      done: allCards.filter((c) => c.status === 'done').length,
      cancelled: allCards.filter((c) => c.status === 'cancelled').length,
      overdue: allCards.filter((c) => c.sla_date && new Date(c.sla_date) < now && openish(c.status)).length,
      urgent: allCards.filter((c) => c.priority === 'urgent' && openish(c.status)).length,
    };
  }, [allCards]);

  // Move mutation
  const moveMutation = useMutation({
    mutationFn: movePastoralAttendance,
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-summary'] });

      // Trigger status_changed notification
      const statusMap: Record<ColumnKey, string> = {
        todo: 'open',
        doing: 'doing',
        done: 'done',
        cancelled: 'cancelled',
      };

      const newStatus = statusMap[variables.targetColumnKey];
      void fetch('/api/pastoral/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'status_changed',
          attendanceId: variables.attendanceId,
          newStatus,
        }),
      }).catch((err) => {
        console.error('Failed to trigger status_changed notification:', err);
      });
    },
  });

  // Star mutation
  const starMutation = useMutation({
    mutationFn: ({ id, is_starred }: { id: string; is_starred: boolean }) =>
      updatePastoralAttendance(id, { is_starred }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] }),
  });

  // Seleção em massa (visão de tabela) + exclusão em cascata
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<string[] | null>(null);

  const deleteMutation = useMutation({
    mutationFn: bulkDeletePastoralAttendances,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-summary'] });
      setSelectedIds(new Set());
      setDeleteTarget(null);
    },
  });

  // Remover o cronograma anexado: apaga a inscrição de quem ainda não recebeu
  // nada e, para quem já recebeu, cancela a fila e desliga do card preservando o
  // histórico (a decisão é do endpoint — ver DELETE /api/pastoral/journeys/enroll).
  const removeJourneyMutation = useMutation({
    mutationFn: async (cards: PastoralAttendance[]) => {
      const token = localStorage.getItem('mrm_token') ?? '';
      const res = await fetch('/api/pastoral/journeys/enroll', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ attendanceIds: cards.map((c) => c.id) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Falha ao remover o cronograma');
      return data as { removed: number; detached: number; cancelledPending: number };
    },
    onSuccess: (data) => {
      const total = data.removed + data.detached;
      toast.success(
        `Cronograma removido de ${total} atendimento(s)` +
          (data.cancelledPending ? ` · ${data.cancelledPending} mensagem(ns) pendente(s) cancelada(s)` : '')
      );
      if (data.detached) {
        toast.info(`${data.detached} tinha(m) mensagem já enviada — o histórico segue na aba Envios.`);
      }
      void queryClient.invalidateQueries({ queryKey: ['pastoral-journey-progress'] });
      void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
      setJourneyRemoveTarget(null);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Falha ao remover o cronograma');
    },
  });

  const isLoading = loadingColumns || loadingCards;

  // Apply date + regional filter client-side (kanban + table)
  const regionalChurchIds = selectedRegionals.length > 0
    ? new Set(allChurches.map((c) => c.id))
    : null;
  const dateFilteredCards = allCards.filter((c) => {
    if (dateFrom && new Date(c.created_at) < new Date(dateFrom)) return false;
    if (dateTo && new Date(c.created_at) > new Date(dateTo + 'T23:59:59')) return false;
    if (regionalChurchIds && !filterChurchId && !regionalChurchIds.has(c.church_id)) return false;
    return true;
  });
  // ── Andamento do cronograma por card (semana + nº de mensagens enviadas) ──
  const { data: progressMap = {} } = useQuery<Record<string, JourneyProgress>>({
    queryKey: ['pastoral-journey-progress', churchId, dateFilteredCards.length],
    enabled: dateFilteredCards.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const token = localStorage.getItem('mrm_token') ?? '';
      const ids = dateFilteredCards.map((c) => c.id).join(',');
      const res = await fetch(`/api/pastoral/journeys/progress?attendanceIds=${ids}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return {};
      const data = await res.json();
      return (data.progress ?? {}) as Record<string, JourneyProgress>;
    },
  });

  // filtros do acompanhamento: grupo de chegada e fase (semana) do cronograma
  const journeyFilteredCards = dateFilteredCards.filter((c) => {
    if (filterProfile === 'none' && c.person_profile) return false;
    if (filterProfile !== 'all' && filterProfile !== 'none' && c.person_profile !== filterProfile) {
      return false;
    }
    if (filterWeek !== 'all') {
      const prog = progressMap[c.id];
      if (filterWeek === 'sem') return !prog;
      if (filterWeek === 'concluido') return prog?.status === 'completed';
      if (!prog) return false;
      return String(prog.week ?? '') === filterWeek;
    }
    return true;
  });

  const tableCards = journeyFilteredCards;

  // Limpa a seleção quando os filtros mudam a lista de cards visíveis na tabela
  useEffect(() => {
    setSelectedIds((prev) => {
      const visibleIds = new Set(tableCards.map((c) => c.id));
      const next = new Set(Array.from(prev).filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableCards]);

  const allTableSelected = tableCards.length > 0 && selectedIds.size === tableCards.length;
  const toggleSelectAll = () => {
    setSelectedIds(allTableSelected ? new Set() : new Set(tableCards.map((c) => c.id)));
  };
  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  async function handlePrintPipeline() {
    if (dateFilteredCards.length === 0) {
      toast.warning("Não há atendimentos para imprimir com os filtros aplicados.");
      return;
    }

    try {
      setIsPrinting(true);

      // Fetch details for all cards in parallel
      const cardsWithDetails = await Promise.all(
        dateFilteredCards.map(async (card) => {
          const [notes, activities, timeline] = await Promise.all([
            listPastoralNotes(card.id).catch(() => []),
            listPastoralActivities(card.id).catch(() => []),
            listPastoralTimeline(card.id).catch(() => []),
          ]);
          return {
            ...card,
            notesList: notes,
            activitiesList: activities,
            timelineList: timeline,
          };
        })
      );

      const printDate = new Date().toLocaleDateString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });

      // Build HTML content
      let htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Relatório do Pipeline Pastoral</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 10px; color: #1e293b; padding: 15px; background: white; }
    .header { border-bottom: 2px solid #22c55e; padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .header-title { font-size: 16px; font-weight: bold; color: #1e293b; text-transform: uppercase; }
    .header-sub { font-size: 9px; color: #64748b; margin-top: 3px; }
    .header-brand { font-size: 10px; font-weight: bold; color: #22c55e; }
    
    .card-section { margin-bottom: 25px; page-break-inside: avoid; border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; background: #fff; }
    .card-header-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; }
    .card-person { font-size: 14px; font-weight: bold; color: #0f172a; text-transform: uppercase; }
    .card-type-badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 8px; font-weight: bold; text-transform: uppercase; margin-top: 3px; }
    
    .card-meta-grid { display: grid; grid-template-cols: repeat(4, 1fr); gap: 8px; font-size: 9.5px; color: #334155; margin-bottom: 8px; }
    .meta-item { background: #f8fafc; padding: 6px; border-radius: 4px; border: 1px solid #f1f5f9; }
    .meta-label { font-weight: bold; color: #64748b; font-size: 8px; text-transform: uppercase; display: block; margin-bottom: 2px; }
    
    .card-notes-desc { background: #fdfdfd; border-left: 3px solid #cbd5e1; padding: 8px; font-size: 9.5px; color: #334155; margin-top: 10px; white-space: pre-wrap; }
    
    .sub-section { margin-top: 15px; }
    .sub-section-title { font-size: 10px; font-weight: bold; color: #334155; text-transform: uppercase; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9px; }
    th, td { border: 1px solid #e2e8f0; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: bold; color: #475569; text-transform: uppercase; font-size: 8px; }
    tr:nth-child(even) td { background: #fafafa; }
    .empty-text { font-style: italic; color: #94a3b8; font-size: 9px; padding: 4px 0; }
    
    .page-break { page-break-after: always; }
    @media print {
      body { padding: 0; }
      .page-break { page-break-after: always; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="header-title">Relatório de Atendimentos Pastorais</h1>
      <p class="header-sub">Filtros aplicados · Gerado em: ${printDate}</p>
    </div>
    <div class="header-brand">SISTEMA MRM</div>
  </div>
`;

      const typeLabels: Record<string, string> = {
        visita_pastoral: 'Visita Pastoral',
        aconselhamento: 'Aconselhamento',
        discipulado: 'Discipulado',
        pedido_oracao: 'Pedido de Oração',
        followup: 'Follow-up',
        emergencial: 'Atendimento Emergencial',
        reconciliacao: 'Reconciliação',
        familiar: 'Atendimento Familiar',
        jovem: 'Atendimento Jovem',
        infantil: 'Atendimento Infantil',
        financeiro: 'Atendimento Financeiro',
        ministerial: 'Atendimento Ministerial',
        online: 'Atendimento Online',
        presencial: 'Atendimento Presencial',
        casamento: 'Casamento',
        apresentacao_criancas: 'Apresentação de Crianças'
      };

      const priorityLabels: Record<string, string> = {
        low: 'Baixa',
        normal: 'Normal',
        high: 'Alta',
        urgent: 'Urgente'
      };

      const activityTypeLabels: Record<string, string> = {
        visit: 'Visita',
        call: 'Ligação',
        meeting: 'Reunião',
        prayer: 'Oração',
        counseling: 'Aconselhamento',
        other: 'Outro'
      };

      cardsWithDetails.forEach((card, index) => {
        const personName = card.members?.full_name || card.visitor_name || card.title || 'Sem identificação';
        const columnName = columns.find(c => c.column_key === cardColumnKey(card))?.name || 'Sem coluna';
        const typeColor = ATTENDANCE_TYPE_COLORS[card.attendance_type] ?? '#6366f1';
        const typeLabel = typeLabels[card.attendance_type] || card.attendance_type;

        htmlContent += `
        <div class="card-section ${index < cardsWithDetails.length - 1 ? 'page-break' : ''}">
          <div class="card-header-row">
            <div>
              <h2 class="card-person">${personName}</h2>
              <span class="card-type-badge" style="background-color: ${typeColor}15; color: ${typeColor};">${typeLabel}</span>
            </div>
            <div style="text-align: right; font-size: 9px; color: #64748b;">
              <strong>Abertura:</strong> ${new Date(card.created_at).toLocaleDateString('pt-BR')}
            </div>
          </div>
          
          <div class="card-meta-grid">
            <div class="meta-item">
              <span class="meta-label">Status</span>
              <strong>${columnName}</strong>
            </div>
            <div class="meta-item">
              <span class="meta-label">Prioridade</span>
              <strong>${priorityLabels[card.priority] || card.priority}</strong>
            </div>
            <div class="meta-item">
              <span class="meta-label">Responsável</span>
              <strong>${card.users?.full_name || 'Sem responsável'}</strong>
            </div>
            <div class="meta-item">
              <span class="meta-label">Congregação</span>
              <strong>${card.churches?.name || 'Sem congregação'}</strong>
            </div>
          </div>

          <div class="card-meta-grid" style="grid-template-cols: 1fr 1fr; margin-top: 5px;">
            <div class="meta-item">
              <span class="meta-label">WhatsApp / Telefone</span>
              <strong>${card.phone || '—'}</strong>
            </div>
            <div class="meta-item">
              <span class="meta-label">E-mail</span>
              <strong>${card.email || '—'}</strong>
            </div>
          </div>

          ${card.notes ? `
          <div class="card-notes-desc">
            <strong>Notas/Descrição Inicial:</strong><br/>${card.notes}
          </div>
          ` : ''}

          <!-- NOTAS -->
          <div class="sub-section">
            <h3 class="sub-section-title">Notas / Comentários (${card.notesList.length})</h3>
            ${card.notesList.length === 0 ? '<p class="empty-text">Nenhuma nota cadastrada.</p>' : `
            <table>
              <thead>
                <tr>
                  <th style="width: 15%">Data</th>
                  <th style="width: 25%">Autor</th>
                  <th>Conteúdo</th>
                </tr>
              </thead>
              <tbody>
                ${card.notesList.map((n: any) => `
                  <tr>
                    <td>${new Date(n.created_at).toLocaleDateString('pt-BR')}</td>
                    <td>${n.users?.full_name || '—'}</td>
                    <td>${n.content}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            `}
          </div>

          <!-- ATIVIDADES -->
          <div class="sub-section">
            <h3 class="sub-section-title">Atividades Agendadas (${card.activitiesList.length})</h3>
            ${card.activitiesList.length === 0 ? '<p class="empty-text">Nenhuma atividade registrada.</p>' : `
            <table>
              <thead>
                <tr>
                  <th style="width: 15%">Data/SLA</th>
                  <th style="width: 15%">Tipo</th>
                  <th style="width: 30%">Título</th>
                  <th style="width: 15%">Status</th>
                  <th>Descrição</th>
                </tr>
              </thead>
              <tbody>
                ${card.activitiesList.map((act: any) => `
                  <tr>
                    <td>${act.scheduled_date ? new Date(act.scheduled_date).toLocaleDateString('pt-BR') : '—'}</td>
                    <td>${activityTypeLabels[act.activity_type] || act.activity_type}</td>
                    <td>${act.title}</td>
                    <td>${act.completed ? 'Concluída' : 'Pendente'}</td>
                    <td>${act.description || '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            `}
          </div>

          <!-- LINHA DO TEMPO -->
          <div class="sub-section">
            <h3 class="sub-section-title">Linha do Tempo / Histórico de Movimentações (${card.timelineList.length})</h3>
            ${card.timelineList.length === 0 ? '<p class="empty-text">Nenhuma movimentação registrada.</p>' : `
            <table>
              <thead>
                <tr>
                  <th style="width: 20%">Data/Hora</th>
                  <th style="width: 15%">Tipo</th>
                  <th>Descrição</th>
                </tr>
              </thead>
              <tbody>
                ${card.timelineList.map((t: any) => `
                  <tr>
                    <td>${new Date(t.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>${t.event_type.toUpperCase()}</td>
                    <td>${t.description}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            `}
          </div>
        </div>
        `;
      });

      htmlContent += `
</body>
</html>
      `;

      // Print in hidden iframe
      const printFrame = document.createElement('iframe');
      printFrame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;';
      document.body.appendChild(printFrame);
      const fw = printFrame.contentWindow!;
      fw.document.open();
      fw.document.write(htmlContent);
      fw.document.close();

      const cleanup = () => {
        if (document.body.contains(printFrame)) printFrame.remove();
      };
      window.addEventListener('focus', cleanup, { once: true });
      fw.focus();
      fw.print();
    } catch (error) {
      console.error("Failed to generate pipeline printout:", error);
      toast.error("Erro ao gerar a visualização de impressão. Tente novamente.");
    } finally {
      setIsPrinting(false);
    }
  }

  // Group cards by column (respecting date filter + filtros do cronograma)
  const cardsByColumn = columns.reduce<Record<string, PastoralAttendance[]>>((acc, col) => {
    acc[col.id] = journeyFilteredCards.filter((c) => cardColumnKey(c) === col.column_key);
    return acc;
  }, {});

  // Drag handlers
  const handleDragStart = useCallback((e: React.DragEvent, card: PastoralAttendance) => {
    dragCardRef.current = card;
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetColumn: PastoralPipelineColumn) => {
      e.preventDefault();
      const card = dragCardRef.current;
      if (!card) return;
      // o destino é a coluna equivalente NA IGREJA DO CARD, não a coluna
      // desenhada na tela (que é de outra igreja quando o master vê o campo)
      const targetColumnId =
        columnIdByChurchKey.get(`${card.church_id}:${targetColumn.column_key}`) ?? targetColumn.id;
      if (card.column_id === targetColumnId) return;

      moveMutation.mutate({
        attendanceId: card.id,
        targetColumnId,
        targetColumnKey: targetColumn.column_key,
        targetColumnName: targetColumn.name,
        // a igreja é a do card — com o master vendo o campo inteiro, a do
        // usuário não serve (e pode nem existir)
        churchId: card.church_id || boardChurchId!,
      });

      dragCardRef.current = null;
    },
    [moveMutation, boardChurchId, columnIdByChurchKey],
  );

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50">
      {/* ── Topbar ── */}
      <div className="flex-shrink-0 bg-white border-b border-slate-200 px-5 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center">
              <Heart className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">Pipeline de Atendimento Pastoral</h1>
              <p className="text-xs text-slate-500">Gestão pastoral centralizada em kanban</p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 justify-between sm:justify-end">
            <button
              onClick={() => void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] })}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
              title="Atualizar"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <Permissao chave="pastoral_visits.pastoral_kanban.imprimir_relatorio_do_pipeline" rotulo="Imprimir Relatório do Pipeline — Pastoral Kanban" herda="pastoral_visits.view">
              <button
                onClick={handlePrintPipeline}
                disabled={isPrinting}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
                title="Imprimir Relatório do Pipeline"
              >
                {isPrinting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                ) : (
                  <Printer className="w-4 h-4" />
                )}
              </button>
            </Permissao>
            {/* View mode toggle */}
            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
              <button
                onClick={() => setViewMode('kanban')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm transition-colors ${viewMode === 'kanban' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm transition-colors ${viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
            {columns.length > 0 && (
              <Permissao chave="pastoral_visits.pastoral_kanban.novo_atendimento_2" rotulo="Novo Atendimento — Pastoral Kanban" herda="pastoral_visits.view">
                <button
                  onClick={() => setNewCardColumn(columns.find((c) => c.column_key === 'todo') ?? columns[0])}
                  className="flex-shrink-0 flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-semibold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Novo Atendimento
                </button>
              </Permissao>
            )}
          </div>
        </div>

        {/* Métricas */}
        {summary && (
          <div className="flex items-center gap-4 mt-3 pt-3 border-t border-slate-100">
            <MetricBadge label="Por fazer" value={summary.open} color="#94a3b8" />
            <MetricBadge label="Fazendo" value={summary.doing} color="#3b82f6" />
            <MetricBadge label="Concluído" value={summary.done} color="#22c55e" />
            <MetricBadge label="Cancelado" value={summary.cancelled} color="#ef4444" />
            {summary.overdue > 0 && (
              <MetricBadge label="Atrasados" value={summary.overdue} color="#ef4444" icon={<AlertTriangle className="w-3 h-3" />} />
            )}
            {summary.urgent > 0 && (
              <MetricBadge label="Urgentes" value={summary.urgent} color="#f59e0b" icon={<AlertTriangle className="w-3 h-3" />} />
            )}
          </div>
        )}

        {/* Filtros — sempre visível, linha única */}
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative w-full sm:w-56 shrink-0">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar pessoa, título..."
                  className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 w-full"
                />
              </div>
              {/* Type */}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as AttendanceType | 'all')}
                className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 bg-white"
              >
                <option value="all">Todos os tipos</option>
                {(Object.entries(ATTENDANCE_TYPE_LABELS) as [AttendanceType, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
              {/* Priority */}
              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value as Priority | 'all')}
                className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 bg-white"
              >
                <option value="all">Todas as prioridades</option>
                <option value="urgent">Urgente</option>
                <option value="high">Alta</option>
                <option value="normal">Normal</option>
                <option value="low">Baixa</option>
              </select>
              {/* Grupo de chegada — os 3 tipos de pessoa do cronograma */}
              <select
                value={filterProfile}
                onChange={(e) => setFilterProfile(e.target.value as PersonProfile | 'all' | 'none')}
                title="Filtrar pelo grupo de chegada da pessoa"
                className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 bg-white"
              >
                <option value="all">Todos os grupos</option>
                {(Object.entries(PERSON_PROFILE_LABELS) as [PersonProfile, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
                <option value="none">Sem classificação</option>
              </select>
              {/* Fase do cronograma — em que semana a pessoa está */}
              <select
                value={filterWeek}
                onChange={(e) => setFilterWeek(e.target.value)}
                title="Filtrar pela fase do acompanhamento"
                className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 bg-white"
              >
                <option value="all">Todas as fases</option>
                <option value="1">Semana 1</option>
                <option value="2">Semana 2</option>
                <option value="3">Semana 3</option>
                <option value="4">Semana 4</option>
                <option value="concluido">Cronograma concluído</option>
                <option value="sem">Sem cronograma</option>
              </select>
              {/* Date range */}
              <div className="flex items-center gap-1 min-w-0">
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
                  className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 bg-white" />
                <ChevronRight className="w-3 h-3 text-slate-400 flex-shrink-0" />
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
                  className="min-w-0 w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 bg-white" />
              </div>

              {isMaster && (
                <>
                  {/* Regionais multi-select */}
                  <div className="relative" ref={regionalDropdownRef}>
                    <button
                      onClick={() => { setShowRegionalDropdown((v) => !v); setShowChurchDropdown(false); }}
                      className="flex items-center gap-2 w-full sm:min-w-[160px] text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 hover:border-slate-300"
                    >
                      <span className="flex-1 text-left truncate">
                        {selectedRegionals.length === 0
                          ? 'Todas as regionais'
                          : selectedRegionals.length === 1
                            ? (regionais.find((r) => r.id === selectedRegionals[0])?.name ?? '1 regional')
                            : `${selectedRegionals.length} regionais`}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    </button>
                    {showRegionalDropdown && (
                      <div className="absolute top-full left-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg w-56 overflow-hidden">
                        <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                          <span className="text-xs text-slate-500 flex-1 font-medium">regional</span>
                          <button onClick={() => setSelectedRegionals(regionais.map((r) => r.id))}
                            className="text-xs text-blue-600 hover:underline">Marcar todas</button>
                          <button onClick={() => setSelectedRegionals([])}
                            className="text-xs text-slate-500 hover:underline">Desmarcar</button>
                        </div>
                        <div className="max-h-56 overflow-y-auto">
                          {regionais.map((r) => {
                            const checked = selectedRegionals.includes(r.id);
                            return (
                              <label key={r.id}
                                className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm text-slate-700">
                                <input
                                  type="checkbox" checked={checked}
                                  onChange={() => {
                                    setSelectedRegionals((prev) =>
                                      checked ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                                    );
                                    setFilterChurchId('');
                                  }}
                                  className="rounded border-slate-300 accent-green-600"
                                />
                                {r.name}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Igrejas select */}
                  <div className="relative" ref={churchDropdownRef}>
                    <button
                      onClick={() => { setShowChurchDropdown((v) => !v); setShowRegionalDropdown(false); }}
                      className="flex items-center gap-2 w-full sm:min-w-[180px] text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 hover:border-slate-300"
                    >
                      <span className="flex-1 text-left truncate">
                        {filterChurchId
                          ? (allChurches.find((c) => c.id === filterChurchId)?.name ?? 'Igreja selecionada')
                          : 'Todos as Igrejas'}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    </button>
                    {showChurchDropdown && (
                      <div className="absolute top-full left-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg w-64 overflow-hidden">
                        <div className="max-h-60 overflow-y-auto">
                          <button
                            onClick={() => { setFilterChurchId(''); setShowChurchDropdown(false); }}
                            className={`flex items-center gap-2 w-full px-3 py-2.5 text-sm hover:bg-slate-50 text-left border-b border-slate-100 ${!filterChurchId ? 'text-green-700 font-semibold' : 'text-slate-700'}`}
                          >
                            {!filterChurchId && <Check className="w-3.5 h-3.5 text-green-600" />}
                            <span className={!filterChurchId ? '' : 'pl-5'}>Todos as Igrejas</span>
                          </button>
                          {allChurches.map((c) => (
                            <button key={c.id}
                              onClick={() => { setFilterChurchId(c.id); setShowChurchDropdown(false); }}
                              className={`flex items-center gap-2 w-full px-3 py-2.5 text-sm hover:bg-slate-50 text-left ${filterChurchId === c.id ? 'text-green-700 font-semibold' : 'text-slate-700'}`}
                            >
                              {filterChurchId === c.id && <Check className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />}
                              <span className={filterChurchId === c.id ? '' : 'pl-5'}>{c.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Limpar filtros */}
              {(search || filterType !== 'all' || filterPriority !== 'all' || (isMaster ? filterChurchId : filterChurchId !== user.churchId) || selectedRegionals.length > 0) && (
                <button
                  onClick={() => {
                    setSearch(''); setFilterType('all'); setFilterPriority('all');
                    setDateFrom(_firstDay); setDateTo(_lastDay);
                    setSelectedRegionals([]); setFilterChurchId(isMaster ? '' : (user.churchId || ''));
                  }}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-500 transition-colors ml-1"
                >
                  <X className="w-3 h-3" /> Limpar filtros
                </button>
              )}
            </div>
          </div>
      </div>

      {/* ── Board ── */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-full text-slate-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            Carregando pipeline pastoral...
          </div>
        ) : viewMode === 'kanban' ? (
          <div className="flex flex-col gap-4 p-5 h-full items-start overflow-x-auto overflow-y-auto sm:flex-row">
            {columns.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                cards={cardsByColumn[col.id] ?? []}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onDragStart={handleDragStart}
                onCardClick={setSelectedCard}
                onStar={(card) => starMutation.mutate({ id: card.id, is_starred: !card.is_starred })}
                onNewCard={setNewCardColumn}
                onAttachJourney={(cards, title) => setJourneyTarget({ cards, title })}
                onRemoveJourney={(cards, label) => setJourneyRemoveTarget({ cards, label })}
                progressMap={progressMap}
              />
            ))}
          </div>
        ) : (
          <>
            {/* ── Table View ── */}
            <div className="p-5">
              {selectedIds.size > 0 && (
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5">
                  <span className="text-sm font-medium text-red-700">
                    {selectedIds.size} selecionado{selectedIds.size === 1 ? '' : 's'}
                  </span>
                  <Permissao chave="pastoral_visits.pastoral_kanban.excluir_selecionados" rotulo="Excluir selecionados — Pastoral Kanban" herda="pastoral_visits.view">
                    <button
                      onClick={() => setDeleteTarget(Array.from(selectedIds))}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
                    >
                      <Trash2 className="w-4 h-4" /> Excluir selecionados
                    </button>
                  </Permissao>
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    Cancelar
                  </button>
                </div>
              )}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-[900px] w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50">
                        <th className="w-10 px-4 py-3">
                          <input
                            type="checkbox"
                            checked={allTableSelected}
                            onChange={toggleSelectAll}
                            className="w-4 h-4 accent-red-600"
                          />
                        </th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Pessoa</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Tipo</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Etapa</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Responsável</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Abertura</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">SLA</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wide">Prioridade</th>
                        <th className="w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {tableCards.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-12 text-slate-400">
                            Nenhum atendimento encontrado.
                          </td>
                        </tr>
                      ) : tableCards.map((card) => {
                        const personName = card.members?.full_name || card.visitor_name || card.title || '—';
                        const cardColumn = columns.find((c) => c.column_key === cardColumnKey(card));
                        const colName = cardColumn?.name ?? '—';
                        const colColor = cardColumn?.color ?? '#94a3b8';
                        const typeColor = ATTENDANCE_TYPE_COLORS[card.attendance_type] ?? '#6366f1';
                        const isOverdue = card.sla_date && new Date(card.sla_date) < new Date() && card.status !== 'done' && card.status !== 'cancelled';
                        return (
                          <tr key={card.id} onClick={() => setSelectedCard(card)}
                            className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors last:border-0">
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedIds.has(card.id)}
                                onChange={() => toggleSelectRow(card.id)}
                                className="w-4 h-4 accent-red-600"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-800 uppercase text-sm">{personName}</p>
                              {card.title && card.title !== personName && <p className="text-xs text-slate-400 truncate max-w-[200px]">{card.title}</p>}
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-xs font-semibold"
                                style={{ backgroundColor: `${typeColor}18`, color: typeColor }}>
                                {ATTENDANCE_TYPE_LABELS[card.attendance_type]}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-xs font-semibold"
                                style={{ backgroundColor: `${colColor}18`, color: colColor }}>
                                {colName}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600 text-xs">{card.users?.full_name ?? '—'}</td>
                            <td className="px-4 py-3 text-slate-500 text-xs">{new Date(card.created_at).toLocaleDateString('pt-BR')}</td>
                            <td className="px-4 py-3 text-xs">
                              {card.sla_date ? (
                                <span className={isOverdue ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                                  {new Date(card.sla_date).toLocaleDateString('pt-BR')}
                                </span>
                              ) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-xs font-semibold"
                                style={{ backgroundColor: `${PRIORITY_COLORS[card.priority]}18`, color: PRIORITY_COLORS[card.priority] }}>
                                {PRIORITY_LABELS[card.priority]}
                              </span>
                            </td>
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              <Permissao chave="pastoral_visits.pastoral_kanban.excluir_atendimento" rotulo="Excluir atendimento — Pastoral Kanban" herda="pastoral_visits.view">
                                <button
                                  onClick={() => setDeleteTarget([card.id])}
                                  title="Excluir atendimento"
                                  className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </Permissao>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Detail Drawer ── */}
      {selectedCard && (
        <PastoralAttendanceDetail
          attendanceId={selectedCard.id}
          columns={columns}
          onClose={() => setSelectedCard(null)}
          onMoved={() => {
            void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
            setSelectedCard(null);
          }}
        />
      )}

      {/* ── New Card Modal ── */}
      {newCardColumn && (
        <PastoralAttendanceNew
          column={newCardColumn}
          columns={columns}
          onClose={() => setNewCardColumn(null)}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
            void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-summary'] });
            setNewCardColumn(null);
          }}
        />
      )}

      {/* ── Anexar cronograma (card ou coluna inteira) ── */}
      {journeyTarget && (
        <AttachJourneyModal
          cards={journeyTarget.cards}
          title={journeyTarget.title}
          onClose={() => setJourneyTarget(null)}
          onDone={() => {
            void queryClient.invalidateQueries({ queryKey: ['pastoral-kanban-cards'] });
          }}
        />
      )}

      {/* ── Remover cronograma (card ou coluna) ── */}
      <ConfirmDialog
        open={journeyRemoveTarget !== null}
        title={
          journeyRemoveTarget?.cards.length === 1
            ? 'Remover o cronograma deste atendimento?'
            : `Remover o cronograma de ${journeyRemoveTarget?.cards.length ?? 0} atendimentos?`
        }
        message={(() => {
          const alvos = journeyRemoveTarget?.cards ?? [];
          const jaEnviaram = alvos.filter((c) => (progressMap[c.id]?.sent ?? 0) > 0).length;
          const pendentes = alvos.reduce((acc, c) => acc + (progressMap[c.id]?.pending ?? 0), 0);
          const partes = [
            `A fila que ainda não saiu é cancelada${pendentes ? ` (${pendentes} mensagem(ns))` : ''} e o card volta a poder receber outro cronograma.`,
          ];
          if (jaEnviaram) {
            partes.push(
              `${jaEnviaram} pessoa(s) já receberam mensagem — esse histórico é preservado e continua na aba Envios.`
            );
          }
          if (jaEnviaram < alvos.length) {
            partes.push(
              `${alvos.length - jaEnviaram} não receberam nada ainda: a inscrição é apagada por completo.`
            );
          }
          return partes.join(' ');
        })()}
        variant="warning"
        confirmLabel="Remover cronograma"
        loading={removeJourneyMutation.isPending}
        onConfirm={() =>
          journeyRemoveTarget && removeJourneyMutation.mutate(journeyRemoveTarget.cards)
        }
        onCancel={() => setJourneyRemoveTarget(null)}
      />

      {/* ── Confirmação de exclusão ── */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Excluir ${deleteTarget?.length === 1 ? 'atendimento' : `${deleteTarget?.length ?? 0} atendimentos`}?`}
        message="Essa ação é permanente e remove todo o histórico (notas, atividades, timeline) do(s) atendimento(s) selecionado(s). Não é possível desfazer."
        variant="danger"
        confirmLabel="Excluir"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function MetricBadge({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: number;
  color: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-slate-600">
      {icon ? <span style={{ color }}>{icon}</span> : <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />}
      <span>{label}:</span>
      <span className="font-bold" style={{ color }}>{value}</span>
    </div>
  );
}
