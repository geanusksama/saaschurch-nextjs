import { useEffect, useMemo, useRef, useState } from 'react';
import { CartoesTotais } from './CartoesTotais';
import { toast } from 'sonner';
import {
  ArrowUpDown,
  Building2,
  CalendarDays,
  Camera,
  ChevronLeft,
  CornerDownRight,
  Download,
  Eye,
  ExternalLink,
  FileSpreadsheet,
  Network,
  Image as ImageIcon,
  Link2,
  MapPin,
  MapPinned,
  Pencil,
  Plus,
  Printer,
  RotateCw,
  Search,
  Settings,
  SlidersHorizontal,
  FilterX,
  ChevronDown,
  CheckCircle2,
  PauseCircle,
  Trash2,
  Upload,
  UserRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from '../ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { ConfirmDialog } from './shared/ConfirmDialog';
import { PrintModal } from './shared/PrintModal';
import { printReport } from '../../lib/printReport';
import { LeaderReportModal } from './churches/LeaderReportModal';

import { apiBase } from '../../lib/apiBase';
import { CEP_MENSAGEM, type CepStatus } from '../../lib/buscaCep';
import { useCampoVisible } from '../../lib/campoVisibility';
import { buildAddressLabel, buildRouteEmbedUrl, buildRouteLink, formatKm, hasCoords, haversineKm } from '../../lib/geo';
import { MultiSelectDropdown } from './shared/MultiSelectDropdown';
import { Permissao } from '../../lib/permissoes/Permissao';

const getImageUrl = (photoUrl?: string) => {
  if (!photoUrl) return '';
  const url = photoUrl.toLowerCase();
  if (!url.includes('.jpg') && !url.includes('.jpeg') && !url.includes('.png') && !url.includes('.gif')) {
    return `${apiBase}/upload/convert-image/${encodeURIComponent(photoUrl)}`;
  }
  if (url.includes('.heic') || url.includes('.webp') || url.includes('.tiff') || url.includes('.bmp')) {
    return `${apiBase}/upload/convert-image/${encodeURIComponent(photoUrl)}`;
  }
  return photoUrl;
};

/** null = todos (sem filtro); lista = só os marcados. Lista vazia vale como todos. */
type ListaFiltro = string[] | null;

const UFS_BRASIL = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];

const initialFilters: {
  search: string;
  campoId: string;
  regionalIds: ListaFiltro;
  states: ListaFiltro;
  zones: ListaFiltro;
  /** 'host' (hospedeiras) | 'hosted' (anexas) | 'unlinked' (sem vinculo) */
  hosting: ListaFiltro;
  /** 'active' | 'inactive' — churches.status */
  status: ListaFiltro;
} = {
  search: '',
  campoId: '',
  regionalIds: null,
  states: null,
  zones: null,
  hosting: null,
  status: null,
};

const temFiltro = (lista: ListaFiltro): lista is string[] => Array.isArray(lista) && lista.length > 0;

const initialChurchForm = {
  id: '',
  campoId: '',
  regionalId: '',
  currentLeaderName: '',
  leaderRoll: '',
  hash: '',
  parentChurchId: '',
  headquartersId: '',
  entryDate: '',
  exitDate: '',
  code: '',
  name: '',
  plateName: '',
  documentType: 'CNPJ',
  documentNumber: '',
  foundedAt: '',
  addressZipcode: '',
  addressCity: '',
  addressState: '',
  addressNeighborhood: '',
  addressStreet: '',
  addressComplement: '',
  latitude: '',
  longitude: '',
  hasOwnTemple: false,
  isHost: false,
  zone: '',
  hostChurchId: '',
  notes: '',
  status: 'active',
};


const initialContactForm = {
  id: '',
  type: 'Telefone',
  name: '',
  value: '',
  notes: '',
  isPrimary: false,
};

const initialFunctionForm = {
  id: '',
  memberId: '',
  functionId: '',
  department: '',
  startDate: '',
  endDate: '',
  isActive: true,
  notes: '',
};

const initialLeaderChangeForm = {
  id: '',
  functionId: '',
  memberId: '',
  indicatedBy: '',
  changeReason: '',
  entryDate: '',
  // Datas de saída são manuais e opcionais: em branco = mandato em aberto.
  exitDate: '',
  previousExitDate: '',
  currentCash: '',
  averageIncome: '',
  averageExpense: '',
  maxIncome: '',
  totalMembers: '',
  totalWorkers: '',
  // Distância membro→igreja, em km. Editável: o cálculo é em linha reta e a
  // secretaria pode trocar pela rodoviária real.
  distanceKm: '',
  notes: '',
};

const initialRentForm = {
  id: '',
  city: '',
  address: '',
  amount: '',
  ownerName: '',
  ownerDocumentType: 'CPF',
  ownerDocumentNumber: '',
  paidAt: '',
  receiptUrl: '',
  notes: '',
  isActive: true,
};

const defaultVisibleColumns = {
  code: true,
  name: true,
  campo: true,
  regional: true,
  leader: true,
  zone: true,
  hostingLabel: true,
  city: true,
  state: true,
  status: true,
  actions: true,
};

const pageSizeOptions = [10, 25, 50, 100];
const detailPageSizeOptions = [5, 10, 20, 50];
const departmentSuggestions = ['Dirigência', 'Pastoral', 'Jovens', 'Adolescentes', 'CIBE', 'Infantil', 'Louvor', 'Intercessão'];

function normalizeText(value: any) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function sortRows(rows: any, sortConfig: any) {
  const sorted = [...rows];
  sorted.sort((left, right) => {
    const leftValue = left[sortConfig.key] ?? '';
    const rightValue = right[sortConfig.key] ?? '';
    const comparison = String(leftValue).localeCompare(String(rightValue), 'pt-BR', {
      numeric: true,
      sensitivity: 'base',
    });

    return sortConfig.direction === 'asc' ? comparison : -comparison;
  });

  return sorted;
}

function sortCollection(rows: any, sortConfig: any, accessorMap: any = {}) {
  const sorted = [...rows];
  sorted.sort((left, right) => {
    const accessor = accessorMap[sortConfig.key];
    const leftValue = accessor ? accessor(left) : left?.[sortConfig.key];
    const rightValue = accessor ? accessor(right) : right?.[sortConfig.key];

    if (leftValue === rightValue) return 0;
    if (leftValue == null || leftValue === '') return sortConfig.direction === 'asc' ? 1 : -1;
    if (rightValue == null || rightValue === '') return sortConfig.direction === 'asc' ? -1 : 1;

    const leftNumber = Number(leftValue);
    const rightNumber = Number(rightValue);
    const bothNumeric = Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && String(leftValue).trim() !== '' && String(rightValue).trim() !== '';

    const comparison = bothNumeric
      ? leftNumber - rightNumber
      : String(leftValue).localeCompare(String(rightValue), 'pt-BR', { numeric: true, sensitivity: 'base' });

    return sortConfig.direction === 'asc' ? comparison : -comparison;
  });

  return sorted;
}

function isDateWithinRange(value: any, from: any, to: any) {
  const current = toDateInputValue(value);
  if (!current) return !from && !to;
  if (from && current < from) return false;
  if (to && current > to) return false;
  return true;
}

function paginateRows(rows: any, page: any, pageSize: any) {
  const start = (page - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

function formatDateLabel(value: any) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('pt-BR');
}

function formatCurrency(value: any) {
  if (value === null || value === undefined || value === '') return '-';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '-';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parsed);
}

function parseCurrencyInput(value: any) {
  if (value === null || value === undefined) return null;
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return null;
  return Number(digits) / 100;
}

function formatCurrencyInput(value: any) {
  const parsed = parseCurrencyInput(value);
  if (parsed === null) return '';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parsed);
}

function memberMatchesQuery(member: any, query: any) {
  const normalizedQuery = normalizeText(query).trim();
  if (!normalizedQuery) return true;
  if (/^\d+$/.test(normalizedQuery)) return String(member.rol || '') === normalizedQuery;
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const parts = normalizeText(member.fullName || '').split(/\s+/).filter(Boolean);
  return terms.every((term) => parts.some((part) => part.startsWith(term)));
}

function buildGoogleMapsEmbedUrl(form: any) {
  const hasCoordinates = form.latitude && form.longitude;
  if (hasCoordinates) {
    return `https://www.google.com/maps?q=${encodeURIComponent(`${form.latitude},${form.longitude}`)}&z=16&output=embed`;
  }

  const address = [form.addressStreet, form.addressNeighborhood, form.addressCity, form.addressState, form.addressZipcode, 'Brasil']
    .filter(Boolean)
    .join(', ')
    .trim();

  return address ? `https://www.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed` : '';
}

function buildGoogleMapsLink(form: any) {
  const hasCoordinates = form.latitude && form.longitude;
  if (hasCoordinates) {
    return `https://www.google.com/maps?q=${encodeURIComponent(`${form.latitude},${form.longitude}`)}`;
  }

  const address = [form.addressStreet, form.addressNeighborhood, form.addressCity, form.addressState, form.addressZipcode, 'Brasil']
    .filter(Boolean)
    .join(', ')
    .trim();

  return address ? `https://www.google.com/maps?q=${encodeURIComponent(address)}` : '';
}

function normalizeZipcode(value: any) {
  return String(value || '').replace(/\D/g, '').slice(0, 8);
}

function formatZipcode(value: any) {
  const digits = normalizeZipcode(value);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function buildAddressSearchLabel(source: any) {
  return [
    source?.addressStreet,
    source?.addressNeighborhood,
    source?.addressCity,
    source?.addressState,
    source?.addressZipcode,
    'Brasil',
  ]
    .filter(Boolean)
    .join(', ')
    .trim();
}

function buildLocationPreviewUrl(locationSearch: any, preview: any, form: any) {
  if (preview?.lat && preview?.lon) {
    return `https://www.google.com/maps?q=${encodeURIComponent(`${preview.lat},${preview.lon}`)}&z=16&output=embed`;
  }

  if (locationSearch?.trim()) {
    return `https://www.google.com/maps?q=${encodeURIComponent(locationSearch.trim())}&z=15&output=embed`;
  }

  return buildGoogleMapsEmbedUrl(form);
}

function toDateInputValue(value: any) {
  if (!value) {
    return '';
  }

  return String(value).slice(0, 10);
}

function getStoredFieldContext() {
  try {
    const raw = localStorage.getItem('mrm_selected_context');
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    if (parsed?.level === 'field' && parsed?.id) {
      return parsed;
    }
  } catch {
    return null;
  }

  return null;
}

function SwitchField({ checked, onChange, label, alignEnd = false }: { checked: any; onChange: any; label: any; alignEnd?: boolean }) {
  return (
    <label className={`flex items-center gap-3 ${alignEnd ? 'justify-end' : ''}`}>
      <button
        type="button"
        aria-pressed={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${checked ? 'bg-slate-900 dark:bg-slate-100' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white transition dark:bg-slate-950 ${checked ? 'translate-x-6' : 'translate-x-1'}`}
        />
      </button>
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
    </label>
  );
}

function SectionCard({ title, description, actions, children }: { title: any; description: any; actions: any; children: any }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div>
          <h3 className="text-[28px] font-semibold tracking-tight text-slate-950 dark:text-slate-50">{title}</h3>
          {description ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {actions ? <div className="flex items-center gap-3">{actions}</div> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

const labelClass = 'flex flex-col gap-2 text-sm font-medium text-slate-700 dark:text-slate-200';
const fieldClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-500';
const mutedPanelClass = 'rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60';
const secondaryButtonClass = 'rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900';
const dialogContentClass = 'border border-slate-200 bg-white p-0 dark:border-slate-800 dark:bg-slate-950';
/** Botão com a mesma caixa das abas da tela, para as ações do cabeçalho combinarem. */
const tabStyleButtonClass = 'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900';

/**
 * Aba de verdade: só o nome, com um traço embaixo do ativo.
 *
 * O TabsTrigger do projeto vem com `flex-1`, `rounded-xl` e `border` — é o que
 * esticava cada aba e a fazia parecer botão em caixa. Aqui os três são
 * desfeitos explicitamente (`flex-none`, `rounded-none`, `border-0`), e só a
 * borda de baixo sobrevive para marcar onde a pessoa está.
 */
const tabTriggerClass = 'flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-4 py-3 text-sm font-medium text-slate-500 shadow-none transition-colors hover:border-slate-300 hover:text-slate-900 data-[state=active]:border-purple-600 data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-purple-700 data-[state=active]:shadow-none dark:text-slate-400 dark:hover:text-slate-100 dark:data-[state=active]:text-purple-300';

export function Churches() {
  const token = localStorage.getItem('mrm_token');
  const selectedFieldContext = getStoredFieldContext();
  const selectedFieldId = selectedFieldContext?.id || localStorage.getItem('mrm_active_field_id') || '';
  const selectedFieldName = selectedFieldContext?.name || localStorage.getItem('mrm_active_field_name') || '';
  // Campo some da tela: filtro e cadastro usam o campo ativo (o da sede do
  // usuário), preenchido automaticamente em form.campoId.
  const campoVisible = useCampoVisible();

  const [churches, setChurches] = useState<any[]>([]);
  const [campos, setCampos] = useState<any[]>([]);
  const [regionais, setRegionais] = useState<any[]>([]);
  const [headquarters, setHeadquarters] = useState<any[]>([]);
  const [functionCatalog, setFunctionCatalog] = useState<any[]>([]);
  const [zonas, setZonas] = useState<any[]>([]);
  const [churchMembers, setChurchMembers] = useState<any[]>([]);
  const [churchContacts, setChurchContacts] = useState<any[]>([]);
  const [churchFunctions, setChurchFunctions] = useState<any[]>([]);
  const [leaderHistory, setLeaderHistory] = useState<any[]>([]);
  const [churchPhotos, setChurchPhotos] = useState<any[]>([]);
  // Hospedagem: anexas da igreja aberta e o seletor de filhas.
  const [hostedChurches, setHostedChurches] = useState<any[]>([]);
  const [hostedPicker, setHostedPicker] = useState<{ open: boolean; search: string; selected: string[]; saving: boolean }>({
    open: false, search: '', selected: [], saving: false,
  });
  const [rentRecords, setRentRecords] = useState<any[]>([]);
  const [filters, setFilters] = useState(() => ({ ...initialFilters, campoId: selectedFieldId }));
  /**
   * Retrato dos filtros no clique em Buscar — é o que a lista usa. Mexer num
   * filtro (painel, chips, números) não muda o resultado até a próxima busca.
   */
  const [filtrosAplicados, setFiltrosAplicados] = useState(() => ({ ...initialFilters, campoId: selectedFieldId }));
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [visibleColumns, setVisibleColumns] = useState(defaultVisibleColumns);
  /** Hospedeira cujas anexas estão sendo listadas no diálogo. */
  const [hostedListFor, setHostedListFor] = useState<any | null>(null);
  const [exporting, setExporting] = useState<'' | 'xlsx' | 'csv'>('');
  /**
   * A lista só aparece depois de Buscar.
   *
   * Abrir a tela carregando todas as igrejas deixava a pessoa esperando por um
   * resultado que ela nem pediu — os filtros ficam disponíveis de imediato e a
   * consulta sai quando ela mandar.
   */
  const [hasSearched, setHasSearched] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [viewMode, setViewMode] = useState('list');
  const [activeTab, setActiveTab] = useState('dados');
  const [form, setForm] = useState(initialChurchForm);
  const [contactForm, setContactForm] = useState(initialContactForm);
  const [functionForm, setFunctionForm] = useState(initialFunctionForm);
  const [leaderChangeForm, setLeaderChangeForm] = useState(initialLeaderChangeForm);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingChurch, setSavingChurch] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [savingFunction, setSavingFunction] = useState(false);
  const [savingLeaderChange, setSavingLeaderChange] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [functionModalOpen, setFunctionModalOpen] = useState(false);
  const [leaderModalOpen, setLeaderModalOpen] = useState(false);
  const [rentModalOpen, setRentModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<null | { title: string; message: string; onConfirm: () => Promise<void> | void; loading?: boolean }>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [contactSortConfig, setContactSortConfig] = useState({ key: 'type', direction: 'asc' });
  const [contactPage, setContactPage] = useState(1);
  const [contactPageSize, setContactPageSize] = useState(5);
  const [leaderSearch, setLeaderSearch] = useState('');
  const [leaderDateFrom, setLeaderDateFrom] = useState('');
  const [leaderDateTo, setLeaderDateTo] = useState('');
  const [leaderSortConfig, setLeaderSortConfig] = useState({ key: 'entryDate', direction: 'desc' });
  const [leaderPage, setLeaderPage] = useState(1);
  const [leaderPageSize, setLeaderPageSize] = useState(5);
  const [leaderHistoryDetails, setLeaderHistoryDetails] = useState(null);
  const [leaderReport, setLeaderReport] = useState<{
    open: boolean; loading: boolean; error: string; data: any; recordId: string; kind: 'change' | 'history';
  }>({ open: false, loading: false, error: '', data: null, recordId: '', kind: 'change' });
  // Aviso antes de encerrar o mandato deixando a igreja sem dirigente.
  const [leaderExitWarningOpen, setLeaderExitWarningOpen] = useState(false);
  // Perfil do membro aberto direto da aba (sem sair da tela de igreja).
  const [memberPreview, setMemberPreview] = useState<null | { id: string; loading: boolean; data: any; error: string }>(null);
  const [functionSearch, setFunctionSearch] = useState('');
  const [functionDateFrom, setFunctionDateFrom] = useState('');
  const [functionDateTo, setFunctionDateTo] = useState('');
  const [functionStatusFilter, setFunctionStatusFilter] = useState('all');
  const [functionSortConfig, setFunctionSortConfig] = useState({ key: 'startDate', direction: 'desc' });
  const [functionPage, setFunctionPage] = useState(1);
  const [functionPageSize, setFunctionPageSize] = useState(5);
  const [rentSearch, setRentSearch] = useState('');
  const [rentDateFrom, setRentDateFrom] = useState('');
  const [rentDateTo, setRentDateTo] = useState('');
  const [rentSortConfig, setRentSortConfig] = useState({ key: 'paidAt', direction: 'desc' });
  const [rentPage, setRentPage] = useState(1);
  const [rentPageSize, setRentPageSize] = useState(5);
  const [rentForm, setRentForm] = useState(initialRentForm);
  const [savingRent, setSavingRent] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoRotation, setPhotoRotation] = useState(0);
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [memberPickerTarget, setMemberPickerTarget] = useState('leader');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberSearchPerformed, setMemberSearchPerformed] = useState(false);
  const [memberSearchLoading, setMemberSearchLoading] = useState(false);
  const [memberSearchResults, setMemberSearchResults] = useState<any[]>([]);
  const [activeMemberIndex, setActiveMemberIndex] = useState(0);
  const [selectedLeaderMemberState, setSelectedLeaderMemberState] = useState<any>(null);
  // Detalhe completo do novo dirigente — a lista da busca não traz coordenadas
  const [leaderMemberGeo, setLeaderMemberGeo] = useState<any>(null);
  const [leaderGeoLoading, setLeaderGeoLoading] = useState(false);
  // Retrato da igreja na data da posse, vindo de /churches/[id]/leader-snapshot.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [leaderSnapshot, setLeaderSnapshot] = useState<any>(null);
  const [leaderSnapshotLoading, setLeaderSnapshotLoading] = useState(false);
  const [obreirosModalOpen, setObreirosModalOpen] = useState(false);
  const [selectedFunctionMemberState, setSelectedFunctionMemberState] = useState<any>(null);
  const [zipcodeLookupLoading, setZipcodeLookupLoading] = useState(false);
  // Resultado da última busca de CEP. A mensagem só vale enquanto o campo
  // tiver esse mesmo CEP: trocar de igreja ou mexer no CEP volta ao normal.
  const [cepBusca, setCepBusca] = useState<{ cep: string; status: CepStatus }>({ cep: '', status: 'idle' });
  const cepPedido = useRef('');
  // Abriu outra igreja (ou voltou para a lista): uma busca de CEP ainda em
  // andamento não vale mais, nem para a caixa de busca do mapa.
  useEffect(() => {
    cepPedido.current = '';
  }, [form.id]);
  const [locationHelperOpen, setLocationHelperOpen] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [locationSearchResults, setLocationSearchResults] = useState<any[]>([]);
  const [locationSearchLoading, setLocationSearchLoading] = useState(false);
  const [selectedLocationPreview, setSelectedLocationPreview] = useState<any>(null);
  const memberOptionRefs = useRef<any[]>([]);

  const createInitialChurchForm = () => ({
    ...initialChurchForm,
    campoId: selectedFieldId || '',
    headquartersId: headquarters[0]?.id || '',
  });

  const fetchJson = async (path: any, options: any = {}, config: any = {}) => {
    const { requiresAuth = false, allowUnauthorized = false } = config;
    const headers: Record<string, string> = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
      ...(requiresAuth && token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const message = await response.json().catch(() => ({}));
      if (allowUnauthorized && (response.status === 401 || response.status === 403)) {
        return null;
      }
      if (requiresAuth && (response.status === 401 || response.status === 403)) {
        throw new Error('Sessao expirada. Faca login novamente.');
      }
      throw new Error(message.error || 'Falha na requisicao.');
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  };

  /**
   * A listagem só renderiza código/nome/campo/regional/dirigente/cidade/UF/status;
   * o cadastro completo vem depois, por igreja, ao abrir o registro.
   */
  const churchesQuery = () => (selectedFieldId
    ? `?slim=1&fieldId=${encodeURIComponent(selectedFieldId)}`
    : '?slim=1');

  /** Busca só as igrejas — é o que o botão Buscar dispara. */
  const loadChurches = async () => {
    try {
      setLoading(true);
      setError('');
      setChurches(await fetchJson(`/churches${churchesQuery()}`, {}, { requiresAuth: true }));
    } catch (loadError: any) {
      setError(loadError.message || 'Falha ao carregar a base de igrejas.');
    } finally {
      setLoading(false);
    }
  };

  const runSearch = () => {
    setFiltrosAplicados(filters);
    setHasSearched(true);
    setPage(1);
    loadChurches();
  };

  /**
   * Exporta o resultado dos filtros — não a página exibida. Quem filtrou 38 e
   * está vendo 25 espera as 38 no arquivo.
   *
   * Excel e CSV saem da mesma planilha montada em memória: o `xlsx` já está no
   * projeto (é o que a tela de Membros usa) e converte para os dois formatos,
   * então nenhuma dependência nova entra por causa do CSV.
   */
  const exportChurches = async (formato: 'xlsx' | 'csv') => {
    try {
      setExporting(formato);
      const XLSX = await import('xlsx');
      const linhas = sortedChurches.map((church) => ({
        'Codigo': church.code || '',
        'Igreja': church.name || '',
        'Campo': church.campoName || '',
        'Regional': church.regionalName || '',
        'Dirigente': church.leader === '-' ? '' : church.leader,
        'Zona': church.zone || '',
        'Hospedagem': church.isHost
          ? `Hospedeira (${church.hostedCount} anexas)`
          : church.hostChurchName || '',
        'Cidade': church.city === '-' ? '' : church.city,
        'UF': church.state === '-' ? '' : church.state,
        'Status': church.statusLabel || '',
        'Documento': church.documentNumber || '',
        'Telefone': church.phone || '',
        'Email': church.email || '',
      }));

      const planilha = XLSX.utils.json_to_sheet(linhas);
      const dataArquivo = new Date().toISOString().split('T')[0];

      if (formato === 'xlsx') {
        const pasta = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(pasta, planilha, 'Igrejas');
        XLSX.writeFile(pasta, `igrejas_${dataArquivo}.xlsx`);
      } else {
        // BOM na frente: sem ele o Excel abre o CSV quebrando os acentos.
        const csv = `﻿${XLSX.utils.sheet_to_csv(planilha, { FS: ';' })}`;
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `igrejas_${dataArquivo}.csv`;
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (exportError: any) {
      toast.error(exportError?.message || 'Falha ao exportar a lista de igrejas.');
    } finally {
      setExporting('');
    }
  };

  /**
   * `comIgrejas` fica em false na abertura da tela: os filtros precisam de campo,
   * regional e zona para montar os dropdowns, mas a lista de igrejas só é
   * buscada quando a pessoa clica em Buscar.
   */
  const loadBaseData = async (comIgrejas = true) => {
    try {
      setLoading(true);
      setError('');

      const queryString = selectedFieldId ? `?fieldId=${encodeURIComponent(selectedFieldId)}` : '';

      const requests = [
        comIgrejas
          ? fetchJson(`/churches${churchesQuery()}`, {}, { requiresAuth: true })
          : Promise.resolve(null),
        fetchJson('/campos', {}, { requiresAuth: true }),
        fetchJson(`/regionais${queryString}`, {}, { requiresAuth: true }),
      ];

      if (token) {
        requests.push(fetchJson(`/headquarters${queryString}`, {}, { requiresAuth: true }));
      } else {
        requests.push(Promise.resolve([]));
      }

      if (token) {
        requests.push(fetchJson('/church-functions/catalog', {}, { requiresAuth: true, allowUnauthorized: true }));
        requests.push(fetchJson('/lookups/zonas', {}, { requiresAuth: true, allowUnauthorized: true }));
      } else {
        requests.push(Promise.resolve([]));
        requests.push(Promise.resolve([]));
      }

      const [churchesData, camposData, regionaisData, headquartersData, functionCatalogData, zonasData] = await Promise.all(requests);
      if (churchesData) setChurches(churchesData);
      setCampos(camposData);
      setRegionais(regionaisData);
      setHeadquarters(headquartersData || []);
      setFunctionCatalog(functionCatalogData || []);
      // Só as ativas entram no dropdown; as inativas seguem visíveis nas igrejas
      // que já as usam, via zoneOptions.
      setZonas((zonasData || []).filter((item) => item.is_active !== false));
    } catch (loadError: any) {
      setError(loadError.message || 'Falha ao carregar a base de igrejas.');
    } finally {
      setLoading(false);
    }
  };

  const loadChurchWorkspace = async (churchId) => {
    if (!churchId) {
      setChurchMembers([]);
      setChurchContacts([]);
      setChurchFunctions([]);
      setLeaderHistory([]);
      setChurchPhotos([]);
      setRentRecords([]);
      setHostedChurches([]);
      return;
    }

    try {
      setDetailLoading(true);
      setDetailError('');

      const [churchDetail, contactsData, functionsData, leaderHistoryData, membersData, photosData, rentData, hostedData] = await Promise.all([
        fetchJson(`/churches/${churchId}/detail`, {}, { requiresAuth: true }),
        fetchJson(`/churches/${churchId}/contacts`, {}, { requiresAuth: true }),
        fetchJson(`/churches/${churchId}/functions`, {}, { requiresAuth: true }),
        fetchJson(`/churches/${churchId}/leader-history`, {}, { requiresAuth: true }),
        // slim=1: aqui a lista serve só para resolver o nome do membro escolhido.
        // Sem isso a SEDE baixava 3,5 MB de cadastro completo a cada abertura.
        fetchJson(`/churches/${churchId}/members?slim=1`, {}, { requiresAuth: true }),
        fetchJson(`/churches/${churchId}/photos`, {}, { requiresAuth: true, allowUnauthorized: true }),
        fetchJson(`/churches/${churchId}/rent-records`, {}, { requiresAuth: true, allowUnauthorized: true }),
        fetchJson(`/churches/${churchId}/hosted`, {}, { requiresAuth: true, allowUnauthorized: true }),
      ]);

      setForm({
        id: churchDetail.id,
        campoId: churchDetail.regional?.campo?.id || '',
        regionalId: churchDetail.regionalId || '',
        currentLeaderName: churchDetail.currentLeaderName || '',
        leaderRoll: churchDetail.leaderRoll || '',
        hash: churchDetail.hash || '',
        parentChurchId: churchDetail.parentChurchId || '',
        headquartersId: churchDetail.headquartersId || '',
        entryDate: toDateInputValue(churchDetail.entryDate),
        exitDate: toDateInputValue(churchDetail.exitDate),
        code: churchDetail.code || '',
        name: churchDetail.name || '',
        plateName: churchDetail.plateName || '',
        documentType: churchDetail.documentType || 'CNPJ',
        documentNumber: churchDetail.documentNumber || '',
        foundedAt: toDateInputValue(churchDetail.foundedAt),
        addressZipcode: churchDetail.addressZipcode || '',
        addressCity: churchDetail.addressCity || '',
        addressState: churchDetail.addressState || '',
        addressNeighborhood: churchDetail.addressNeighborhood || '',
        addressStreet: churchDetail.addressStreet || '',
        addressComplement: churchDetail.addressComplement || '',
        latitude: churchDetail.latitude ? String(churchDetail.latitude) : '',
        longitude: churchDetail.longitude ? String(churchDetail.longitude) : '',
        hasOwnTemple: Boolean(churchDetail.hasOwnTemple),
        isHost: Boolean(churchDetail.isHost),
        zone: churchDetail.zone || '',
        hostChurchId: churchDetail.hostChurchId || '',
        notes: churchDetail.notes || '',
        status: churchDetail.status || 'active',
      });
      setChurchContacts(contactsData);
      setChurchFunctions(functionsData);
      setLeaderHistory(leaderHistoryData);
      setChurchMembers(membersData);
      setChurchPhotos(photosData || []);
      setRentRecords(rentData || []);
      setHostedChurches(hostedData || []);
    } catch (workspaceError: any) {
      setDetailError(workspaceError.message || 'Falha ao carregar os dados da igreja.');
    } finally {
      setDetailLoading(false);
    }
  };

  const applyLocationCandidate = (candidate) => {
    if (!candidate) return;

    setSelectedLocationPreview(candidate);
    setForm((current) => ({
      ...current,
      latitude: String(candidate.lat ?? ''),
      longitude: String(candidate.lon ?? ''),
      addressStreet: current.addressStreet || candidate.street || '',
      addressNeighborhood: current.addressNeighborhood || candidate.neighborhood || '',
      addressCity: current.addressCity || candidate.city || '',
      addressState: current.addressState || candidate.state || '',
      addressZipcode: current.addressZipcode || formatZipcode(candidate.zipcode || ''),
    }));
    setLocationHelperOpen(false);
  };

  // CEP: busca sozinho quando o oitavo dígito entra, como no cadastro de
  // membro; o botão "Buscar CEP" continua buscando na hora. Na busca
  // automática o erro aparece abaixo do campo, não na faixa vermelha.
  const lookupZipcode = async (cepDigitado?: string, automatico = false) => {
    const zipcode = normalizeZipcode(cepDigitado ?? form.addressZipcode);
    if (zipcode.length !== 8) {
      if (!automatico) setDetailError('Informe um CEP válido com 8 dígitos para pesquisar.');
      return;
    }

    // Só vale a resposta do último CEP pedido: uma busca antiga que volta
    // depois (CEP corrigido, outra igreja aberta) não sobrescreve o endereço.
    cepPedido.current = zipcode;
    try {
      setZipcodeLookupLoading(true);
      setCepBusca({ cep: zipcode, status: 'loading' });
      if (!automatico) setDetailError('');

      const response = await fetch(`https://viacep.com.br/ws/${zipcode}/json/`);
      const payload = await response.json().catch(() => ({}));
      if (cepPedido.current !== zipcode) return;

      if (!response.ok || payload?.erro) {
        throw new Error('CEP não encontrado.');
      }

      setForm((current) => (normalizeZipcode(current.addressZipcode) !== zipcode ? current : {
        ...current,
        addressZipcode: formatZipcode(zipcode),
        addressStreet: payload.logradouro || current.addressStreet,
        addressNeighborhood: payload.bairro || current.addressNeighborhood,
        addressCity: payload.localidade || current.addressCity,
        addressState: String(payload.uf || current.addressState || '').toUpperCase(),
        addressComplement: current.addressComplement || payload.complemento || '',
      }));

      const nextSearch = [payload.logradouro, payload.bairro, payload.localidade, payload.uf, formatZipcode(zipcode), 'Brasil']
        .filter(Boolean)
        .join(', ');
      setLocationSearch(nextSearch);
      setCepBusca({ cep: zipcode, status: 'ok' });
    } catch (zipcodeError: any) {
      if (cepPedido.current !== zipcode) return;
      setCepBusca({ cep: zipcode, status: 'err' });
      if (!automatico) setDetailError(zipcodeError.message || 'Falha ao consultar CEP.');
    } finally {
      // Busca antiga não desliga o "Buscando..." de uma mais nova; se o CEP
      // foi apagado no meio (nenhuma busca pendente), desliga.
      if (cepPedido.current === zipcode || !cepPedido.current) setZipcodeLookupLoading(false);
    }
  };

  const searchLocationCandidates = async (customQuery) => {
    const query = String(customQuery || locationSearch || buildAddressSearchLabel(form)).trim();
    if (!query) {
      setDetailError('Informe um endereço ou CEP para localizar no mapa.');
      return;
    }

    try {
      setLocationSearchLoading(true);
      setDetailError('');
      setLocationSearch(query);

      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&countrycodes=br&q=${encodeURIComponent(query)}`);
      const payload = await response.json().catch(() => []);

      if (!response.ok) {
        throw new Error('Falha ao pesquisar endereço.');
      }

      const results = Array.isArray(payload)
        ? payload.map((item) => ({
            id: item.place_id,
            label: item.display_name,
            lat: item.lat,
            lon: item.lon,
            street: [item.address?.road, item.address?.house_number].filter(Boolean).join(', '),
            neighborhood: item.address?.suburb || item.address?.neighbourhood || item.address?.quarter || '',
            city: item.address?.city || item.address?.town || item.address?.village || item.address?.municipality || '',
            state: item.address?.state_code || item.address?.state || '',
            zipcode: item.address?.postcode || '',
          }))
        : [];

      setLocationSearchResults(results);
      setSelectedLocationPreview(results[0] || null);

      if (!results.length) {
        setDetailError('Nenhum endereço encontrado para essa busca.');
      }
    } catch (locationError: any) {
      setLocationSearchResults([]);
      setSelectedLocationPreview(null);
      setDetailError(locationError.message || 'Falha ao localizar endereço.');
    } finally {
      setLocationSearchLoading(false);
    }
  };

  const openLocationHelper = async () => {
    const initialQuery = buildAddressSearchLabel(form);
    setLocationHelperOpen(true);
    setLocationSearch(initialQuery);
    setLocationSearchResults([]);
    setSelectedLocationPreview(form.latitude && form.longitude ? { lat: form.latitude, lon: form.longitude, label: initialQuery } : null);

    if (initialQuery) {
      await searchLocationCandidates(initialQuery);
    }
  };

  useEffect(() => {
    // Sem as igrejas: a lista espera o Buscar. Depois que a pessoa já buscou,
    // trocar de campo refaz a consulta — o resultado na tela ficaria do campo
    // anterior, o que é pior do que buscar de novo.
    loadBaseData(hasSearched);
  }, [selectedFieldId, token]);

  useEffect(() => {
    if (!selectedFieldId) {
      return;
    }

    const comCampoAtivo = (current: typeof initialFilters) => (
      current.campoId === selectedFieldId
        ? current
        : { ...current, campoId: selectedFieldId, regionalIds: null }
    );
    setFilters(comCampoAtivo);
    // O retrato também: a troca de campo refaz a consulta (loadBaseData acima)
    // e a lista não pode continuar filtrando pelo campo anterior.
    setFiltrosAplicados(comCampoAtivo);
  }, [selectedFieldId]);

  useEffect(() => {
    if (viewMode !== 'detail' || form.id) {
      return;
    }

    setForm((current) => {
      const nextCampoId = current.campoId || selectedFieldId || '';
      const nextHeadquartersId = current.headquartersId || headquarters[0]?.id || '';

      if (nextCampoId === current.campoId && nextHeadquartersId === current.headquartersId) {
        return current;
      }

      return {
        ...current,
        campoId: nextCampoId,
        headquartersId: nextHeadquartersId,
      };
    });
  }, [form.id, headquarters, selectedFieldId, viewMode]);

  const campoById = useMemo(() => new Map(campos.map((campo) => [campo.id, campo])), [campos]);
  const regionalById = useMemo(() => new Map(regionais.map((regional) => [regional.id, regional])), [regionais]);

  const filteredRegionais = useMemo(() => {
    if (!filters.campoId) {
      return regionais;
    }

    return regionais.filter((regional) => regional.campoId === filters.campoId);
  }, [filters.campoId, regionais]);

  const formRegionais = useMemo(() => {
    if (!form.campoId) {
      return [];
    }

    return regionais.filter((regional) => regional.campoId === form.campoId);
  }, [form.campoId, regionais]);

  const availableHeadquarters = useMemo(() => {
    if (!form.campoId) {
      return headquarters;
    }

    return headquarters.filter((item) => item.fieldId === form.campoId);
  }, [form.campoId, headquarters]);

  /**
   * Anexas de cada hospedeira, indexadas pelo id dela.
   *
   * A hospedeira não guarda a lista: quem aponta é a anexa, pelo host_church_id
   * (o mesmo desenho do banco de Campinas, onde o host_church_id da hospedeira
   * é sempre nulo). Então a lista se monta virando a relação do avesso.
   */
  const anexasPorHospedeira = useMemo(() => {
    const mapa = new Map<string, any[]>();
    for (const church of churches) {
      if (!church.hostChurchId) continue;
      const lista = mapa.get(church.hostChurchId);
      if (lista) lista.push(church);
      else mapa.set(church.hostChurchId, [church]);
    }
    return mapa;
  }, [churches]);

  const enrichedChurches = useMemo(() => {
    return churches.map((church) => {
      const regional = regionalById.get(church.regionalId);
      const campo = regional ? campoById.get(regional.campoId) : null;
      const anexas = anexasPorHospedeira.get(church.id) || [];

      return {
        ...church,
        hostedCount: anexas.length,
        campoName: campo?.name || '-',
        campoId: campo?.id || '',
        regionalName: regional?.name || '-',
        headquartersName: church.headquarters?.churchName || '-',
        zone: church.zone || '',
        hostChurchName: church.hostChurch?.name || '',
        hostingLabel: church.isHost ? 'Hospedeira' : church.hostChurch?.name ? `Anexa · ${church.hostChurch.name}` : '-',
        city: church.addressCity || '-',
        state: church.addressState || '-',
        leader: church.currentLeaderName || '-',
        statusLabel: church.status === 'inactive' ? 'Inativa' : 'Ativa',
      };
    });
  }, [anexasPorHospedeira, campoById, churches, regionalById]);

  // Tudo menos a situação: é a base dos números Total / Ativas / Inativas, que
  // também servem de atalho para o filtro de situação (como na Lista de Membros).
  const churchesSemSituacao = useMemo(() => {
    const query = normalizeText(filtrosAplicados.search);

    return enrichedChurches.filter((church) => {
      if (filtrosAplicados.campoId && church.campoId !== filtrosAplicados.campoId) {
        return false;
      }
      const f = filtrosAplicados;
      if (temFiltro(f.regionalIds) && !f.regionalIds.includes(church.regionalId)) {
        return false;
      }
      if (temFiltro(f.states) && !f.states.some((uf) => normalizeText(uf) === normalizeText(church.state))) {
        return false;
      }
      if (temFiltro(f.zones) && !f.zones.some((zona) => normalizeText(zona) === normalizeText(church.zone))) {
        return false;
      }
      if (temFiltro(f.hosting)) {
        const bate =
          (f.hosting.includes('host') && church.isHost) ||
          (f.hosting.includes('hosted') && Boolean(church.hostChurchId)) ||
          (f.hosting.includes('unlinked') && !church.isHost && !church.hostChurchId);
        if (!bate) return false;
      }
      if (!query) {
        return true;
      }

      return [church.code, church.name, church.campoName, church.regionalName, church.leader, church.city, church.state, church.zone, church.hostChurchName]
        .map(normalizeText)
        .join(' ')
        .includes(query);
    });
  }, [enrichedChurches, filtrosAplicados]);

  const filteredChurches = useMemo(() => {
    const situacao = filtrosAplicados.status;
    if (!temFiltro(situacao)) return churchesSemSituacao;
    return churchesSemSituacao.filter((church) =>
      church.status === 'inactive' ? situacao.includes('inactive') : situacao.includes('active'));
  }, [churchesSemSituacao, filtrosAplicados.status]);

  const contagemSituacao = useMemo(() => {
    const inativas = churchesSemSituacao.filter((church) => church.status === 'inactive').length;
    return { total: churchesSemSituacao.length, ativas: churchesSemSituacao.length - inativas, inativas };
  }, [churchesSemSituacao]);

  const sortedChurches = useMemo(() => sortRows(filteredChurches, sortConfig), [filteredChurches, sortConfig]);
  const totalPages = Math.max(1, Math.ceil(sortedChurches.length / pageSize));
  const paginatedChurches = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedChurches.slice(start, start + pageSize);
  }, [page, pageSize, sortedChurches]);

  useEffect(() => {
    setPage(1);
  }, [filtrosAplicados, pageSize, sortConfig]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const openNewChurch = () => {
    setViewMode('detail');
    setActiveTab('dados');
    setDetailError('');
    setChurchMembers([]);
    setChurchContacts([]);
    setChurchFunctions([]);
    setLeaderHistory([]);
    setForm(createInitialChurchForm());
  };

  const openChurchDetail = async (churchId) => {
    setViewMode('detail');
    setActiveTab('dados');
    await loadChurchWorkspace(churchId);
  };

  const backToList = async () => {
    setViewMode('list');
    setActiveTab('dados');
    setForm(createInitialChurchForm());
    setDetailError('');
    await loadBaseData();
  };

  const saveChurch = async () => {
    try {
      setSavingChurch(true);
      setDetailError('');

      if (!form.campoId || !form.regionalId || !form.code || !form.name) {
        throw new Error('Campo, regional, codigo e nome completo sao obrigatorios.');
      }

      const payload = {
        regionalId: form.regionalId,
        currentLeaderName: form.currentLeaderName || null,
        leaderRoll: form.leaderRoll || null,
        hash: form.hash || null,
        parentChurchId: form.parentChurchId || null,
        headquartersId: form.headquartersId || null,
        entryDate: form.entryDate || null,
        exitDate: form.exitDate || null,
        code: form.code.trim(),
        name: form.name.trim(),
        legalName: form.name.trim(),
        plateName: form.plateName || null,
        documentType: form.documentType || 'CNPJ',
        documentNumber: form.documentNumber || null,
        foundedAt: form.foundedAt || null,
        addressZipcode: form.addressZipcode || null,
        addressCity: form.addressCity || null,
        addressState: form.addressState || null,
        addressNeighborhood: form.addressNeighborhood || null,
        addressStreet: form.addressStreet || null,
        addressComplement: form.addressComplement || null,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        hasOwnTemple: form.hasOwnTemple,
        isHost: form.isHost,
        zone: form.zone || null,
        // Hospedeira não fica anexada a ninguém; a API também garante isso.
        hostChurchId: form.isHost ? null : form.hostChurchId || null,
        notes: form.notes || null,
        status: form.status,
      };

      const result = await fetchJson(
        form.id ? `/churches/${form.id}` : '/churches',
        {
          method: form.id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
        { requiresAuth: true }
      );

      await loadBaseData();
      await loadChurchWorkspace(result.id);
      setActiveTab('dados');
      toast.success(form.id ? 'Igreja atualizada com sucesso.' : 'Igreja criada com sucesso.');
    } catch (saveError: any) {
      setDetailError(saveError.message || 'Falha ao salvar igreja.');
      toast.error(saveError.message || 'Falha ao salvar igreja.');
    } finally {
      setSavingChurch(false);
    }
  };

  const deleteChurch = async (church) => {
    setPendingConfirm({
      title: 'Excluir igreja',
      message: `Deseja realmente excluir a igreja "${church.name}"? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        try {
          setError('');
          await fetchJson(`/churches/${church.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadBaseData();
        } catch (deleteError: any) {
          setError(deleteError.message || 'Falha ao excluir igreja.');
        }
      },
    });
  };

  const openContactModal = (contact = null) => {
    setContactForm(
      contact
        ? {
            id: contact.id,
            type: contact.type || 'Telefone',
            name: contact.name || '',
            value: contact.value || '',
            notes: contact.notes || '',
            isPrimary: Boolean(contact.isPrimary),
          }
        : { ...initialContactForm }
    );
    setContactModalOpen(true);
  };

  const saveContact = async () => {
    try {
      setSavingContact(true);
      setDetailError('');
      if (!form.id) {
        throw new Error('Salve a igreja antes de cadastrar contatos.');
      }

      if (!contactForm.type || !contactForm.value) {
        throw new Error('Tipo e valor do contato sao obrigatorios.');
      }

      await fetchJson(
        contactForm.id ? `/church-contacts/${contactForm.id}` : `/churches/${form.id}/contacts`,
        {
          method: contactForm.id ? 'PATCH' : 'POST',
          body: JSON.stringify(contactForm),
        },
        { requiresAuth: true }
      );

      setContactModalOpen(false);
      setContactForm({ ...initialContactForm });
      await loadChurchWorkspace(form.id);
    } catch (contactError: any) {
      setDetailError(contactError.message || 'Falha ao salvar contato.');
    } finally {
      setSavingContact(false);
    }
  };

  const removeContact = async (contact) => {
    setPendingConfirm({
      title: 'Excluir contato',
      message: `Excluir o contato "${contact.type} — ${contact.value}"?`,
      onConfirm: async () => {
        try {
          await fetchJson(`/church-contacts/${contact.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadChurchWorkspace(form.id);
        } catch (contactError: any) {
          setDetailError(contactError.message || 'Falha ao excluir contato.');
        }
      },
    });
  };

  const openFunctionModal = (item = null) => {
    setSelectedFunctionMemberState(item?.member || null);
    setFunctionForm(
      item
        ? {
            id: item.id,
            memberId: item.memberId || item.member?.id || '',
            functionId: item.functionId ? String(item.functionId) : String(item.function?.id || ''),
            department: item.department || '',
            startDate: toDateInputValue(item.startDate),
            endDate: toDateInputValue(item.endDate),
            isActive: Boolean(item.isActive),
            notes: item.notes || '',
          }
        : {
            ...initialFunctionForm,
            startDate: new Date().toISOString().slice(0, 10),
          }
    );
    setFunctionModalOpen(true);
  };

  const saveFunctionAssignment = async () => {
    try {
      setSavingFunction(true);
      setDetailError('');
      if (!form.id) {
        throw new Error('Salve a igreja antes de registrar funcoes.');
      }

      if (!functionForm.memberId || !functionForm.functionId || !functionForm.startDate) {
        throw new Error('Membro, funcao e data de inicio sao obrigatorios.');
      }

      await fetchJson(
        functionForm.id ? `/church-function-history/${functionForm.id}` : `/churches/${form.id}/functions`,
        {
          method: functionForm.id ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...functionForm,
            department: functionForm.department || undefined,
          }),
        },
        { requiresAuth: true }
      );

      setFunctionModalOpen(false);
      setFunctionForm({ ...initialFunctionForm });
      await loadChurchWorkspace(form.id);
    } catch (functionError: any) {
      setDetailError(functionError.message || 'Falha ao salvar a funcao.');
    } finally {
      setSavingFunction(false);
    }
  };

  const removeFunctionAssignment = async (item) => {
    setPendingConfirm({
      title: 'Excluir histórico de função',
      message: `Excluir o histórico da função "${item.function?.name || ''}"?`,
      onConfirm: async () => {
        try {
          await fetchJson(`/church-function-history/${item.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadChurchWorkspace(form.id);
        } catch (functionError: any) {
          setDetailError(functionError.message || 'Falha ao excluir função.');
        }
      },
    });
  };

  const openRentModal = (item = null) => {
    setRentForm(
      item
        ? {
            id: item.id,
            city: item.city || '',
            address: item.address || '',
            amount: item.amount != null ? formatCurrencyInput(item.amount) : '',
            ownerName: item.ownerName || '',
            ownerDocumentType: item.ownerDocumentType || 'CPF',
            ownerDocumentNumber: item.ownerDocumentNumber || '',
            paidAt: toDateInputValue(item.paidAt),
            receiptUrl: item.receiptUrl || '',
            notes: item.notes || '',
            isActive: item.isActive !== false,
          }
        : {
            ...initialRentForm,
            city: form.addressCity || '',
            address: [form.addressStreet, form.addressNeighborhood].filter(Boolean).join(' - '),
            paidAt: new Date().toISOString().slice(0, 10),
          },
    );
    setRentModalOpen(true);
  };

  const saveRentRecord = async () => {
    try {
      setSavingRent(true);
      setDetailError('');

      if (!form.id) {
        throw new Error('Salve a igreja antes de lançar aluguel.');
      }

      if (!rentForm.city || !rentForm.address || !rentForm.amount || !rentForm.paidAt) {
        throw new Error('Cidade, endereço, valor e data de pagamento são obrigatórios.');
      }

      await fetchJson(
        rentForm.id ? `/church-rent-records/${rentForm.id}` : `/churches/${form.id}/rent-records`,
        {
          method: rentForm.id ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...rentForm,
            amount: parseCurrencyInput(rentForm.amount),
            ownerDocumentNumber: rentForm.ownerDocumentNumber || undefined,
            receiptUrl: rentForm.receiptUrl || undefined,
          }),
        },
        { requiresAuth: true },
      );

      setRentModalOpen(false);
      setRentForm(initialRentForm);
      await loadChurchWorkspace(form.id);
    } catch (rentError: any) {
      setDetailError(rentError.message || 'Falha ao salvar aluguel.');
    } finally {
      setSavingRent(false);
    }
  };

  const removeRentRecord = (item) => {
    setPendingConfirm({
      title: 'Excluir lançamento de aluguel',
      message: `Excluir o lançamento de ${formatCurrency(item.amount)} em ${formatDateLabel(item.paidAt)}?`,
      onConfirm: async () => {
        try {
          await fetchJson(`/church-rent-records/${item.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadChurchWorkspace(form.id);
        } catch (rentError: any) {
          setDetailError(rentError.message || 'Falha ao excluir aluguel.');
        }
      },
    });
  };

  const uploadReceipt = async (file) => {
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new Error(`Imagem muito grande. Máximo: 5MB. Tamanho do arquivo: ${(file.size / 1024 / 1024).toFixed(2)}MB`);
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${apiBase}/upload/church-photos`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    if (!response.ok) {
      const message = await response.json().catch(() => ({}));
      throw new Error(message.error || 'Falha ao enviar imagem.');
    }

    return response.json();
  };

  const handlePhotoFilesSelected = async (files) => {
    if (!form.id || !files?.length) return;

    try {
      setUploadingPhotos(true);
      setDetailError('');

      const uploadedPhotos = [];
      const errors = [];

      for (const file of Array.from(files)) {
        try {
          const uploaded = await uploadReceipt(file);
          uploadedPhotos.push({ url: uploaded.url, name: file.name });
        } catch (error: any) {
          errors.push(`${file.name}: ${error.message}`);
        }
      }

      if (uploadedPhotos.length === 0) {
        throw new Error(`Falha ao enviar todas as imagens:\n${errors.join('\n')}`);
      }

      await fetchJson(
        `/churches/${form.id}/photos`,
        {
          method: 'POST',
          body: JSON.stringify({ photos: uploadedPhotos }),
        },
        { requiresAuth: true },
      );

      await loadChurchWorkspace(form.id);

      if (errors.length > 0) {
        setDetailError(`${uploadedPhotos.length} imagem(ns) enviada(s) com sucesso.\nErros:\n${errors.join('\n')}`);
      }
    } catch (photoError: any) {
      setDetailError(photoError.message || 'Falha ao enviar imagens.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const removePhoto = (photo) => {
    setPendingConfirm({
      title: 'Excluir imagem',
      message: 'Deseja remover esta imagem da igreja?',
      onConfirm: async () => {
        try {
          await fetchJson(`/church-photos/${photo.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadChurchWorkspace(form.id);
        } catch (photoError: any) {
          setDetailError(photoError.message || 'Falha ao excluir imagem.');
        }
      },
    });
  };

  const openMemberPicker = (target) => {
    setMemberPickerTarget(target);
    setMemberSearch('');
    setMemberSearchPerformed(false);
    setMemberSearchLoading(false);
    setMemberSearchResults([]);
    setActiveMemberIndex(0);
    memberOptionRefs.current = [];
    setMemberPickerOpen(true);
  };

  const runMemberSearch = async () => {
    const query = memberSearch.trim();
    if (!query) {
      setMemberSearchPerformed(false);
      setMemberSearchResults([]);
      return;
    }

    try {
      setMemberSearchLoading(true);
      setMemberSearchPerformed(true);
      setActiveMemberIndex(0);

      const params = new URLSearchParams({
        query,
        limit: '30',
      });

      if (selectedFieldId) {
        params.set('campoId', selectedFieldId);
      }

      const results = await fetchJson(`/members?${params.toString()}`, {}, { requiresAuth: true });
      setMemberSearchResults(Array.isArray(results) ? results : []);
    } catch (memberError) {
      setMemberSearchResults([]);
      setDetailError(memberError.message || 'Falha ao buscar membros.');
    } finally {
      setMemberSearchLoading(false);
    }
  };

  const filteredMemberResults = useMemo(() => {
    if (!memberSearchPerformed) return [];
    return memberSearchResults.filter((member) => memberMatchesQuery(member, memberSearch)).slice(0, 30);
  }, [memberSearch, memberSearchPerformed, memberSearchResults]);

  useEffect(() => {
    const activeOption = memberOptionRefs.current[activeMemberIndex];
    if (activeOption?.scrollIntoView) {
      activeOption.scrollIntoView({ block: 'nearest' });
    }
  }, [activeMemberIndex, filteredMemberResults]);

  const handleMemberSelected = (member) => {
    if (memberPickerTarget === 'leader') {
      setSelectedLeaderMemberState(member);
      setLeaderChangeForm((current) => ({ ...current, memberId: member.id }));
    } else {
      setSelectedFunctionMemberState(member);
      setFunctionForm((current) => ({ ...current, memberId: member.id }));
    }
    setMemberPickerOpen(false);
  };

  const selectedLeaderMember = useMemo(
    () => selectedLeaderMemberState || churchMembers.find((member) => member.id === leaderChangeForm.memberId) || memberSearchResults.find((member) => member.id === leaderChangeForm.memberId) || null,
    [churchMembers, leaderChangeForm.memberId, memberSearchResults, selectedLeaderMemberState],
  );

  /**
   * Busca o cadastro completo do novo dirigente e calcula a distância até a
   * igreja. A lista da busca vem enxuta (sem coordenadas), então o detalhe só dá
   * para saber aqui.
   *
   * A distância só é preenchida sozinha quando o campo está vazio: numa edição
   * de movimentação antiga, o valor gravado na época tem que ser preservado.
   */
  useEffect(() => {
    const memberId = leaderChangeForm.memberId;
    if (!leaderModalOpen || !memberId) {
      setLeaderMemberGeo(null);
      return;
    }
    let cancelado = false;
    setLeaderGeoLoading(true);
    fetchJson(`/members/${memberId}`, {}, { requiresAuth: true })
      .then((detalhe) => {
        if (cancelado) return;
        setLeaderMemberGeo(detalhe);
        const km = haversineKm(detalhe, form);
        if (km !== null) {
          setLeaderChangeForm((current) => (current.distanceKm ? current : { ...current, distanceKm: String(km) }));
        }
      })
      .catch(() => { if (!cancelado) setLeaderMemberGeo(null); })
      .finally(() => { if (!cancelado) setLeaderGeoLoading(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaderChangeForm.memberId, leaderModalOpen, form.latitude, form.longitude]);

  const leaderDistanceAuto = useMemo(
    () => (leaderMemberGeo ? haversineKm(leaderMemberGeo, form) : null),
    [leaderMemberGeo, form],
  );

  /**
   * Resumo da transição preenchido pelo sistema.
   *
   * Os seis números (caixa, maior entrada, médias, membros, obreiros) já existem
   * no banco — eram digitados à mão. `/leader-snapshot` devolve o retrato da
   * igreja na data de entrada informada, e mudar a data recalcula: é um retrato
   * DAQUELA data, não de hoje.
   *
   * Só vale para posse nova. Na edição de uma movimentação antiga os valores
   * gravados são o retrato congelado da época e não podem ser sobrescritos por
   * números de hoje — mesma razão pela qual `distance_km` é congelado.
   */
  useEffect(() => {
    if (!leaderModalOpen || leaderChangeForm.id) return;
    const churchId = form.id;
    const data = leaderChangeForm.entryDate;
    if (!churchId || !data) return;

    let cancelado = false;
    setLeaderSnapshotLoading(true);
    fetchJson(`/churches/${churchId}/leader-snapshot?date=${data}`, {}, { requiresAuth: true })
      .then((snap) => {
        if (cancelado) return;
        setLeaderSnapshot(snap);
        const texto = (valor: unknown) => (valor === null || valor === undefined ? '' : String(valor));
        setLeaderChangeForm((current) => ({
          ...current,
          currentCash: texto(snap.currentCash),
          maxIncome: texto(snap.maxIncome),
          averageIncome: texto(snap.averageIncome),
          averageExpense: texto(snap.averageExpense),
          totalMembers: texto(snap.totalMembers),
          totalWorkers: texto(snap.totalWorkers),
        }));
      })
      .catch(() => { if (!cancelado) setLeaderSnapshot(null); })
      .finally(() => { if (!cancelado) setLeaderSnapshotLoading(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaderModalOpen, leaderChangeForm.id, leaderChangeForm.entryDate, form.id]);

  /** Devolve os campos do resumo aos valores calculados pelo sistema. */
  const aplicarLeaderSnapshot = () => {
    if (!leaderSnapshot) return;
    const texto = (valor: unknown) => (valor === null || valor === undefined ? '' : String(valor));
    setLeaderChangeForm((current) => ({
      ...current,
      currentCash: texto(leaderSnapshot.currentCash),
      maxIncome: texto(leaderSnapshot.maxIncome),
      averageIncome: texto(leaderSnapshot.averageIncome),
      averageExpense: texto(leaderSnapshot.averageExpense),
      totalMembers: texto(leaderSnapshot.totalMembers),
      totalWorkers: texto(leaderSnapshot.totalWorkers),
    }));
  };

  const selectedFunctionMember = useMemo(
    () => selectedFunctionMemberState || churchMembers.find((member) => member.id === functionForm.memberId) || memberSearchResults.find((member) => member.id === functionForm.memberId) || null,
    [churchMembers, functionForm.memberId, memberSearchResults, selectedFunctionMemberState],
  );

  const leaderRoleOptions = useMemo(
    () => functionCatalog.filter((item) => item.isLeaderRole || /dirig|pastor/i.test(item.name || '')),
    [functionCatalog],
  );

  /** Hospedeiras disponíveis para anexar (mesmo campo, exceto a própria igreja). */
  const hostOptions = useMemo(
    () => churches.filter((item) => item.isHost && item.id !== form.id).sort((left, right) => String(left.name).localeCompare(String(right.name), 'pt-BR')),
    [churches, form.id],
  );

  /**
   * Zonas do cadastro (Listas e Cadastros Auxiliares) somadas às que já estão
   * gravadas nas igrejas — assim uma zona desativada no cadastro não some do
   * dropdown das igrejas que ainda a usam.
   */
  const zoneOptions = useMemo(
    () => Array.from(new Set([...zonas.map((item) => item.name), ...churches.map((item) => item.zone).filter(Boolean)]))
      .sort((left, right) => left.localeCompare(right, 'pt-BR')),
    [zonas, churches],
  );

  /**
   * Candidatas a anexa: mesma igreja não entra, hospedeira não entra (viraria
   * corrente) e quem já é anexa de OUTRA hospedeira aparece marcada como tal,
   * para o usuário saber que vai roubar o vínculo.
   */
  const hostedCandidates = useMemo(() => {
    const query = normalizeText(hostedPicker.search).trim();
    return churches
      .filter((item) => item.id !== form.id && !item.isHost)
      .filter((item) => !query || [item.name, item.code, item.zone, item.currentLeaderName].some((value) => normalizeText(value || '').includes(query)))
      .sort((left, right) => String(left.name).localeCompare(String(right.name), 'pt-BR'));
  }, [churches, form.id, hostedPicker.search]);

  const departmentOptions = useMemo(
    () => Array.from(new Set([...departmentSuggestions, ...churchFunctions.map((item) => item.department).filter(Boolean)])).sort((left, right) => left.localeCompare(right, 'pt-BR')),
    [churchFunctions],
  );

  const filteredContacts = useMemo(() => {
    const query = normalizeText(contactSearch).trim();
    const rows = churchContacts.filter((item) => {
      if (!query) return true;
      return [item.type, item.name, item.value, item.notes].some((value) => normalizeText(value || '').includes(query));
    });
    return sortCollection(rows, contactSortConfig);
  }, [churchContacts, contactSearch, contactSortConfig]);

  const filteredLeaderHistory = useMemo(() => {
    const query = normalizeText(leaderSearch).trim();
    const rows = leaderHistory.filter((item) => {
      const matchesQuery = !query || [
        item.previousLeaderMember?.fullName,
        item.newLeaderMember?.fullName,
        item.function?.name,
        item.indicatedBy,
        item.changeReason,
        item.notes,
      ].some((value) => normalizeText(value || '').includes(query));

      return matchesQuery && isDateWithinRange(item.entryDate, leaderDateFrom, leaderDateTo);
    });

    return sortCollection(rows, leaderSortConfig, {
      previousLeader: (item) => item.previousLeaderMember?.fullName || '',
      newLeader: (item) => item.newLeaderMember?.fullName || '',
      functionName: (item) => item.function?.name || '',
    });
  }, [leaderHistory, leaderSearch, leaderDateFrom, leaderDateTo, leaderSortConfig]);

  // Movimentação vigente: a mais recente que ainda não tem data de saída.
  const currentLeaderMovement = useMemo(
    () => leaderHistory.filter((item) => !item.exitDate).sort((left, right) => String(right.entryDate || '').localeCompare(String(left.entryDate || '')))[0] || null,
    [leaderHistory],
  );

  // Nome do dirigente com ROL, clicável para abrir o perfil sem sair da tela.
  const renderLeaderCell = (member, subtitle = '') => {
    if (!member?.fullName) return <span className="text-slate-400">-</span>;
    return (
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={() => openMemberPreview(member.id)}
          className="text-left text-sm font-medium text-slate-900 underline-offset-2 hover:text-purple-700 hover:underline dark:text-slate-100 dark:hover:text-purple-300"
          title="Ver perfil do membro"
        >
          {member.fullName}
        </button>
        <span className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {member.rol ? `ROL ${member.rol}` : 'Sem ROL'}
          {member.ecclesiasticalTitle ? ` · ${member.ecclesiasticalTitle}` : ''}
          {subtitle ? ` · ${subtitle}` : ''}
        </span>
      </div>
    );
  };

  const filteredFunctions = useMemo(() => {
    const query = normalizeText(functionSearch).trim();
    const rows = churchFunctions.filter((item) => {
      const matchesQuery = !query || [item.member?.fullName, item.function?.name, item.department, item.notes].some((value) => normalizeText(value || '').includes(query));
      const matchesDate = isDateWithinRange(item.startDate, functionDateFrom, functionDateTo) || isDateWithinRange(item.endDate, functionDateFrom, functionDateTo);
      const matchesStatus = functionStatusFilter === 'all' || (functionStatusFilter === 'active' ? item.isActive : !item.isActive);
      return matchesQuery && matchesDate && matchesStatus;
    });

    return sortCollection(rows, functionSortConfig, {
      memberName: (item) => item.member?.fullName || '',
      functionName: (item) => item.function?.name || '',
    });
  }, [churchFunctions, functionSearch, functionDateFrom, functionDateTo, functionStatusFilter, functionSortConfig]);

  const filteredRentRecords = useMemo(() => {
    const query = normalizeText(rentSearch).trim();
    const rows = rentRecords.filter((item) => {
      const matchesQuery = !query || [item.city, item.address, item.ownerName, item.ownerDocumentNumber, item.notes].some((value) => normalizeText(value || '').includes(query));
      return matchesQuery && isDateWithinRange(item.paidAt, rentDateFrom, rentDateTo);
    });

    return sortCollection(rows, rentSortConfig);
  }, [rentRecords, rentSearch, rentDateFrom, rentDateTo, rentSortConfig]);

  const contactTotalPages = Math.max(1, Math.ceil(filteredContacts.length / contactPageSize));
  const leaderTotalPages = Math.max(1, Math.ceil(filteredLeaderHistory.length / leaderPageSize));
  const functionTotalPages = Math.max(1, Math.ceil(filteredFunctions.length / functionPageSize));
  const rentTotalPages = Math.max(1, Math.ceil(filteredRentRecords.length / rentPageSize));

  const paginatedContacts = paginateRows(filteredContacts, Math.min(contactPage, contactTotalPages), contactPageSize);
  const paginatedLeaderHistory = paginateRows(filteredLeaderHistory, Math.min(leaderPage, leaderTotalPages), leaderPageSize);
  const paginatedFunctions = paginateRows(filteredFunctions, Math.min(functionPage, functionTotalPages), functionPageSize);
  const paginatedRentRecords = paginateRows(filteredRentRecords, Math.min(rentPage, rentTotalPages), rentPageSize);

  const mapEmbedUrl = useMemo(() => buildGoogleMapsEmbedUrl(form), [form]);
  const mapLinkUrl = useMemo(() => buildGoogleMapsLink(form), [form]);

  useEffect(() => setContactPage(1), [contactSearch, contactPageSize, churchContacts.length]);
  useEffect(() => setLeaderPage(1), [leaderSearch, leaderDateFrom, leaderDateTo, leaderPageSize, leaderHistory.length]);
  useEffect(() => setFunctionPage(1), [functionSearch, functionDateFrom, functionDateTo, functionStatusFilter, functionPageSize, churchFunctions.length]);
  useEffect(() => setRentPage(1), [rentSearch, rentDateFrom, rentDateTo, rentPageSize, rentRecords.length]);

  // Encerrar o mandato sem que outra movimentação siga aberta deixa a igreja sem
  // dirigente — situação legítima, mas que precisa ser uma escolha consciente.
  const leaderChangeLeavesChurchVacant = useMemo(() => {
    if (!leaderChangeForm.exitDate) return false;
    if (!leaderChangeForm.id) return true; // troca nova encerra todas as anteriores
    return !leaderHistory.some((item) => item.id !== leaderChangeForm.id && !item.exitDate);
  }, [leaderChangeForm.exitDate, leaderChangeForm.id, leaderHistory]);

  /** Nome de quem estava na função antes desta movimentação (só existe ao editar). */
  const leaderChangePreviousName = useMemo(() => {
    if (!leaderChangeForm.id) return '';
    const record = leaderHistory.find((item) => item.id === leaderChangeForm.id);
    return record?.previousLeaderMember?.fullName || '';
  }, [leaderChangeForm.id, leaderHistory]);

  const saveLeaderChange = async ({ acceptVacancy = false } = {}) => {
    try {
      setSavingLeaderChange(true);
      setDetailError('');
      if (!form.id) {
        throw new Error('Salve a igreja antes de trocar o dirigente.');
      }

      if (
        !leaderChangeForm.functionId ||
        !leaderChangeForm.memberId ||
        !leaderChangeForm.indicatedBy ||
        !leaderChangeForm.changeReason ||
        !leaderChangeForm.entryDate
      ) {
        throw new Error('Funcao, novo dirigente, quem indicou, motivo e data de entrada sao obrigatorios.');
      }

      if (leaderChangeForm.exitDate && leaderChangeForm.exitDate < leaderChangeForm.entryDate) {
        throw new Error('A data de saída do dirigente não pode ser anterior à data de entrada.');
      }
      if (leaderChangeForm.previousExitDate && leaderChangeForm.previousExitDate > leaderChangeForm.entryDate) {
        throw new Error('A saída do dirigente anterior não pode ser posterior à entrada do novo.');
      }

      if (leaderChangeLeavesChurchVacant && !acceptVacancy) {
        setLeaderExitWarningOpen(true);
        return;
      }

      await fetchJson(
        leaderChangeForm.id ? `/church-leader-history/${leaderChangeForm.id}` : `/churches/${form.id}/leader-change`,
        {
          method: leaderChangeForm.id ? 'PATCH' : 'POST',
          body: JSON.stringify(leaderChangeForm),
        },
        { requiresAuth: true }
      );

      setLeaderExitWarningOpen(false);
      setLeaderModalOpen(false);
      setLeaderChangeForm({ ...initialLeaderChangeForm });
      setSelectedLeaderMemberState(null);
      await loadChurchWorkspace(form.id);
      toast.success(
        leaderChangeLeavesChurchVacant
          ? 'Mandato encerrado. A igreja está sem dirigente em exercício.'
          : 'Dirigente atualizado com sucesso.'
      );
    } catch (leaderError) {
      setDetailError(leaderError.message || 'Falha ao trocar dirigente.');
      toast.error(leaderError.message || 'Falha ao trocar dirigente.');
    } finally {
      setSavingLeaderChange(false);
    }
  };

  const openLeaderChangeModal = (item: any = null) => {
    setSelectedLeaderMemberState(item?.newLeaderMember || null);
    setLeaderChangeForm(
      item
        ? {
            id: item.id,
            functionId: item.functionId ? String(item.functionId) : String(item.function?.id || ''),
            memberId: item.newLeaderMemberId || item.newLeaderMember?.id || '',
            indicatedBy: item.indicatedBy || '',
            changeReason: item.changeReason || '',
            entryDate: toDateInputValue(item.entryDate),
            exitDate: toDateInputValue(item.exitDate),
            previousExitDate: toDateInputValue(item.previousExitDate),
            currentCash: item.currentCash == null ? '' : String(item.currentCash),
            averageIncome: item.averageIncome == null ? '' : String(item.averageIncome),
            averageExpense: item.averageExpense == null ? '' : String(item.averageExpense),
            maxIncome: item.maxIncome == null ? '' : String(item.maxIncome),
            totalMembers: item.totalMembers == null ? '' : String(item.totalMembers),
            totalWorkers: item.totalWorkers == null ? '' : String(item.totalWorkers),
            distanceKm: item.distanceKm == null ? '' : String(item.distanceKm),
            notes: item.notes || '',
          }
        : {
            ...initialLeaderChangeForm,
            entryDate: new Date().toISOString().slice(0, 10),
          }
    );
    setLeaderModalOpen(true);
  };

  /**
   * Do aviso de vacância para a troca de dirigente: descarta a edição e abre uma
   * movimentação nova já com as datas casadas — a saída do atual vira a entrada
   * do sucessor, que é o que o encerramento sozinho não resolve.
   */
  const switchToLeaderChangeFlow = () => {
    const handoverDate = leaderChangeForm.exitDate;
    setLeaderExitWarningOpen(false);
    setSelectedLeaderMemberState(null);
    setLeaderChangeForm({
      ...initialLeaderChangeForm,
      entryDate: handoverDate,
      previousExitDate: handoverDate,
    });
    setLeaderModalOpen(true);
  };

  /**
   * Relatório da hospedeira: o cabeçalho identifica a igreja hospedeira e o
   * corpo lista as anexas dela, agrupadas por zona.
   */
  const printHostedReport = () => {
    printReport({
      title: `Hospedeira: ${form.name}`,
      subtitle: [
        form.code ? `Codigo ${form.code}` : '',
        form.zone ? `Zona ${form.zone}` : '',
        regionais.find((item) => item.id === form.regionalId)?.name || '',
        `${hostedChurches.length} igreja(s) anexa(s)`,
      ].filter(Boolean).join(' · '),
      orientation: 'portrait',
      columns: [
        { key: 'code', label: 'Codigo', width: '14%' },
        { key: 'name', label: 'Igreja', width: '30%' },
        { key: 'regional', label: 'Regional', width: '16%' },
        { key: 'leader', label: 'Dirigente', width: '22%' },
        { key: 'city', label: 'Cidade/UF', width: '18%' },
      ],
      groupByKey: 'zone',
      groupByLabel: 'Zona',
      rows: hostedChurches.map((item) => ({
        code: item.code || '—',
        name: item.name,
        regional: item.regional?.name || '—',
        leader: item.currentLeaderName || '—',
        city: [item.addressCity, item.addressState].filter(Boolean).join('/') || '—',
        zone: item.zone || 'Sem zona',
      })),
    });
  };

  const openHostedPicker = () => {
    setHostedPicker({ open: true, search: '', selected: hostedChurches.map((item) => item.id), saving: false });
  };

  const toggleHostedSelection = (churchId) => {
    setHostedPicker((current) => ({
      ...current,
      selected: current.selected.includes(churchId)
        ? current.selected.filter((id) => id !== churchId)
        : [...current.selected, churchId],
    }));
  };

  /** Grava a lista completa de anexas; a API reconcilia quem entrou e quem saiu. */
  const saveHostedChurches = async (churchIds = hostedPicker.selected) => {
    if (!form.id) return;
    try {
      setHostedPicker((current) => ({ ...current, saving: true }));
      const updated = await fetchJson(
        `/churches/${form.id}/hosted`,
        { method: 'PUT', body: JSON.stringify({ churchIds }) },
        { requiresAuth: true }
      );
      setHostedChurches(updated || []);
      setHostedPicker({ open: false, search: '', selected: [], saving: false });
      await loadBaseData();
      toast.success('Igrejas anexas atualizadas.');
    } catch (hostedError) {
      setHostedPicker((current) => ({ ...current, saving: false }));
      toast.error(hostedError.message || 'Falha ao atualizar as igrejas anexas.');
    }
  };

  const detachHostedChurch = (item) => {
    setPendingConfirm({
      title: 'Desanexar igreja',
      message: `Remover "${item.name}" da lista de anexas desta hospedeira?`,
      onConfirm: () => saveHostedChurches(hostedChurches.filter((row) => row.id !== item.id).map((row) => row.id)),
    });
  };

  const removeLeaderHistoryItem = (item) => {
    setPendingConfirm({
      title: 'Excluir histórico de dirigente',
      message: `Excluir a movimentação de dirigente para "${item.newLeaderMember?.fullName || '-'}"?`,
      onConfirm: async () => {
        try {
          await fetchJson(`/church-leader-history/${item.id}`, { method: 'DELETE' }, { requiresAuth: true });
          await loadChurchWorkspace(form.id);
        } catch (leaderError) {
          setDetailError(leaderError.message || 'Falha ao excluir histórico de dirigente.');
        }
      },
    });
  };

  /**
   * Abre o modal de relatórios de dirigente. Um endpoint só alimenta os dois
   * layouts (card da troca e histórico), então a escolha de tipo, campos e
   * imagens acontece toda dentro do modal, sem nova ida ao servidor.
   */
  const openLeaderReport = async ({ recordId = '', kind = 'change' } = {}) => {
    if (!form.id) return;
    setLeaderReport({ open: true, loading: true, error: '', data: null, recordId, kind });
    try {
      const data = await fetchJson(`/churches/${form.id}/leader-report`, {}, { requiresAuth: true });
      setLeaderReport({ open: true, loading: false, error: '', data, recordId, kind });
    } catch (reportError) {
      setLeaderReport({
        open: true, loading: false, data: null, recordId, kind,
        error: reportError.message || 'Falha ao carregar os dados do relatório.',
      });
    }
  };

  const openMemberPreview = async (memberId) => {
    if (!memberId) return;
    setMemberPreview({ id: memberId, loading: true, data: null, error: '' });
    try {
      const data = await fetchJson(`/members/${memberId}`, {}, { requiresAuth: true });
      setMemberPreview({ id: memberId, loading: false, data, error: '' });
    } catch (memberError) {
      setMemberPreview({ id: memberId, loading: false, data: null, error: memberError.message || 'Falha ao carregar o membro.' });
    }
  };

  const columnDefinitions = [
    { key: 'code', label: 'Codigo' },
    { key: 'name', label: 'Igreja' },
    // A coluna Campo só existe com a visão de campo destravada.
    ...(campoVisible ? [{ key: 'campo', label: 'Campo' }] : []),
    { key: 'regional', label: 'Regional' },
    { key: 'leader', label: 'Dirigente' },
    { key: 'zone', label: 'Zona' },
    { key: 'hostingLabel', label: 'Hospedagem' },
    { key: 'city', label: 'Cidade' },
    { key: 'state', label: 'UF' },
    { key: 'status', label: 'Status' },
  ];

  const visibleColumnsList = columnDefinitions.filter((column) => visibleColumns[column.key]);
  const uniqueStates = Array.from(new Set(enrichedChurches.map((item) => item.state).filter((item) => item && item !== '-')));
  const uniqueZones = Array.from(new Set(enrichedChurches.map((item) => item.zone).filter(Boolean))).sort((left, right) => left.localeCompare(right, 'pt-BR'));
  const listFrom = sortedChurches.length ? (page - 1) * pageSize + 1 : 0;
  const listTo = sortedChurches.length ? Math.min(page * pageSize, sortedChurches.length) : 0;
  const resetFilters = () => setFilters({ ...initialFilters, campoId: selectedFieldId });

  // Filtros ligados (chips abaixo da barra e contador do botão Filtros).
  // Campo travado pelo campo ativo não conta: não dá para tirar.
  const nomeRegional = (id: string) => regionalById.get(id)?.name || id;
  const nomeCampo = (id: string) => campoById.get(id)?.name || id;
  const rotuloHospedagem: Record<string, string> = { host: 'Somente hospedeiras', hosted: 'Somente anexas', unlinked: 'Sem vínculo' };
  const filtrosAtivos: Array<{ key: string; label: string; limpar?: () => void }> = [];
  const resumo = (lista: string[], nome: (v: string) => string, plural: string) =>
    lista.length === 1 ? nome(lista[0]) : `${lista.length} ${plural}`;
  const rotuloSituacao = (v: string) => (v === 'inactive' ? 'Inativas' : 'Ativas');
  if (temFiltro(filters.status)) filtrosAtivos.push({ key: 'Situação', label: resumo(filters.status, rotuloSituacao, 'situações'), limpar: () => setFilters((c) => ({ ...c, status: null })) });
  if (campoVisible && filters.campoId && !selectedFieldId) filtrosAtivos.push({ key: 'Campo', label: nomeCampo(filters.campoId), limpar: () => setFilters((c) => ({ ...c, campoId: '', regionalIds: null })) });
  if (temFiltro(filters.regionalIds)) filtrosAtivos.push({ key: 'Regional', label: resumo(filters.regionalIds, nomeRegional, 'regionais'), limpar: () => setFilters((c) => ({ ...c, regionalIds: null })) });
  if (temFiltro(filters.states)) filtrosAtivos.push({ key: 'UF', label: resumo(filters.states, (v) => v, 'UFs'), limpar: () => setFilters((c) => ({ ...c, states: null })) });
  if (temFiltro(filters.zones)) filtrosAtivos.push({ key: 'Zona', label: resumo(filters.zones, (v) => v, 'zonas'), limpar: () => setFilters((c) => ({ ...c, zones: null })) });
  if (temFiltro(filters.hosting)) filtrosAtivos.push({ key: 'Hospedagem', label: resumo(filters.hosting, (v) => rotuloHospedagem[v] || v, 'tipos'), limpar: () => setFilters((c) => ({ ...c, hosting: null })) });

  // Chip de várias escolhas: marcar/desmarcar; sem nenhum marcado = todos (null)
  const alternar = (atual: ListaFiltro, valor: string): ListaFiltro => {
    const base = atual ?? [];
    const proximo = base.includes(valor) ? base.filter((v) => v !== valor) : [...base, valor];
    return proximo.length ? proximo : null;
  };
  // UF: as 27, mais alguma diferente que esteja cadastrada nas igrejas
  const opcoesUf = Array.from(new Set([...UFS_BRASIL, ...uniqueStates.map((uf) => String(uf).toUpperCase())])).sort();

  const chipClasse = (ligado: boolean) =>
    `h-10 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-all ${
      ligado
        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-50'
    }`;
  const selectClasse = 'h-[50px] w-full appearance-none rounded-[14px] border-[1.5px] border-slate-200 bg-white pl-3.5 pr-10 text-[15px] font-medium tracking-normal text-slate-900 outline-none focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white';
  const tituloFiltro = 'text-xs font-bold tracking-[.06em] text-slate-500 dark:text-slate-400';

  const renderFiltrosDrawer = () => (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Filtros"
      onKeyDown={(event) => { if (event.key === 'Escape') setFiltrosAbertos(false); }}
    >
      <div className="absolute inset-0 bg-slate-900/40" onClick={() => setFiltrosAbertos(false)} />
      <aside className="relative flex h-full w-[min(440px,100%)] flex-col bg-white shadow-[-20px_0_50px_-20px_rgba(15,23,42,.35)] dark:bg-slate-800">
        <div className="flex items-center gap-3.5 border-b border-[#eef2f6] px-[22px] py-5 dark:border-slate-700">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <SlidersHorizontal className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="text-lg font-extrabold">Filtros</span>
            <span className="text-[13px] text-slate-500 dark:text-slate-400">Refine quais igrejas aparecem na lista</span>
          </div>
          <button type="button" onClick={() => setFiltrosAbertos(false)} aria-label="Fechar" className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden p-[22px]">
          <div className="flex flex-col gap-2.5">
            <span className={tituloFiltro}>SITUAÇÃO</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFilters((c) => ({ ...c, status: null }))} className={chipClasse(!temFiltro(filters.status))}>
                Todas
              </button>
              {([['active', 'Ativas'], ['inactive', 'Inativas']] as const).map(([valor, rotulo]) => (
                <button key={valor} type="button" onClick={() => setFilters((c) => ({ ...c, status: alternar(c.status, valor) }))} className={chipClasse(!!filters.status?.includes(valor))}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>

          {campoVisible && (
            <label className={`flex flex-col gap-2.5 ${tituloFiltro}`}>
              CAMPO
              <span className="relative min-w-0">
                <select
                  value={filters.campoId}
                  onChange={(event) => setFilters((c) => ({ ...c, campoId: event.target.value, regionalIds: null }))}
                  disabled={Boolean(selectedFieldId)}
                  className={selectClasse}
                >
                  <option value="">Todos os campos</option>
                  {campos.map((campo) => <option key={campo.id} value={campo.id}>{campo.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              </span>
            </label>
          )}

          <div className="flex flex-col gap-2.5">
            <span className={tituloFiltro}>REGIONAL</span>
            <MultiSelectDropdown
              searchable
              options={filteredRegionais.map((regional) => ({ value: regional.id, label: regional.name }))}
              value={filters.regionalIds}
              onChange={(next) => setFilters((c) => ({ ...c, regionalIds: next }))}
              allLabel="Todas as regionais"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-2.5">
              <span className={tituloFiltro}>UF</span>
              <MultiSelectDropdown
                searchable
                options={opcoesUf.map((uf) => ({ value: uf, label: uf }))}
                value={filters.states}
                onChange={(next) => setFilters((c) => ({ ...c, states: next }))}
                allLabel="Todas"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2.5">
              <span className={tituloFiltro}>ZONA</span>
              <MultiSelectDropdown
                options={zoneOptions.map((zona) => ({ value: zona, label: zona }))}
                value={filters.zones}
                onChange={(next) => setFilters((c) => ({ ...c, zones: next }))}
                allLabel="Todas"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className={tituloFiltro}>HOSPEDAGEM</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFilters((c) => ({ ...c, hosting: null }))} className={chipClasse(!temFiltro(filters.hosting))}>
                Todas
              </button>
              {([['host', 'Hospedeiras'], ['hosted', 'Anexas'], ['unlinked', 'Sem vínculo']] as const).map(([valor, rotulo]) => (
                <button key={valor} type="button" onClick={() => setFilters((c) => ({ ...c, hosting: alternar(c.hosting, valor) }))} className={chipClasse(!!filters.hosting?.includes(valor))}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 border-t border-[#eef2f6] px-[22px] py-4 dark:border-slate-700">
          <button type="button" onClick={resetFilters} className="h-[52px] rounded-[14px] border border-slate-200 bg-white px-[18px] text-[15px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            Limpar
          </button>
          <button type="button" onClick={() => { setFiltrosAbertos(false); runSearch(); }} disabled={loading} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-slate-900 text-[15px] font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
            <Search className="h-[18px] w-[18px]" strokeWidth={2.2} />
            Buscar
          </button>
        </div>
      </aside>
    </div>
  );

  const renderListView = () => (
    <div className="space-y-4">
      {filtrosAbertos && renderFiltrosDrawer()}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100">
              <Building2 className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-[-.01em] text-slate-900 dark:text-slate-50">Gestão de Igrejas</h1>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Permissao chave="churches.churches.imprimir" rotulo="Imprimir — Churches" herda="churches.view">
              <button
                type="button"
                onClick={() => setPrintModalOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Printer className="h-4 w-4" />
                Imprimir
              </button>
            </Permissao>
            <Permissao chave="churches.churches.nova_igreja" rotulo="Nova Igreja — Churches" herda="churches.view">
              <button
                type="button"
                onClick={openNewChurch}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-slate-900 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <Plus className="h-5 w-5" />
                Nova Igreja
              </button>
            </Permissao>
          </div>
        </div>

        {/* Modelo da Lista de Membros: busca + Filtros (painel lateral) + limpar +
            Buscar numa linha só, e os números logo abaixo. Os filtros só valem
            no Buscar, como antes. */}
        <div className="flex flex-wrap items-stretch gap-3">
          <div className="flex min-w-0 flex-[1_1_380px] gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={2} />
              <input
                type="text"
                value={filters.search}
                onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                onKeyDown={(event) => { if (event.key === 'Enter') runSearch(); }}
                placeholder="Nome, código, dirigente, cidade..."
                className="h-full min-h-[52px] w-full rounded-2xl border-[1.5px] border-slate-200 bg-white pl-12 pr-10 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-900 focus:shadow-[0_0_0_4px_rgba(15,23,42,.08)] dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:focus:border-slate-300"
              />
              {filters.search ? (
                <button
                  type="button"
                  onClick={() => setFilters((current) => ({ ...current, search: '' }))}
                  title="Limpar busca"
                  aria-label="Limpar busca"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setFiltrosAbertos(true)}
              title="Filtros"
              className={`flex min-h-[52px] flex-none items-center gap-2 rounded-2xl border-[1.5px] bg-white px-[15px] text-sm font-semibold text-slate-900 hover:border-slate-900 md:px-[18px] dark:bg-slate-800 dark:text-white ${
                filtrosAtivos.length ? 'border-slate-900 dark:border-slate-300' : 'border-slate-200 dark:border-slate-600'
              }`}
            >
              <SlidersHorizontal className="h-[19px] w-[19px]" strokeWidth={2} />
              <span className="hidden md:inline">Filtros</span>
              {filtrosAtivos.length > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1.5 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">
                  {filtrosAtivos.length}
                </span>
              )}
            </button>
            {filtrosAtivos.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                title="Limpar filtros"
                aria-label="Limpar filtros"
                className="grid min-h-[52px] w-[52px] flex-none place-items-center rounded-2xl border-[1.5px] border-slate-200 bg-white text-slate-600 hover:border-slate-900 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
              >
                <FilterX className="h-[19px] w-[19px]" strokeWidth={2} />
              </button>
            )}
            <button
              type="button"
              onClick={runSearch}
              disabled={loading}
              title="Buscar"
              className="flex min-h-[52px] flex-none items-center gap-2 rounded-2xl bg-slate-900 px-[15px] text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 md:px-[18px] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Search className="h-[19px] w-[19px]" strokeWidth={2.2} />
              <span className="hidden md:inline">{loading ? 'Buscando...' : 'Buscar'}</span>
            </button>
            <Permissao chave="churches.churches.menu_exportar" rotulo="Exportar (menu) — Churches" herda="churches.view">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={!hasSearched || !sortedChurches.length || Boolean(exporting)}
                    title={!hasSearched ? 'Busque antes de exportar.' : 'Exportar as igrejas dos filtros atuais'}
                    className="flex min-h-[52px] flex-none items-center gap-2 rounded-2xl border-[1.5px] border-slate-200 bg-white px-[15px] text-sm font-semibold text-slate-900 hover:border-slate-900 disabled:opacity-50 md:px-[18px] dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                  >
                    <Download className="h-[19px] w-[19px]" strokeWidth={2} />
                    <span className="hidden md:inline">{exporting ? 'Exportando...' : 'Exportar'}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel>Exportar {sortedChurches.length} registros</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => exportChurches('xlsx')}>
                    <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" />
                    Excel (.xlsx)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportChurches('csv')}>
                    <Download className="mr-2 h-4 w-4 text-slate-500" />
                    CSV (.csv)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Permissao>
          </div>

          {/* Números: clicar troca só o filtro de situação (vale no Buscar). */}
          <CartoesTotais>
            {([
              { label: 'Total', valor: contagemSituacao.total, status: '', Icone: Building2, bg: 'bg-[#f1f5f9]', fg: 'text-[#334155]' },
              { label: 'Ativas', valor: contagemSituacao.ativas, status: 'active', Icone: CheckCircle2, bg: 'bg-[#dcfce7]', fg: 'text-[#15803d]' },
              { label: 'Inativas', valor: contagemSituacao.inativas, status: 'inactive', Icone: PauseCircle, bg: 'bg-[#fee2e2]', fg: 'text-[#b91c1c]' },
            ] as const).map((card) => {
              const ligado = card.status
                ? filters.status?.length === 1 && filters.status[0] === card.status
                : !temFiltro(filters.status);
              return (
                <button
                  key={card.label}
                  type="button"
                  title={card.status ? `Filtrar só ${card.label.toLowerCase()} (aplica no Buscar)` : 'Todas as situações (aplica no Buscar)'}
                  onClick={() => setFilters((current) => ({ ...current, status: card.status ? [card.status] : null }))}
                  className={`flex flex-[1_0_auto] items-center gap-2.5 rounded-2xl border-[1.5px] bg-white py-2 pl-2 pr-3.5 text-left transition-colors hover:border-slate-900 dark:bg-slate-800 ${
                    ligado && hasSearched ? 'border-slate-900 dark:border-slate-300' : 'border-[#e8ecf1] dark:border-slate-700'
                  }`}
                >
                  <span className={`grid h-[38px] w-[38px] flex-none place-items-center rounded-xl ${card.bg} ${card.fg}`}>
                    <card.Icone className="h-[19px] w-[19px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-[19px] font-extrabold leading-[1.15] tracking-[-.02em]">{hasSearched ? card.valor : '—'}</span>
                    <span className="whitespace-nowrap text-xs font-semibold text-slate-500 dark:text-slate-400">{card.label}</span>
                  </span>
                </button>
              );
            })}
          </CartoesTotais>
        </div>

        {/* Filtros ligados, cada um com o seu X — como na Lista de Membros. */}
        {filtrosAtivos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {filtrosAtivos.map((filtro) => (
              <span key={filtro.key} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-3 pr-1.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                <span className="text-slate-400">{filtro.key}:</span> {filtro.label}
                {filtro.limpar && (
                  <button type="button" onClick={filtro.limpar} aria-label={`Remover ${filtro.key}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        {loading ? <div className="px-5 py-8 text-sm text-slate-500">Carregando igrejas...</div> : null}
        {error ? <div className="mx-5 mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {!loading && !hasSearched ? (
          <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-purple-100 dark:bg-purple-950/40">
              <Search className="h-7 w-7 text-purple-600 dark:text-purple-300" />
            </div>
            <p className="text-base font-semibold text-slate-800 dark:text-slate-100">Nenhuma busca feita ainda</p>
            <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
              A lista não carrega sozinha para a tela abrir na hora. Ajuste os filtros acima
              e clique em <strong>Buscar</strong> para ver as igrejas.
            </p>
            <button
              type="button"
              onClick={runSearch}
              className="mt-1 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
            >
              <Search className="h-4 w-4" />
              Buscar igrejas
            </button>
          </div>
        ) : null}

        {!loading && hasSearched ? (
          <>
            <div className="px-5 py-4">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    {visibleColumnsList.map((column) => {
                      const sortKey = column.key === 'campo' ? 'campoName' : column.key === 'regional' ? 'regionalName' : column.key === 'status' ? 'statusLabel' : column.key;
                      return (
                        <TableHead key={column.key} className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setSortConfig((current) => ({ key: sortKey, direction: current.key === sortKey && current.direction === 'asc' ? 'desc' : 'asc' }))}
                            className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                          >
                            {column.label}
                            <ArrowUpDown className="h-3.5 w-3.5" />
                          </button>
                        </TableHead>
                      );
                    })}
                    {visibleColumns.actions ? (
                      <TableHead className="px-3 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Acoes</span>
                          {/* Escolher colunas é ajuste DA TABELA: mora no cabeçalho
                              dela, não na barra de filtros. */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                title="Colunas da tabela"
                                className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              >
                                <Settings className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuLabel>Colunas da tabela</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              {columnDefinitions.map((column) => (
                                <DropdownMenuCheckboxItem
                                  key={column.key}
                                  checked={visibleColumns[column.key]}
                                  onCheckedChange={(checked) => setVisibleColumns((current) => ({ ...current, [column.key]: Boolean(checked) }))}
                                >
                                  {column.label}
                                </DropdownMenuCheckboxItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedChurches.map((church) => (
                    <TableRow
                      key={church.id}
                      // A linha inteira abre o cadastro — o botão Editar continua
                      // existindo para quem procura o rótulo.
                      onClick={() => openChurchDetail(church.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openChurchDetail(church.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      title="Abrir cadastro da igreja"
                      // Fundo branco e limpo: a separação fica por conta da linha
                      // divisória. O `bg-white` explícito também neutraliza o
                      // `hover:bg-muted/50` cinza que o TableRow do projeto traz
                      // embutido — o realce do hover é o roxo, não o cinza.
                      className="cursor-pointer border-slate-200 bg-white transition-colors hover:bg-purple-50 focus:bg-purple-50 focus:outline-none dark:bg-slate-950 dark:hover:bg-slate-800 dark:focus:bg-slate-800"
                    >
                      {visibleColumns.code ? <TableCell className="px-3 py-3 font-medium text-slate-900 dark:text-slate-100">{church.code}</TableCell> : null}
                      {visibleColumns.name ? (
                        <TableCell className="px-3 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{church.name}</div>
                          <div className="text-xs text-slate-400">{church.documentNumber || 'Sem documento'}</div>
                        </TableCell>
                      ) : null}
                      {campoVisible && visibleColumns.campo ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.campoName}</TableCell> : null}
                      {visibleColumns.regional ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.regionalName}</TableCell> : null}
                      {visibleColumns.leader ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.leader}</TableCell> : null}
                      {visibleColumns.zone ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.zone || '-'}</TableCell> : null}
                      {visibleColumns.hostingLabel ? (
                        <TableCell className="px-3 py-3">
                          {church.isHost ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setHostedListFor(church);
                              }}
                              title={`Ver as ${church.hostedCount} igrejas anexas a ${church.name}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-900/50 dark:bg-purple-950/30 dark:text-purple-300"
                            >
                              <Network className="h-3.5 w-3.5" />
                              Hospedeira
                              <span className="rounded-full bg-purple-600 px-1.5 text-[10px] text-white">{church.hostedCount}</span>
                            </button>
                          ) : church.hostChurchName ? (
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              <CornerDownRight className="h-3.5 w-3.5 text-slate-400" />
                              {church.hostChurchName}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </TableCell>
                      ) : null}
                      {visibleColumns.city ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.city}</TableCell> : null}
                      {visibleColumns.state ? <TableCell className="px-3 py-3 text-slate-700 dark:text-slate-300">{church.state}</TableCell> : null}
                      {visibleColumns.status ? (
                        <TableCell className="px-3 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${church.status === 'inactive' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {church.statusLabel}
                          </span>
                        </TableCell>
                      ) : null}
                      {visibleColumns.actions ? (
                        // Sem o stopPropagation, Excluir dispararia o clique da
                        // linha junto e abriria o cadastro por cima do diálogo.
                        <TableCell className="px-3 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                          <div className="flex justify-end gap-2">
                            <Permissao chave="churches.churches.editar" rotulo="Editar — Churches" herda="churches.view">
                              <button
                                type="button"
                                onClick={() => openChurchDetail(church.id)}
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </button>
                            </Permissao>
                            <Permissao chave="churches.churches.excluir" rotulo="Excluir — Churches" herda="churches.view">
                              <button
                                type="button"
                                onClick={() => deleteChurch(church)}
                                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Excluir
                              </button>
                            </Permissao>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                {/* A contagem vive aqui, junto da paginação: o bloco de título
                    que a exibia saiu por repetir o cabeçalho da tela. */}
                <span className="mr-2 hidden sm:inline">
                  Exibindo {listFrom} a {listTo} de {sortedChurches.length}
                  {sortedChurches.length !== churches.length ? ` (de ${churches.length})` : ''}
                </span>
                <span>Linhas por pagina</span>
                <select
                  value={pageSize}
                  onChange={(event) => setPageSize(Number(event.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {pageSizeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <Pagination className="mx-0 w-auto justify-start lg:justify-end">
                <PaginationContent>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                    <PaginationItem key={pageNumber}>
                      <PaginationLink
                        href="#"
                        isActive={pageNumber === page}
                        onClick={(event) => {
                          event.preventDefault();
                          setPage(pageNumber);
                        }}
                      >
                        {pageNumber}
                      </PaginationLink>
                    </PaginationItem>
                  ))}
                </PaginationContent>
              </Pagination>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );

  const renderSaveGate = () => (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
      Salve a igreja na aba Dados para liberar esta etapa.
    </div>
  );

  const renderChurchDataSection = () => (
    <SectionCard
      title={form.id ? 'Dados Principais' : 'Nova Igreja'}
      description={form.id ? 'Informacoes cadastrais da igreja' : 'Cadastro inicial simplificado para abrir a igreja dentro do campo atual.'}
      actions={
        <Permissao chave="churches.churches.salvar_dados_criar_igreja" rotulo="Salvar dados Criar igreja — Churches" herda="churches.view">
          <button
            type="button"
            onClick={saveChurch}
            disabled={savingChurch}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {savingChurch ? 'Salvando...' : form.id ? 'Salvar dados' : 'Criar igreja'}
          </button>
        </Permissao>
      }
    >
      <div className="grid gap-4 xl:grid-cols-4">
        <label className={labelClass}>
          Dirigente Atual
          <input value={form.currentLeaderName} onChange={(event) => setForm((current) => ({ ...current, currentLeaderName: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Rol do Dirigente
          <input value={form.leaderRoll} onChange={(event) => setForm((current) => ({ ...current, leaderRoll: event.target.value }))} className={fieldClass} />
        </label>
        {campoVisible && (
        <label className={labelClass}>
          Campo
          <select value={form.campoId} onChange={(event) => setForm((current) => ({ ...current, campoId: event.target.value, regionalId: '', headquartersId: '' }))} disabled={Boolean(selectedFieldId)} className={fieldClass}>
            <option value="">Selecione o campo</option>
            {campos.map((campo) => (
              <option key={campo.id} value={campo.id}>{campo.name}</option>
            ))}
          </select>
        </label>
        )}
        <label className={labelClass}>
          Regional
          <select value={form.regionalId} onChange={(event) => setForm((current) => ({ ...current, regionalId: event.target.value }))} className={fieldClass}>
            <option value="">Selecione a regional</option>
            {formRegionais.map((regional) => (
              <option key={regional.id} value={regional.id}>{regional.name}</option>
            ))}
          </select>
        </label>

        <label className={labelClass}>
          Igreja Sede
          <select value={form.headquartersId} onChange={(event) => setForm((current) => ({ ...current, headquartersId: event.target.value }))} className={fieldClass}>
            <option value="">Selecione a igreja sede</option>
            {availableHeadquarters.map((item) => (
              <option key={item.id} value={item.id}>{item.churchName}{item.regionalName ? ` · ${item.regionalName}` : ''}</option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Hash
          <input value={form.hash} onChange={(event) => setForm((current) => ({ ...current, hash: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Data Entrada
          <input type="date" value={form.entryDate} onChange={(event) => setForm((current) => ({ ...current, entryDate: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Data Saida
          <input type="date" value={form.exitDate} onChange={(event) => setForm((current) => ({ ...current, exitDate: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Codigo
          <input value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} className={fieldClass} />
        </label>

        <label className={`${labelClass} xl:col-span-2`}>
          Nome Completo
          <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className={fieldClass} />
        </label>
        <label className={`${labelClass} xl:col-span-2`}>
          Nome Placa
          <input value={form.plateName} onChange={(event) => setForm((current) => ({ ...current, plateName: event.target.value }))} className={fieldClass} />
        </label>

        <label className={labelClass}>
          Tipo Documento
          <select value={form.documentType} onChange={(event) => setForm((current) => ({ ...current, documentType: event.target.value }))} className={fieldClass}>
            <option value="CNPJ">CNPJ</option>
            <option value="OUTRO">Outro</option>
          </select>
        </label>
        <label className={`${labelClass} xl:col-span-2`}>
          Documento (CNPJ/Outro)
          <input value={form.documentNumber} onChange={(event) => setForm((current) => ({ ...current, documentNumber: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Data Fundacao
          <input type="date" value={form.foundedAt} onChange={(event) => setForm((current) => ({ ...current, foundedAt: event.target.value }))} className={fieldClass} />
        </label>

        <label className={labelClass}>
          CEP
          <div className="flex gap-2">
            <input
              value={form.addressZipcode}
              inputMode="numeric"
              onChange={(event) => {
                const valor = formatZipcode(event.target.value);
                setForm((current) => ({ ...current, addressZipcode: valor }));
                if (normalizeZipcode(valor).length === 8) void lookupZipcode(valor, true);
                else cepPedido.current = '';
              }}
              placeholder="00000-000"
              className={`${fieldClass} flex-1`}
            />
            <button
              type="button"
              onClick={() => void lookupZipcode()}
              disabled={zipcodeLookupLoading}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              {zipcodeLookupLoading ? 'Buscando...' : 'Buscar CEP'}
            </button>
          </div>
          {(() => {
            const status: CepStatus = cepBusca.cep && cepBusca.cep === normalizeZipcode(form.addressZipcode) ? cepBusca.status : 'idle';
            const texto = status === 'ok' ? 'Endereço encontrado.' : CEP_MENSAGEM[status].texto;
            return <span className={`text-xs font-medium ${CEP_MENSAGEM[status].cor}`}>{texto}</span>;
          })()}
        </label>
        <label className={labelClass}>
          Cidade
          <input value={form.addressCity} onChange={(event) => setForm((current) => ({ ...current, addressCity: event.target.value }))} className={fieldClass} />
        </label>
        <label className={labelClass}>
          UF
          <input value={form.addressState} onChange={(event) => setForm((current) => ({ ...current, addressState: event.target.value.toUpperCase() }))} maxLength={2} className={fieldClass} />
        </label>
        <label className={labelClass}>
          Bairro
          <input value={form.addressNeighborhood} onChange={(event) => setForm((current) => ({ ...current, addressNeighborhood: event.target.value }))} className={fieldClass} />
        </label>

        {/* Coluna da esquerda: logradouro e o bloco de zona/hospedagem empilhados,
            ocupando o vazio que sobrava ao lado do painel de Posicao Geografica. */}
        <div className="flex flex-col gap-4 xl:col-span-2">
          <label className={labelClass}>
            Logradouro
            <input value={form.addressStreet} onChange={(event) => setForm((current) => ({ ...current, addressStreet: event.target.value }))} className={fieldClass} />
          </label>

          <label className={labelClass}>
            Zona
            <input
              list="church-zone-options"
              value={form.zone}
              onChange={(event) => setForm((current) => ({ ...current, zone: event.target.value }))}
              placeholder="Zona Leste, Zona Sul..."
              className={fieldClass}
            />
            <datalist id="church-zone-options">
              {zoneOptions.map((item) => <option key={item} value={item} />)}
            </datalist>
          </label>

          <div className={mutedPanelClass}>
            <SwitchField
              checked={form.isHost}
              onChange={(checked) => {
                setForm((current) => ({ ...current, isHost: checked, hostChurchId: checked ? '' : current.hostChurchId }));
                if (checked && form.id) openHostedPicker();
              }}
              label="E uma igreja hospedeira"
            />
          </div>

          {/* Anexas e templo proprio dividem a ultima linha da coluna. */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Anexa só faz sentido quando a própria igreja não é hospedeira. */}
            {form.isHost ? (
            <div className={labelClass}>
              Igrejas anexas
              <div className={`flex h-full w-full items-center justify-between gap-3 ${mutedPanelClass}`}>
                <span className="min-w-0 truncate text-sm text-slate-700 dark:text-slate-200">
                  {hostedChurches.length
                    ? `${hostedChurches.length} igreja${hostedChurches.length > 1 ? 's' : ''} anexa${hostedChurches.length > 1 ? 's' : ''} a esta hospedeira.`
                    : 'Nenhuma igreja anexada ainda.'}
                </span>
                <button
                  type="button"
                  onClick={() => openHostedPicker()}
                  disabled={!form.id}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"
                >
                  <Link2 className="h-4 w-4" />
                  Selecionar igrejas filhas
                </button>
              </div>
            </div>
          ) : (
            <label className={labelClass}>
              Anexa à hospedeira
              <select
                value={form.hostChurchId}
                onChange={(event) => setForm((current) => ({ ...current, hostChurchId: event.target.value }))}
                className={fieldClass}
              >
                <option value="">Nao anexada a nenhuma hospedeira</option>
                {hostOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}{item.zone ? ` — ${item.zone}` : ''}
                  </option>
                ))}
              </select>
            </label>
            )}

            {/* Sobe a altura do rotulo do vizinho para os dois paineis ficarem
                do mesmo tamanho e alinhados na linha. */}
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-transparent select-none" aria-hidden="true">.</span>
              <div className={`flex h-full w-full items-center ${mutedPanelClass}`}>
                <SwitchField checked={form.hasOwnTemple} onChange={(checked) => setForm((current) => ({ ...current, hasOwnTemple: checked }))} label="Possui um templo proprio" />
              </div>
            </div>
          </div>
        </div>
        <label className={`${labelClass} xl:col-span-2`}>
          Posicao Geografica
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="grid gap-3 md:grid-cols-2">
              <input placeholder="Latitude" value={form.latitude} onChange={(event) => setForm((current) => ({ ...current, latitude: event.target.value }))} className={fieldClass} />
              <input placeholder="Longitude" value={form.longitude} onChange={(event) => setForm((current) => ({ ...current, longitude: event.target.value }))} className={fieldClass} />
            </div>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Use o CEP ou abra o localizador para escolher o endereço e preencher as coordenadas automaticamente.
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => searchLocationCandidates()} disabled={locationSearchLoading} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  {locationSearchLoading ? 'Localizando...' : 'Buscar coordenadas'}
                </button>
                <button type="button" onClick={openLocationHelper} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                  Abrir localizador
                </button>
              </div>
            </div>
          </div>
        </label>

        <label className={`${labelClass} xl:col-span-4`}>
          Observacoes
          <textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} rows={5} className={fieldClass} />
        </label>
      </div>
    </SectionCard>
  );

  const renderDetailView = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={backToList}
            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex-1">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h1 className="text-[34px] font-semibold tracking-tight text-slate-950 dark:text-slate-50">{form.id ? 'Editar Igreja' : 'Nova Igreja'}</h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {form.code || 'Sem codigo'} {form.name ? `· ${form.name}` : ''} {form.currentLeaderName ? `· Dirigente: ${form.currentLeaderName}` : ''}
                </p>
              </div>
              <SwitchField
                checked={form.status !== 'inactive'}
                onChange={(checked) => setForm((current) => ({ ...current, status: checked ? 'active' : 'inactive' }))}
                label={form.status === 'inactive' ? 'Inativa' : 'Ativa'}
                alignEnd
              />
            </div>
          </div>
        </div>
      </div>

      {detailError ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{detailError}</div> : null}
      {detailLoading ? <div className="rounded-lg border border-slate-200 bg-white px-5 py-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">Carregando dados da igreja...</div> : null}

      {!form.id ? renderChurchDataSection() : <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4">
        <TabsList className="flex h-auto w-full flex-wrap items-end justify-start gap-x-2 gap-y-0 rounded-none border-b border-slate-200 bg-transparent px-0 py-0 dark:border-slate-800 dark:bg-transparent">
          <TabsTrigger value="dados" className={tabTriggerClass}>Dados</TabsTrigger>
          <TabsTrigger value="contatos" className={tabTriggerClass}>Contatos</TabsTrigger>
          <TabsTrigger value="trocar-dirigente" className={tabTriggerClass}>Trocar Dirigente</TabsTrigger>
          <TabsTrigger value="funcoes" className={tabTriggerClass}>Funcoes</TabsTrigger>
          <TabsTrigger value="hospedeira" className={tabTriggerClass}>Hospedeira</TabsTrigger>
          <TabsTrigger value="imagens" className={tabTriggerClass}>Imagens</TabsTrigger>
          <TabsTrigger value="aluguel" className={tabTriggerClass}>Aluguel</TabsTrigger>
          <TabsTrigger value="mapa" className={tabTriggerClass}>Mapa</TabsTrigger>
        </TabsList>

        <TabsContent value="dados">
          {renderChurchDataSection()}
        </TabsContent>

        <TabsContent value="contatos">
          {form.id ? (
            <SectionCard
              title="Contatos"
              description="Gerencie os contatos da igreja com ordenação, busca e navegação por páginas."
              actions={<Permissao chave="churches.churches.novo_contato" rotulo="Novo Contato — Churches" herda="churches.view">
                <button type="button" onClick={() => openContactModal()} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Novo Contato</button>
              </Permissao>}
            >
              <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_160px]">
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><Search className="h-3.5 w-3.5" />Buscar contato</span>
                  <input value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} placeholder="Tipo, nome, valor, observação" className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Exibir</span>
                  <select value={contactPageSize} onChange={(event) => setContactPageSize(Number(event.target.value))} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100">
                    {detailPageSizeOptions.map((option) => <option key={option} value={option}>{option} linhas</option>)}
                  </select>
                </label>
              </div>

              <div className="mb-4 grid gap-3 md:grid-cols-3">
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Total</div>
                  <div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">{churchContacts.length}</div>
                </div>
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Principais</div>
                  <div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">{churchContacts.filter((item) => item.isPrimary).length}</div>
                </div>
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Filtrados</div>
                  <div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">{filteredContacts.length}</div>
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    <TableHead><button type="button" onClick={() => setContactSortConfig((current) => ({ key: 'type', direction: current.key === 'type' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Tipo <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setContactSortConfig((current) => ({ key: 'name', direction: current.key === 'name' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Nome <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setContactSortConfig((current) => ({ key: 'value', direction: current.key === 'value' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Valor <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Observacao</TableHead>
                    <TableHead className="text-right">Acoes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedContacts.length ? paginatedContacts.map((contact) => (
                    <TableRow key={contact.id} className="border-slate-200">
                      <TableCell>{contact.type}</TableCell>
                      <TableCell>{contact.name || '-'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span>{contact.value}</span>
                          {contact.isPrimary ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-100">Principal</span> : null}
                        </div>
                      </TableCell>
                      <TableCell>{contact.notes || '-'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Permissao chave="churches.churches.editar" rotulo="Editar — Churches" herda="churches.view">
                            <button type="button" onClick={() => openContactModal(contact)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900">Editar</button>
                          </Permissao>
                          <Permissao chave="churches.churches.excluir" rotulo="Excluir — Churches" herda="churches.view">
                            <button type="button" onClick={() => removeContact(contact)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100">Excluir</button>
                          </Permissao>
                        </div>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-sm text-slate-500">Nenhum contato encontrado.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-sm text-slate-500 dark:text-slate-400">Página {Math.min(contactPage, contactTotalPages)} de {contactTotalPages}</div>
                <Pagination className="mx-0 w-auto justify-start lg:justify-end">
                  <PaginationContent>
                    {Array.from({ length: contactTotalPages }, (_, index) => index + 1).map((pageNumber) => (
                      <PaginationItem key={pageNumber}>
                        <PaginationLink href="#" isActive={pageNumber === Math.min(contactPage, contactTotalPages)} onClick={(event) => { event.preventDefault(); setContactPage(pageNumber); }}>{pageNumber}</PaginationLink>
                      </PaginationItem>
                    ))}
                  </PaginationContent>
                </Pagination>
              </div>
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="hospedeira">
          {form.id ? (
            <SectionCard
              title="Hospedeira e igrejas anexas"
              description="A hospedeira é a igreja central da regional; as anexas ficam vinculadas a ela."
              actions={
                form.isHost ? (
                  <div className="flex flex-wrap gap-2">
                    <Permissao chave="churches.churches.imprimir" rotulo="Imprimir — Churches" herda="churches.view">
                      <button type="button" onClick={() => printHostedReport()} className={tabStyleButtonClass}>
                        <Printer className="h-4 w-4" />Imprimir
                      </button>
                    </Permissao>
                    <button type="button" onClick={openHostedPicker} className={`${tabStyleButtonClass} border-slate-900 bg-slate-900 text-white hover:bg-slate-800 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900`}>
                      <Link2 className="h-4 w-4" />Selecionar igrejas filhas
                    </button>
                  </div>
                ) : null
              }
            >
              {form.isHost ? (
                <>
                  <div className="mb-4 grid gap-3 sm:grid-cols-3">
                    <div className={mutedPanelClass}>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Hospedeira</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{form.name || '-'}</div>
                    </div>
                    <div className={mutedPanelClass}>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Zona</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{form.zone || 'Nao informada'}</div>
                    </div>
                    <div className={mutedPanelClass}>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Igrejas anexas</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{hostedChurches.length}</div>
                    </div>
                  </div>

                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-200">
                        <TableHead>Codigo</TableHead>
                        <TableHead>Igreja</TableHead>
                        <TableHead>Zona</TableHead>
                        <TableHead>Regional</TableHead>
                        <TableHead>Dirigente</TableHead>
                        <TableHead>Cidade/UF</TableHead>
                        <TableHead className="text-right">Acoes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {hostedChurches.length ? hostedChurches.map((item) => (
                        <TableRow key={item.id} className="border-slate-200">
                          <TableCell>{item.code || '-'}</TableCell>
                          <TableCell>
                            <button type="button" onClick={() => openChurchDetail(item.id)} className="text-left font-medium text-slate-900 underline-offset-2 hover:text-purple-700 hover:underline dark:text-slate-100">
                              {item.name}
                            </button>
                          </TableCell>
                          <TableCell>{item.zone || '-'}</TableCell>
                          <TableCell>{item.regional?.name || '-'}</TableCell>
                          <TableCell>{item.currentLeaderName || '-'}</TableCell>
                          <TableCell>{[item.addressCity, item.addressState].filter(Boolean).join('/') || '-'}</TableCell>
                          <TableCell className="text-right">
                            <button type="button" onClick={() => detachHostedChurch(item)} className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100" title="Desanexar">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </TableCell>
                        </TableRow>
                      )) : (
                        <TableRow>
                          <TableCell colSpan={7} className="py-10 text-center text-sm text-slate-500">Nenhuma igreja anexada. Use &quot;Selecionar igrejas filhas&quot;.</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </>
              ) : (
                <div className={`${mutedPanelClass} text-sm text-slate-700 dark:text-slate-300`}>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Esta igreja não é hospedeira.</p>
                  <p className="mt-1">
                    {form.hostChurchId
                      ? <>Ela está anexada a <strong>{hostOptions.find((item) => item.id === form.hostChurchId)?.name || 'uma hospedeira'}</strong>.</>
                      : 'Marque "É uma igreja hospedeira" na aba Dados para vincular igrejas filhas, ou escolha ali a hospedeira à qual ela pertence.'}
                  </p>
                </div>
              )}
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="trocar-dirigente">
          {form.id ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-5 grid gap-3 xl:grid-cols-[minmax(280px,1.35fr)_minmax(320px,1.8fr)_180px_180px_auto]">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Dirigente Atual</div>
                  {currentLeaderMovement?.newLeaderMember?.id ? (
                    <button
                      type="button"
                      onClick={() => openMemberPreview(currentLeaderMovement.newLeaderMember.id)}
                      className="mt-2 text-left text-sm font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100"
                    >
                      {form.currentLeaderName || currentLeaderMovement.newLeaderMember.fullName}
                    </button>
                  ) : (
                    <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{form.currentLeaderName || 'Sem dirigente em exercício'}</div>
                  )}
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Rol {form.leaderRoll || 'Sem dados'} · {leaderHistory.length} movimentações</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Entrada {currentLeaderMovement ? formatDateLabel(currentLeaderMovement.entryDate) : '-'} · Saída {currentLeaderMovement?.exitDate ? formatDateLabel(currentLeaderMovement.exitDate) : 'em aberto'}
                  </div>
                </div>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><Search className="h-3.5 w-3.5" />Buscar dirigente</span>
                  <input value={leaderSearch} onChange={(event) => setLeaderSearch(event.target.value)} placeholder="Nome, indicação, função, motivo" className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><CalendarDays className="h-3.5 w-3.5" />De</span>
                  <input type="date" value={leaderDateFrom} onChange={(event) => setLeaderDateFrom(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><CalendarDays className="h-3.5 w-3.5" />Até</span>
                  <input type="date" value={leaderDateTo} onChange={(event) => setLeaderDateTo(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <div className="flex h-full flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => openLeaderReport({ kind: 'history' })} className="inline-flex h-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><Printer className="h-4 w-4" />Relatórios</button>
                  <button type="button" onClick={() => openLeaderChangeModal()} className="inline-flex h-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Trocar Dirigente</button>
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    <TableHead><button type="button" onClick={() => setLeaderSortConfig((current) => ({ key: 'previousLeader', direction: current.key === 'previousLeader' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Anterior <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><Permissao chave="churches.churches.novo_dirigente" rotulo="Novo Dirigente — Churches" herda="churches.view">
                      <button type="button" onClick={() => setLeaderSortConfig((current) => ({ key: 'newLeader', direction: current.key === 'newLeader' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Novo Dirigente <ArrowUpDown className="h-3.5 w-3.5" /></button>
                    </Permissao></TableHead>
                    <TableHead><button type="button" onClick={() => setLeaderSortConfig((current) => ({ key: 'functionName', direction: current.key === 'functionName' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Funcao <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setLeaderSortConfig((current) => ({ key: 'entryDate', direction: current.key === 'entryDate' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Entrada <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setLeaderSortConfig((current) => ({ key: 'exitDate', direction: current.key === 'exitDate' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Saída <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Indicacao</TableHead>
                    <TableHead>Membros</TableHead>
                    <TableHead>Obreiros</TableHead>
                    <TableHead className="text-right">Acoes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedLeaderHistory.length ? paginatedLeaderHistory.map((item) => (
                    <TableRow key={item.id} className="border-slate-200">
                      <TableCell>{renderLeaderCell(item.previousLeaderMember, item.previousExitDate ? `Saída ${formatDateLabel(item.previousExitDate)}` : 'Sem data de saída')}</TableCell>
                      <TableCell>{renderLeaderCell(item.newLeaderMember)}</TableCell>
                      <TableCell>{item.function?.name || '-'}</TableCell>
                      <TableCell>{formatDateLabel(item.entryDate)}</TableCell>
                      <TableCell>
                        {item.exitDate ? formatDateLabel(item.exitDate) : <span className="text-xs font-medium uppercase tracking-wide text-emerald-600">Em exercício</span>}
                      </TableCell>
                      <TableCell>{item.indicatedBy || '-'}</TableCell>
                      <TableCell>{item.totalMembers ?? '-'}</TableCell>
                      <TableCell>{item.totalWorkers ?? '-'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openLeaderReport({ recordId: item.id, kind: 'change' })}
                            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"
                            title="Relatório de troca de dirigente"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <Permissao chave="churches.churches.editar" rotulo="Editar — Churches" herda="churches.view">
                            <button
                              type="button"
                              onClick={() => openLeaderChangeModal(item)}
                              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"
                              title="Editar"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </Permissao>
                          <button
                            type="button"
                            onClick={() => setLeaderHistoryDetails(item)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"
                            title="Detalhes"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <Permissao chave="churches.churches.excluir" rotulo="Excluir — Churches" herda="churches.view">
                            <button
                              type="button"
                              onClick={() => removeLeaderHistoryItem(item)}
                              className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                              title="Excluir"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Permissao>
                        </div>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={9} className="py-10 text-center text-sm text-slate-500">Nenhuma troca de dirigente encontrada.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
                <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <span>Linhas por página</span>
                  <select value={leaderPageSize} onChange={(event) => setLeaderPageSize(Number(event.target.value))} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    {detailPageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <Pagination className="mx-0 w-auto justify-start lg:justify-end">
                  <PaginationContent>
                    {Array.from({ length: leaderTotalPages }, (_, index) => index + 1).map((pageNumber) => (
                      <PaginationItem key={pageNumber}>
                        <PaginationLink href="#" isActive={pageNumber === Math.min(leaderPage, leaderTotalPages)} onClick={(event) => { event.preventDefault(); setLeaderPage(pageNumber); }}>{pageNumber}</PaginationLink>
                      </PaginationItem>
                    ))}
                  </PaginationContent>
                </Pagination>
              </div>
            </div>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="funcoes">
          {form.id ? (
            <SectionCard
              title="Historico de Funcoes"
              description="Membros com funções atribuídas nesta igreja, com filtro por ativos, departamento e período."
              actions={<Permissao chave="churches.churches.nova_funcao" rotulo="Nova Funcao — Churches" herda="churches.view">
                <button type="button" onClick={() => openFunctionModal()} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nova Funcao</button>
              </Permissao>}
            >
              <div className="mb-5 grid gap-4 xl:grid-cols-5">
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60 xl:col-span-2">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><Search className="h-3.5 w-3.5" />Buscar função</span>
                  <input value={functionSearch} onChange={(event) => setFunctionSearch(event.target.value)} placeholder="Membro, função, departamento" className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><CalendarDays className="h-3.5 w-3.5" />De</span>
                  <input type="date" value={functionDateFrom} onChange={(event) => setFunctionDateFrom(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><CalendarDays className="h-3.5 w-3.5" />Até</span>
                  <input type="date" value={functionDateTo} onChange={(event) => setFunctionDateTo(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Status</span>
                  <select value={functionStatusFilter} onChange={(event) => setFunctionStatusFilter(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100">
                    <option value="all">Todas</option>
                    <option value="active">Somente ativas</option>
                    <option value="inactive">Somente encerradas</option>
                  </select>
                </label>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    <TableHead><button type="button" onClick={() => setFunctionSortConfig((current) => ({ key: 'memberName', direction: current.key === 'memberName' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Membro <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setFunctionSortConfig((current) => ({ key: 'functionName', direction: current.key === 'functionName' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Funcao <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Departamento</TableHead>
                    <TableHead><button type="button" onClick={() => setFunctionSortConfig((current) => ({ key: 'startDate', direction: current.key === 'startDate' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Inicio <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setFunctionSortConfig((current) => ({ key: 'endDate', direction: current.key === 'endDate' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Termino <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Observacao</TableHead>
                    <TableHead className="text-right">Acoes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedFunctions.length ? paginatedFunctions.map((item) => (
                    <TableRow key={item.id} className="border-slate-200">
                      <TableCell>{item.member?.fullName || '-'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span>{item.function?.name || '-'}</span>
                          {item.isActive ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Ativa</span> : null}
                        </div>
                      </TableCell>
                      <TableCell>{item.department || '-'}</TableCell>
                      <TableCell>{formatDateLabel(item.startDate)}</TableCell>
                      <TableCell>{formatDateLabel(item.endDate)}</TableCell>
                      <TableCell>{item.notes || '-'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Permissao chave="churches.churches.editar" rotulo="Editar — Churches" herda="churches.view">
                            <button type="button" onClick={() => openFunctionModal(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900">Editar</button>
                          </Permissao>
                          <Permissao chave="churches.churches.excluir" rotulo="Excluir — Churches" herda="churches.view">
                            <button type="button" onClick={() => removeFunctionAssignment(item)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100">Excluir</button>
                          </Permissao>
                        </div>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-sm text-slate-500">Nenhuma função encontrada.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
                <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <span>Linhas por página</span>
                  <select value={functionPageSize} onChange={(event) => setFunctionPageSize(Number(event.target.value))} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    {detailPageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <Pagination className="mx-0 w-auto justify-start lg:justify-end">
                  <PaginationContent>
                    {Array.from({ length: functionTotalPages }, (_, index) => index + 1).map((pageNumber) => (
                      <PaginationItem key={pageNumber}>
                        <PaginationLink href="#" isActive={pageNumber === Math.min(functionPage, functionTotalPages)} onClick={(event) => { event.preventDefault(); setFunctionPage(pageNumber); }}>{pageNumber}</PaginationLink>
                      </PaginationItem>
                    ))}
                  </PaginationContent>
                </Pagination>
              </div>
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="imagens">
          {form.id ? (
            <SectionCard
              title="Imagens da Igreja"
              description="Envie uma ou várias imagens, visualize em grade e abra um visualizador com zoom, rotação e download."
              actions={<label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Upload className="h-4 w-4" />{uploadingPhotos ? 'Enviando...' : 'Enviar imagens'}<input type="file" accept="image/*" multiple className="hidden" onChange={(event) => handlePhotoFilesSelected(event.target.files)} disabled={uploadingPhotos} /></label>}
            >
              <div className="mb-5 grid gap-4 md:grid-cols-3">
                <div className={`rounded-xl ${mutedPanelClass}`}><div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Total</div><div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">{churchPhotos.length}</div></div>
                <div className={`rounded-xl ${mutedPanelClass}`}><div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Último envio</div><div className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{churchPhotos[0] ? formatDateLabel(churchPhotos[0].createdAt) : 'Sem imagens'}</div></div>
                <div className={`rounded-xl ${mutedPanelClass}`}><div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Ação rápida</div><div className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">Clique para ampliar</div></div>
              </div>

              {churchPhotos.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {churchPhotos.map((photo) => (
                    <div key={photo.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50">
                      <button type="button" onClick={() => { setPhotoPreview(photo); setPhotoZoom(1); setPhotoRotation(0); }} className="block w-full text-left">
                        <div className="aspect-[4/3] overflow-hidden bg-slate-200 dark:bg-slate-800">
                          <img src={getImageUrl(photo.photoUrl)} alt={photo.fieldName || form.name || 'Imagem da igreja'} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                        </div>
                      </button>
                      <div className="space-y-3 px-4 py-3">
                        <div>
                          <div className="line-clamp-1 text-sm font-semibold text-slate-950 dark:text-slate-50">{photo.fieldName || form.name || 'Imagem da igreja'}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{formatDateLabel(photo.createdAt)}</div>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => { setPhotoPreview(photo); setPhotoZoom(1); setPhotoRotation(0); }} className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-950">Visualizar</button>
                          <button type="button" onClick={() => removePhoto(photo)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100">Excluir</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-16 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                  Nenhuma imagem cadastrada. Use o botão acima para enviar uma ou várias fotos da igreja.
                </div>
              )}
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="aluguel">
          {form.id ? (
            <SectionCard
              title="Controle de Aluguel"
              description="Registre pagamentos, endereço, proprietário, documento e recibo do imóvel alugado."
              actions={<button type="button" onClick={() => openRentModal()} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Novo Lançamento</button>}
            >
              <div className="mb-5 grid gap-4 xl:grid-cols-5">
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60 xl:col-span-2">
                  <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400"><Search className="h-3.5 w-3.5" />Buscar lançamento</span>
                  <input value={rentSearch} onChange={(event) => setRentSearch(event.target.value)} placeholder="Cidade, endereço, proprietário, CPF/CNPJ" className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Pago de</span>
                  <input type="date" value={rentDateFrom} onChange={(event) => setRentDateFrom(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Pago até</span>
                  <input type="date" value={rentDateTo} onChange={(event) => setRentDateTo(event.target.value)} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100" />
                </label>
                <label className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Exibir</span>
                  <select value={rentPageSize} onChange={(event) => setRentPageSize(Number(event.target.value))} className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100">
                    {detailPageSizeOptions.map((option) => <option key={option} value={option}>{option} linhas</option>)}
                  </select>
                </label>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200">
                    <TableHead><button type="button" onClick={() => setRentSortConfig((current) => ({ key: 'paidAt', direction: current.key === 'paidAt' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Pagamento <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead><button type="button" onClick={() => setRentSortConfig((current) => ({ key: 'city', direction: current.key === 'city' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Cidade <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Endereço</TableHead>
                    <TableHead><button type="button" onClick={() => setRentSortConfig((current) => ({ key: 'amount', direction: current.key === 'amount' && current.direction === 'asc' ? 'desc' : 'asc' }))} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500">Valor <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                    <TableHead>Proprietário</TableHead>
                    <TableHead>Recibo</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRentRecords.length ? paginatedRentRecords.map((item) => (
                    <TableRow key={item.id} className="border-slate-200">
                      <TableCell>{formatDateLabel(item.paidAt)}</TableCell>
                      <TableCell>{item.city || '-'}</TableCell>
                      <TableCell>{item.address || '-'}</TableCell>
                      <TableCell>{formatCurrency(item.amount)}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{item.ownerName || '-'}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.ownerDocumentType || '-'} {item.ownerDocumentNumber || ''}</div>
                      </TableCell>
                      <TableCell>
                        {item.receiptUrl ? <a href={item.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"><ExternalLink className="h-3.5 w-3.5" />Abrir</a> : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => openRentModal(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900">Editar</button>
                          <button type="button" onClick={() => removeRentRecord(item)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100">Excluir</button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-sm text-slate-500">Nenhum lançamento de aluguel encontrado.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              <div className="mt-4 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-sm text-slate-500 dark:text-slate-400">Página {Math.min(rentPage, rentTotalPages)} de {rentTotalPages}</div>
                <Pagination className="mx-0 w-auto justify-start lg:justify-end">
                  <PaginationContent>
                    {Array.from({ length: rentTotalPages }, (_, index) => index + 1).map((pageNumber) => (
                      <PaginationItem key={pageNumber}>
                        <PaginationLink href="#" isActive={pageNumber === Math.min(rentPage, rentTotalPages)} onClick={(event) => { event.preventDefault(); setRentPage(pageNumber); }}>{pageNumber}</PaginationLink>
                      </PaginationItem>
                    ))}
                  </PaginationContent>
                </Pagination>
              </div>
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>

        <TabsContent value="mapa">
          {form.id ? (
            <SectionCard
              title="Mapa da Igreja"
              description="Visualize a localização no Google Maps usando coordenadas quando existirem ou o endereço cadastrado como fallback."
              actions={mapLinkUrl ? <a href={mapLinkUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><ExternalLink className="h-4 w-4" />Abrir no Google Maps</a> : null}
            >
              <div className="mb-5 grid gap-4 lg:grid-cols-3">
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Coordenadas</div>
                  <div className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{form.latitude && form.longitude ? `${form.latitude}, ${form.longitude}` : 'Não informadas'}</div>
                </div>
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Endereço usado</div>
                  <div className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{[form.addressStreet, form.addressNeighborhood, form.addressCity, form.addressState].filter(Boolean).join(' · ') || 'Sem endereço suficiente'}</div>
                </div>
                <div className={`rounded-xl ${mutedPanelClass}`}>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Origem</div>
                  <div className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{form.latitude && form.longitude ? 'Coordenadas cadastradas' : 'Endereço da igreja'}</div>
                </div>
              </div>

              {mapEmbedUrl ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 border-b border-[#eef2f6] bg-[#f8fafc] dark:border-slate-700 dark:bg-slate-800 px-4 py-3 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"><MapPinned className="h-4 w-4" />Mapa embutido</div>
                  <iframe title="Mapa da igreja" src={mapEmbedUrl} className="h-[420px] w-full bg-slate-100" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-16 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                  Informe latitude/longitude ou complete o endereço da igreja na aba Dados para habilitar o mapa.
                </div>
              )}
            </SectionCard>
          ) : renderSaveGate()}
        </TabsContent>
      </Tabs>}
    </div>
  );

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-900">
      <div>{viewMode === 'list' ? renderListView() : renderDetailView()}</div>

      <Dialog open={contactModalOpen} onOpenChange={setContactModalOpen}>
        <DialogContent className={`max-w-xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>{contactForm.id ? 'Editar Contato' : 'Novo Contato'}</DialogTitle>
              <DialogDescription>CRUD completo de contatos vinculados a igreja.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 py-5">
            <label className={labelClass}>
              Tipo
              <select value={contactForm.type} onChange={(event) => setContactForm((current) => ({ ...current, type: event.target.value }))} className={fieldClass}>
                <option>Telefone</option>
                <option>WhatsApp</option>
                <option>Email</option>
                <option>Site</option>
                <option>Outro</option>
              </select>
            </label>
            <label className={labelClass}>
              Nome
              <input value={contactForm.name} onChange={(event) => setContactForm((current) => ({ ...current, name: event.target.value }))} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Valor
              <input value={contactForm.value} onChange={(event) => setContactForm((current) => ({ ...current, value: event.target.value }))} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Observacao
              <textarea value={contactForm.notes} onChange={(event) => setContactForm((current) => ({ ...current, notes: event.target.value }))} rows={4} className={fieldClass} />
            </label>
            <SwitchField checked={contactForm.isPrimary} onChange={(checked) => setContactForm((current) => ({ ...current, isPrimary: checked }))} label="Contato principal" />
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setContactModalOpen(false)} className={secondaryButtonClass}>Cancelar</button>
            <button type="button" onClick={saveContact} disabled={savingContact} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{savingContact ? 'Salvando...' : 'Salvar contato'}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={functionModalOpen} onOpenChange={setFunctionModalOpen}>
        <DialogContent className={`max-w-2xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>{functionForm.id ? 'Editar Funcao' : 'Nova Funcao'}</DialogTitle>
              <DialogDescription>Associa um membro a uma funcao com periodo historico.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="grid gap-4 px-5 py-5 md:grid-cols-2">
            <div className={`${labelClass} md:col-span-2`}>
              Membro
              <button type="button" onClick={() => openMemberPicker('function')} className="mt-2 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
                <span>{selectedFunctionMember ? selectedFunctionMember.fullName : 'Buscar e selecionar membro'}</span>
                <UserRound className="h-4 w-4" />
              </button>
            </div>
            <label className={`${labelClass} md:col-span-2`}>
              Funcao
              <select value={functionForm.functionId} onChange={(event) => setFunctionForm((current) => ({ ...current, functionId: event.target.value }))} className={fieldClass}>
                <option value="">Selecione a funcao</option>
                {functionCatalog.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Departamento
              <>
                <input list="church-department-options" value={functionForm.department} onChange={(event) => setFunctionForm((current) => ({ ...current, department: event.target.value }))} className={fieldClass} placeholder="Ex.: Jovens, CIBE, Louvor" />
                <datalist id="church-department-options">
                  {departmentOptions.map((item) => <option key={item} value={item} />)}
                </datalist>
              </>
            </label>
            <label className={labelClass}>
              Data de inicio
              <input type="date" value={functionForm.startDate} onChange={(event) => setFunctionForm((current) => ({ ...current, startDate: event.target.value }))} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Data de termino
              <input type="date" value={functionForm.endDate} onChange={(event) => setFunctionForm((current) => ({ ...current, endDate: event.target.value }))} className={fieldClass} />
            </label>
            <div className={labelClass}>
              Status
              <div className={`mt-2 ${mutedPanelClass}`}>
                <SwitchField checked={functionForm.isActive} onChange={(checked) => setFunctionForm((current) => ({ ...current, isActive: checked }))} label={functionForm.isActive ? 'Função ativa' : 'Função encerrada'} />
              </div>
            </div>
            <label className={`${labelClass} md:col-span-2`}>
              Observacoes
              <textarea value={functionForm.notes} onChange={(event) => setFunctionForm((current) => ({ ...current, notes: event.target.value }))} rows={4} className={fieldClass} />
            </label>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setFunctionModalOpen(false)} className={secondaryButtonClass}>Cancelar</button>
            <button type="button" onClick={saveFunctionAssignment} disabled={savingFunction} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{savingFunction ? 'Salvando...' : 'Salvar funcao'}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={leaderModalOpen} onOpenChange={setLeaderModalOpen}>
        {/* O primitivo do Dialog impõe `sm:max-w-lg`; os max-w com valor
            arbitrário abaixo são o que vence essa regra e dá a largura real. */}
        <DialogContent className={`flex max-h-[92vh] w-[95vw] max-w-[95vw] flex-col overflow-hidden sm:max-w-[95vw] xl:w-[70vw] xl:max-w-[70vw] ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>{leaderChangeForm.id ? 'Editar Troca de Dirigente' : 'Novo Dirigente'}</DialogTitle>
              <DialogDescription>{leaderChangeForm.id ? 'Atualize os dados da movimentação selecionada.' : 'Encerra o dirigente atual e cria um novo registro historico.'}</DialogDescription>
            </DialogHeader>
          </div>

          {/* Três colunas: quem/quando · números da transição · localização.
              Espalhar na largura evita a rolagem que existia no layout de uma coluna só. */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">

              {/* ── Coluna 1: a movimentação ── */}
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className={`${mutedPanelClass} text-sm`}>
                    <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Dirigente atual</div>
                    <div className="mt-2 font-semibold text-slate-900 dark:text-slate-100">{form.currentLeaderName || 'Sem dados'}</div>
                  </div>
                  <div className={`${mutedPanelClass} text-sm`}>
                    <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Novo dirigente</div>
                    <div className="mt-2 font-semibold text-slate-900 dark:text-slate-100">{selectedLeaderMember?.fullName || 'Selecione um membro'}</div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {leaderChangeForm.id
                    ? 'As datas de saída são opcionais: em branco, o mandato segue em aberto.'
                    : 'O dirigente atual é encerrado na data de entrada informada abaixo.'}
                </p>

                <div className={labelClass}>
                  Novo dirigente (membro)
                  <button type="button" onClick={() => openMemberPicker('leader')} className="mt-2 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
                    <span>{selectedLeaderMember ? selectedLeaderMember.fullName : 'Buscar e selecionar membro'}</span>
                    <UserRound className="h-4 w-4" />
                  </button>
                </div>

                <label className={labelClass}>
                  Funcao
                  <select value={leaderChangeForm.functionId} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, functionId: event.target.value }))} className={fieldClass}>
                    <option value="">Selecione a funcao</option>
                    {(leaderRoleOptions.length ? leaderRoleOptions : functionCatalog).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    Data de entrada
                    <input type="date" value={leaderChangeForm.entryDate} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, entryDate: event.target.value }))} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    Quem indicou o dirigente
                    <input value={leaderChangeForm.indicatedBy} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, indicatedBy: event.target.value }))} className={fieldClass} />
                  </label>
                  {/* Só na edição: numa posse nova a entrada já define tudo — o anterior
                      sai nessa data e o novo entra em exercício sem prazo. */}
                  {leaderChangeForm.id ? (
                    <>
                      <label className={labelClass}>
                        Término do mandato <span className="text-slate-400">(opcional)</span>
                        <input type="date" value={leaderChangeForm.exitDate} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, exitDate: event.target.value }))} className={fieldClass} />
                        <span className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">Em branco = continua em exercício.</span>
                      </label>
                      {leaderChangePreviousName ? (
                        <label className={labelClass}>
                          Saída de {leaderChangePreviousName} <span className="text-slate-400">(opcional)</span>
                          <input type="date" value={leaderChangeForm.previousExitDate} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, previousExitDate: event.target.value }))} className={fieldClass} />
                        </label>
                      ) : null}
                    </>
                  ) : null}
                </div>

                <label className={labelClass}>
                  Motivo da troca
                  <textarea value={leaderChangeForm.changeReason} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, changeReason: event.target.value }))} rows={4} className={fieldClass} />
                </label>
              </div>

              {/* ── Coluna 2: números da transição ── */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Resumo da transição</div>
                  {!leaderChangeForm.id && leaderSnapshot ? (
                    <button
                      type="button"
                      onClick={aplicarLeaderSnapshot}
                      className="text-xs font-medium tabular-nums text-slate-500 hover:underline dark:text-purple-400"
                    >
                      Recalcular
                    </button>
                  ) : null}
                </div>
                {/* Numa posse nova os números vêm do sistema; numa edição, o que
                    está gravado é o retrato congelado da época e fica como está. */}
                <p className="mb-4 text-[11px] text-slate-500 dark:text-slate-400">
                  {leaderChangeForm.id
                    ? 'Valores registrados na época desta movimentação.'
                    : leaderSnapshotLoading
                      ? 'Calculando com base no Livro Caixa e no cadastro...'
                      : leaderSnapshot
                        ? `Calculado até ${formatDateLabel(leaderChangeForm.entryDate)}. Todos os campos são editáveis.`
                        : 'Preencha manualmente — sem lançamentos no período.'}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    Caixa atual
                    <input value={leaderChangeForm.currentCash} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, currentCash: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    Maior valor de entrada
                    <input value={leaderChangeForm.maxIncome} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, maxIncome: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    Media de entrada
                    <input value={leaderChangeForm.averageIncome} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, averageIncome: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    Media de saida
                    <input value={leaderChangeForm.averageExpense} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, averageExpense: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    Total de membros
                    <input value={leaderChangeForm.totalMembers} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, totalMembers: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={labelClass}>
                    <span className="flex items-center justify-between gap-2">
                      Total de obreiros
                      {/* O número sozinho não diz nada para quem assina a posse:
                          o detalhamento por título é o que a secretaria confere. */}
                      {leaderSnapshot?.obreirosPorTitulo?.length ? (
                        <button
                          type="button"
                          onClick={() => setObreirosModalOpen(true)}
                          className="text-[11px] font-semibold normal-case tracking-normal text-purple-600 hover:underline dark:text-purple-400"
                        >
                          Ver por título
                        </button>
                      ) : null}
                    </span>
                    <input value={leaderChangeForm.totalWorkers} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, totalWorkers: event.target.value }))} placeholder={leaderSnapshotLoading ? 'Calculando...' : ''} className={fieldClass} />
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Observacoes
                    <textarea value={leaderChangeForm.notes} onChange={(event) => setLeaderChangeForm((current) => ({ ...current, notes: event.target.value }))} rows={5} className={fieldClass} />
                  </label>
                </div>
              </div>

              {/* ── Coluna 3: distância e trajeto ── */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  Distância até a igreja
                </div>

                <label className={labelClass}>
                  Distância (km)
                  <input
                    inputMode="decimal"
                    value={leaderChangeForm.distanceKm}
                    onChange={(event) => setLeaderChangeForm((current) => ({ ...current, distanceKm: event.target.value.replace(',', '.') }))}
                    placeholder={leaderGeoLoading ? 'Calculando...' : '0.00'}
                    className={fieldClass}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    Calculada em linha reta. Pode ser corrigida para a distância rodoviária.
                  </span>
                </label>

                {leaderDistanceAuto !== null ? (
                  <button
                    type="button"
                    onClick={() => setLeaderChangeForm((current) => ({ ...current, distanceKm: String(leaderDistanceAuto) }))}
                    className="mt-2 text-xs font-medium tabular-nums text-slate-500 hover:underline dark:text-purple-400"
                  >
                    Recalcular ({formatKm(leaderDistanceAuto)})
                  </button>
                ) : null}

                <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div>
                    <div className="font-semibold uppercase tracking-wide text-slate-500">Endereço do membro</div>
                    <div className="mt-0.5">{buildAddressLabel(leaderMemberGeo) || (leaderChangeForm.memberId ? 'Membro sem endereço cadastrado' : 'Selecione o novo dirigente')}</div>
                  </div>
                  <div>
                    <div className="font-semibold uppercase tracking-wide text-slate-500">Endereço da igreja</div>
                    <div className="mt-0.5">{buildAddressLabel(form) || 'Igreja sem endereço cadastrado'}</div>
                  </div>
                </div>

                {(() => {
                  const rota = buildRouteEmbedUrl(leaderMemberGeo, form);
                  if (rota) {
                    return (
                      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                        <iframe
                          title="Trajeto do membro até a igreja"
                          src={rota}
                          className="h-[260px] w-full bg-slate-100"
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                        />
                        <a
                          href={buildRouteLink(leaderMemberGeo, form)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 border-t border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:underline dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Ver trajeto no Google Maps
                        </a>
                      </div>
                    );
                  }
                  const faltaMembro = leaderChangeForm.memberId && !hasCoords(leaderMemberGeo) && !buildAddressLabel(leaderMemberGeo);
                  const faltaIgreja = !hasCoords(form) && !buildAddressLabel(form);
                  return (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {!leaderChangeForm.memberId
                        ? 'Selecione o novo dirigente para ver o trajeto.'
                        : faltaMembro
                          ? 'Este membro não tem endereço nem localidade no cadastro. Edite o membro para definir.'
                          : faltaIgreja
                            ? 'Esta igreja não tem endereço nem localidade cadastrados.'
                            : 'Sem dados suficientes para montar o trajeto.'}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setLeaderModalOpen(false)} className={secondaryButtonClass}>Cancelar</button>
            <Permissao chave="churches.churches.salvar_alteracoes_trocar_dirigente" rotulo="Salvar alterações Trocar dirigente — Churches" herda="churches.view">
              <button type="button" onClick={() => saveLeaderChange()} disabled={savingLeaderChange} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{savingLeaderChange ? 'Salvando...' : leaderChangeForm.id ? 'Salvar alterações' : 'Trocar dirigente'}</button>
            </Permissao>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalhamento do "Total de obreiros": quem são, por título eclesiástico.
          Também expõe os títulos digitados fora do catálogo — eles não entram
          no total, e escondê-los esconderia um erro de cadastro. */}
      <Dialog open={obreirosModalOpen} onOpenChange={setObreirosModalOpen}>
        <DialogContent className={`max-w-lg ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Obreiros por título eclesiástico</DialogTitle>
              <DialogDescription>
                {form.name} · {leaderSnapshot?.totalWorkers ?? 0} obreiro(s) de {leaderSnapshot?.totalMembers ?? 0} membro(s)
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="max-h-[60vh] overflow-y-auto px-5 py-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="pb-2 text-left">Título</th>
                  <th className="pb-2 text-right">Quantidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(leaderSnapshot?.obreirosPorTitulo ?? []).map((item: { titulo: string; total: number }) => (
                  <tr key={item.titulo}>
                    <td className="py-2 font-medium text-slate-800 dark:text-slate-100">{item.titulo}</td>
                    <td className="py-2 text-right font-semibold text-slate-900 dark:text-white">{item.total}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-300 dark:border-slate-700">
                  <td className="py-2 font-bold text-slate-900 dark:text-white">Total de obreiros</td>
                  <td className="py-2 text-right font-bold text-slate-900 dark:text-white">{leaderSnapshot?.totalWorkers ?? 0}</td>
                </tr>
              </tbody>
            </table>

            {(leaderSnapshot?.naoObreirosPorTitulo ?? []).length > 0 ? (
              <div className="mt-5">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Não contam como obreiro
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(leaderSnapshot?.naoObreirosPorTitulo ?? []).map((item: { titulo: string; total: number }) => (
                      <tr key={item.titulo}>
                        <td className="py-1.5 text-slate-600 dark:text-slate-400">{item.titulo}</td>
                        <td className="py-1.5 text-right text-slate-600 dark:text-slate-400">{item.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {(leaderSnapshot?.titulosForaDoCatalogo ?? []).length > 0 ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="mb-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Títulos fora do catálogo
                </div>
                <p className="mb-2 text-[11px] text-amber-700 dark:text-amber-400">
                  Estes membros têm um título que não existe em Títulos Eclesiásticos, então
                  não entraram no total. Corrija o cadastro do membro ou inclua o título no catálogo.
                </p>
                <table className="w-full text-sm">
                  <tbody>
                    {(leaderSnapshot?.titulosForaDoCatalogo ?? []).map((item: { titulo: string; total: number }) => (
                      <tr key={item.titulo}>
                        <td className="py-1 text-amber-900 dark:text-amber-200">{item.titulo}</td>
                        <td className="py-1 text-right text-amber-900 dark:text-amber-200">{item.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
              Critério: título eclesiástico de nível 1 ou maior (cooperador, diácono, presbítero,
              evangelista, missionário, pastor, bispo). Membro e congregado são nível 0.
            </p>
          </div>

          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setObreirosModalOpen(false)} className={secondaryButtonClass}>Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={leaderExitWarningOpen} onOpenChange={setLeaderExitWarningOpen}>
        <DialogContent className={`max-w-lg ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Encerrar sem substituto?</DialogTitle>
              <DialogDescription>Confirme como esta movimentação deve ser registrada.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-3 px-5 py-5 text-sm text-slate-700 dark:text-slate-300">
            <p>
              Definindo <strong>{formatDateLabel(leaderChangeForm.exitDate)}</strong> como término, a igreja{' '}
              <strong>{form.name || 'selecionada'}</strong> fica <strong>sem dirigente em exercício</strong>.
            </p>
            <p>
              Se já existe quem vai assumir, use <strong>Trocar Dirigente</strong>: ele encerra o atual nessa mesma data
              e empossa o novo de uma vez, gerando as ocorrências dos dois no perfil.
            </p>
          </div>
          <DialogFooter className="flex-col gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end dark:border-slate-800">
            <button type="button" onClick={() => setLeaderExitWarningOpen(false)} className={secondaryButtonClass}>Cancelar</button>
            <Permissao chave="churches.churches.encerrar_mesmo_assim" rotulo="Encerrar mesmo assim — Churches" herda="churches.view">
              <button
                type="button"
                onClick={() => saveLeaderChange({ acceptVacancy: true })}
                disabled={savingLeaderChange}
                className={secondaryButtonClass}
              >
                {savingLeaderChange ? 'Salvando...' : 'Encerrar mesmo assim'}
              </button>
            </Permissao>
            <button
              type="button"
              onClick={switchToLeaderChangeFlow}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <UserRound className="h-4 w-4" />
              Ir para Trocar Dirigente
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(leaderHistoryDetails)} onOpenChange={(open) => { if (!open) setLeaderHistoryDetails(null); }}>
        <DialogContent className={`max-w-3xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Detalhes da Troca de Dirigente</DialogTitle>
              <DialogDescription>Resumo completo da movimentação selecionada.</DialogDescription>
            </DialogHeader>
          </div>
          {leaderHistoryDetails ? (
            <div className="grid gap-4 px-5 py-5 md:grid-cols-2">
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Anterior</div>
                <div className="mt-2">{renderLeaderCell(leaderHistoryDetails.previousLeaderMember)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Novo dirigente</div>
                <div className="mt-2">{renderLeaderCell(leaderHistoryDetails.newLeaderMember)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Função</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{leaderHistoryDetails.function?.name || '-'}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Entrada</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatDateLabel(leaderHistoryDetails.entryDate)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Saída</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {leaderHistoryDetails.exitDate ? formatDateLabel(leaderHistoryDetails.exitDate) : 'Em exercício'}
                </div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Quem indicou</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{leaderHistoryDetails.indicatedBy || '-'}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Saída anterior</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{leaderHistoryDetails.previousExitDate ? formatDateLabel(leaderHistoryDetails.previousExitDate) : 'Sem data definida'}</div>
              </div>
              <div className={`${mutedPanelClass} md:col-span-2`}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Motivo</div>
                <div className="mt-2 text-sm text-slate-700 dark:text-slate-300">{leaderHistoryDetails.changeReason || '-'}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Caixa atual</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCurrency(leaderHistoryDetails.currentCash)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Maior entrada</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCurrency(leaderHistoryDetails.maxIncome)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Média de entrada</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCurrency(leaderHistoryDetails.averageIncome)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Média de saída</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCurrency(leaderHistoryDetails.averageExpense)}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Total de membros</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{leaderHistoryDetails.totalMembers ?? '-'}</div>
              </div>
              <div className={mutedPanelClass}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Total de obreiros</div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{leaderHistoryDetails.totalWorkers ?? '-'}</div>
              </div>
              <div className={`${mutedPanelClass} md:col-span-2`}>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Observações</div>
                <div className="mt-2 text-sm text-slate-700 dark:text-slate-300">{leaderHistoryDetails.notes || '-'}</div>
              </div>
            </div>
          ) : null}
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setLeaderHistoryDetails(null)} className={secondaryButtonClass}>Fechar</button>
            <button
              type="button"
              onClick={() => {
                if (!leaderHistoryDetails) return;
                setLeaderHistoryDetails(null);
                openLeaderReport({ recordId: leaderHistoryDetails.id, kind: 'change' });
              }}
              disabled={!leaderHistoryDetails}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Printer className="h-4 w-4" />
              Relatório
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={hostedPicker.open} onOpenChange={(open) => { if (!open) setHostedPicker((current) => ({ ...current, open: false })); }}>
        <DialogContent className={`flex max-h-[90vh] w-[min(96vw,860px)] max-w-[860px] flex-col overflow-hidden ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Igrejas filhas de {form.name || 'esta hospedeira'}</DialogTitle>
              <DialogDescription>Marque as igrejas que ficam anexas a esta hospedeira. Hospedeiras não aparecem na lista.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={hostedPicker.search}
                onChange={(event) => setHostedPicker((current) => ({ ...current, search: event.target.value }))}
                placeholder="Buscar por nome, codigo, zona ou dirigente"
                className="w-full border-none bg-transparent p-0 text-sm text-slate-900 outline-none dark:text-slate-100"
              />
              <span className="whitespace-nowrap text-xs font-semibold text-slate-500">{hostedPicker.selected.length} selecionada(s)</span>
            </label>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-3">
            {hostedCandidates.length ? (
              <div className="space-y-1">
                {hostedCandidates.map((item) => {
                  const checked = hostedPicker.selected.includes(item.id);
                  // Já anexa a outra hospedeira: marcar aqui transfere o vínculo.
                  const takenBy = item.hostChurchId && item.hostChurchId !== form.id
                    ? churches.find((row) => row.id === item.hostChurchId)?.name
                    : null;
                  return (
                    <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-transparent px-3 py-2 hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-900">
                      <input type="checkbox" checked={checked} onChange={() => toggleHostedSelection(item.id)} className="rounded border-slate-300 accent-purple-600" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.code || 'sem codigo'}
                          {item.zone ? ` · ${item.zone}` : ''}
                          {item.regional?.name ? ` · ${item.regional.name}` : ''}
                          {takenBy ? ` · hoje anexa a ${takenBy}` : ''}
                        </div>
                      </div>
                      {takenBy ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700">vinculada</span> : null}
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">Nenhuma igreja disponivel para anexar.</p>
            )}
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setHostedPicker((current) => ({ ...current, open: false }))} className={secondaryButtonClass}>Cancelar</button>
            <Permissao chave="churches.churches.salvar_vinculos" rotulo="Salvar vinculos — Churches" herda="churches.view">
              <button type="button" onClick={() => saveHostedChurches()} disabled={hostedPicker.saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                {hostedPicker.saving ? 'Salvando...' : 'Salvar vinculos'}
              </button>
            </Permissao>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {leaderReport.open ? (
        <LeaderReportModal
          onClose={() => setLeaderReport((current) => ({ ...current, open: false }))}
          loading={leaderReport.loading}
          error={leaderReport.error}
          data={leaderReport.data}
          initialRecordId={leaderReport.recordId}
          initialKind={leaderReport.kind}
          resolveImageUrl={getImageUrl}
        />
      ) : null}

      <Dialog open={Boolean(memberPreview)} onOpenChange={(open) => { if (!open) setMemberPreview(null); }}>
        <DialogContent className={`max-w-2xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Perfil do membro</DialogTitle>
              <DialogDescription>Dados principais do membro envolvido na movimentação.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-5 py-5">
            {memberPreview?.loading ? (
              <div className="py-8 text-center text-sm text-slate-500">Carregando perfil...</div>
            ) : memberPreview?.error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{memberPreview.error}</div>
            ) : memberPreview?.data ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  {memberPreview.data.photoUrl ? (
                    <img src={getImageUrl(memberPreview.data.photoUrl)} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><UserRound className="h-7 w-7" /></div>
                  )}
                  <div>
                    <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">{memberPreview.data.fullName}</div>
                    <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {memberPreview.data.ecclesiasticalTitle || 'Sem título'} · ROL {memberPreview.data.rol ?? '-'} · {memberPreview.data.membershipStatus || '-'}
                    </div>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ['Igreja', memberPreview.data.church?.name],
                    ['Regional', memberPreview.data.church?.regional?.name || memberPreview.data.regional?.name],
                    ['Campo', memberPreview.data.church?.regional?.campo?.name],
                    ['CPF', memberPreview.data.cpf],
                    ['Contato', memberPreview.data.phone || memberPreview.data.mobile],
                    ['E-mail', memberPreview.data.email],
                    ['Membro desde', formatDateLabel(memberPreview.data.membershipDate)],
                    ['Batismo', formatDateLabel(memberPreview.data.baptismDate)],
                  ].map(([label, value]) => (
                    <div key={label} className={mutedPanelClass}>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</div>
                      <div className="mt-1 text-sm text-slate-800 dark:text-slate-200">{value || '-'}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setMemberPreview(null)} className={secondaryButtonClass}>Fechar</button>
            {memberPreview?.data ? (
              <a
                href={`/app-ui/members/${memberPreview.data.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir perfil completo
              </a>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={locationHelperOpen} onOpenChange={setLocationHelperOpen}>
        <DialogContent className={`flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[92vh] sm:w-[70vw] sm:max-w-[70vw] sm:rounded-lg ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Localizar endereço no mapa</DialogTitle>
              <DialogDescription>Pesquise o endereço da igreja, visualize no Google Maps e aplique as coordenadas com um clique.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="grid flex-1 gap-5 overflow-hidden px-5 py-5 lg:grid-cols-[420px_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="grid gap-3">
                <input
                  value={locationSearch}
                  onChange={(event) => setLocationSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      searchLocationCandidates(locationSearch);
                    }
                  }}
                  placeholder="Rua, bairro, cidade ou CEP"
                  className={fieldClass}
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => searchLocationCandidates(locationSearch)} disabled={locationSearchLoading} className="flex-1 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                    {locationSearchLoading ? 'Buscando...' : 'Buscar endereço'}
                  </button>
                  <button type="button" onClick={() => void lookupZipcode()} disabled={zipcodeLookupLoading} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900">
                    CEP
                  </button>
                </div>
              </div>

              <div className="flex min-h-0 flex-col rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:border-slate-800 dark:text-slate-400">Endereços encontrados</div>
                <div className="max-h-[420px] overflow-y-auto lg:flex-1">
                  {locationSearchResults.length ? locationSearchResults.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => applyLocationCandidate(candidate)}
                      onMouseEnter={() => setSelectedLocationPreview(candidate)}
                      className="flex w-full flex-col items-start gap-2 border-b border-slate-200 px-4 py-3 text-left text-sm last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                    >
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{candidate.city || candidate.street || 'Endereço localizado'}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{candidate.label}</span>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Usar coordenadas</span>
                    </button>
                  )) : (
                    <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Pesquise por CEP ou endereço para ver opções de localização.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between border-b border-[#eef2f6] bg-[#f8fafc] dark:border-slate-700 dark:bg-slate-800 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Preview no mapa</div>
                  <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">{selectedLocationPreview?.label || buildAddressSearchLabel(form) || 'Sem endereço definido'}</div>
                </div>
                {buildGoogleMapsLink({
                  latitude: selectedLocationPreview?.lat || form.latitude,
                  longitude: selectedLocationPreview?.lon || form.longitude,
                  addressStreet: form.addressStreet,
                  addressNeighborhood: form.addressNeighborhood,
                  addressCity: form.addressCity,
                  addressState: form.addressState,
                  addressZipcode: form.addressZipcode,
                }) ? (
                  <a
                    href={buildGoogleMapsLink({
                      latitude: selectedLocationPreview?.lat || form.latitude,
                      longitude: selectedLocationPreview?.lon || form.longitude,
                      addressStreet: form.addressStreet,
                      addressNeighborhood: form.addressNeighborhood,
                      addressCity: form.addressCity,
                      addressState: form.addressState,
                      addressZipcode: form.addressZipcode,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"
                  >
                    <ExternalLink className="h-4 w-4" />Abrir Google
                  </a>
                ) : null}
              </div>
              <iframe
                title="Pré-visualização do endereço"
                src={buildLocationPreviewUrl(locationSearch, selectedLocationPreview, form)}
                className="min-h-[520px] flex-1 w-full bg-slate-100"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            {selectedLocationPreview ? (
              <button
                type="button"
                onClick={() => applyLocationCandidate(selectedLocationPreview)}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Aplicar localização
              </button>
            ) : null}
            <button type="button" onClick={() => setLocationHelperOpen(false)} className={secondaryButtonClass}>Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rentModalOpen} onOpenChange={setRentModalOpen}>
        <DialogContent className={`max-w-3xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>{rentForm.id ? 'Editar lançamento de aluguel' : 'Novo lançamento de aluguel'}</DialogTitle>
              <DialogDescription>Registre endereço, valor, proprietário e recibo do aluguel desta igreja.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="grid gap-4 px-5 py-5 md:grid-cols-2">
            <label className={labelClass}>Cidade<input value={rentForm.city} onChange={(event) => setRentForm((current) => ({ ...current, city: event.target.value }))} className={fieldClass} /></label>
            <label className={labelClass}>Data de pagamento<input type="date" value={rentForm.paidAt} onChange={(event) => setRentForm((current) => ({ ...current, paidAt: event.target.value }))} className={fieldClass} /></label>
            <label className={`${labelClass} md:col-span-2`}>Endereço<input value={rentForm.address} onChange={(event) => setRentForm((current) => ({ ...current, address: event.target.value }))} className={fieldClass} /></label>
            <label className={labelClass}>Valor<input inputMode="numeric" value={rentForm.amount} onChange={(event) => setRentForm((current) => ({ ...current, amount: formatCurrencyInput(event.target.value) }))} placeholder="R$ 0,00" className={fieldClass} /></label>
            <label className={labelClass}>Proprietário<input value={rentForm.ownerName} onChange={(event) => setRentForm((current) => ({ ...current, ownerName: event.target.value }))} className={fieldClass} /></label>
            <label className={labelClass}>Tipo de documento<select value={rentForm.ownerDocumentType} onChange={(event) => setRentForm((current) => ({ ...current, ownerDocumentType: event.target.value }))} className={fieldClass}><option value="CPF">CPF</option><option value="CNPJ">CNPJ</option></select></label>
            <label className={labelClass}>CPF/CNPJ<input value={rentForm.ownerDocumentNumber} onChange={(event) => setRentForm((current) => ({ ...current, ownerDocumentNumber: event.target.value }))} className={fieldClass} /></label>
            <div className={`${labelClass} md:col-span-2`}>
              Recibo
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900">
                  <Upload className="h-4 w-4" />Enviar recibo
                  <input type="file" className="hidden" accept="image/*,.pdf" onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    try {
                      const uploaded = await uploadReceipt(file);
                      setRentForm((current) => ({ ...current, receiptUrl: uploaded.url }));
                    } catch (uploadError) {
                      setDetailError(uploadError.message || 'Falha ao enviar recibo.');
                    }
                  }} />
                </label>
                {rentForm.receiptUrl ? <a href={rentForm.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"><ExternalLink className="h-4 w-4" />Abrir recibo atual</a> : <span className="text-sm text-slate-500 dark:text-slate-400">Nenhum recibo enviado.</span>}
              </div>
            </div>
            <div className={labelClass}>
              Status
              <div className={`mt-2 ${mutedPanelClass}`}>
                <SwitchField checked={rentForm.isActive} onChange={(checked) => setRentForm((current) => ({ ...current, isActive: checked }))} label={rentForm.isActive ? 'Lançamento ativo' : 'Lançamento encerrado'} />
              </div>
            </div>
            <label className={`${labelClass} md:col-span-2`}>Observações<textarea value={rentForm.notes} onChange={(event) => setRentForm((current) => ({ ...current, notes: event.target.value }))} rows={4} className={fieldClass} /></label>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setRentModalOpen(false)} className={secondaryButtonClass}>Cancelar</button>
            <Permissao chave="churches.churches.salvar_lancamento" rotulo="Salvar lançamento — Churches" herda="churches.view">
              <button type="button" onClick={saveRentRecord} disabled={savingRent} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{savingRent ? 'Salvando...' : 'Salvar lançamento'}</button>
            </Permissao>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={memberPickerOpen} onOpenChange={setMemberPickerOpen}>
        <DialogContent className={`max-w-3xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Buscar membro</DialogTitle>
              <DialogDescription>Use o mesmo padrão de busca de membros para dirigente e funções desta igreja.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 py-5">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_140px]">
              <input
                value={memberSearch}
                onChange={(event) => setMemberSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    runMemberSearch();
                  }
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setActiveMemberIndex((current) => Math.min(current + 1, Math.max(filteredMemberResults.length - 1, 0)));
                  }
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setActiveMemberIndex((current) => Math.max(current - 1, 0));
                  }
                }}
                placeholder="Digite nome ou rol do membro"
                className={fieldClass}
              />
              <button type="button" onClick={runMemberSearch} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">{memberSearchLoading ? 'Buscando...' : 'Buscar'}</button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:border-slate-800 dark:text-slate-400">Resultados</div>
              <div className="max-h-[360px] overflow-y-auto">
                {!memberSearchPerformed ? (
                  <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Digite um nome ou rol e clique em buscar.</div>
                ) : filteredMemberResults.length ? filteredMemberResults.map((member, index) => (
                  <button
                    key={member.id}
                    type="button"
                    ref={(element) => { memberOptionRefs.current[index] = element; }}
                    onClick={() => handleMemberSelected(member)}
                    onMouseEnter={() => setActiveMemberIndex(index)}
                    className={`flex w-full items-center justify-between border-b border-slate-200 px-4 py-3 text-left text-sm last:border-b-0 dark:border-slate-800 ${index === activeMemberIndex ? 'bg-slate-100 dark:bg-slate-800' : 'bg-white dark:bg-slate-950'}`}
                  >
                    <div>
                      <div className="font-semibold text-slate-950 dark:text-slate-50">{member.fullName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Rol {member.rol || 'N/I'}</div>
                    </div>
                    <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Selecionar</div>
                  </button>
                )) : (
                  <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Nenhum membro encontrado para esse filtro.</div>
                )}
              </div>
            </div>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setMemberPickerOpen(false)} className={secondaryButtonClass}>Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(photoPreview)} onOpenChange={(open) => { if (!open) setPhotoPreview(null); }}>
        <DialogContent className={`max-w-5xl ${dialogContentClass}`}>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <DialogHeader>
              <DialogTitle>Visualizar imagem</DialogTitle>
              <DialogDescription>{photoPreview?.fieldName || form.name || 'Imagem da igreja'}</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-5 py-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPhotoZoom((current) => Math.max(0.5, Number((current - 0.25).toFixed(2))))} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><ZoomOut className="h-4 w-4" />Menos zoom</button>
              <button type="button" onClick={() => setPhotoZoom((current) => Math.min(3, Number((current + 0.25).toFixed(2))))} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><ZoomIn className="h-4 w-4" />Mais zoom</button>
              <button type="button" onClick={() => setPhotoRotation((current) => current + 90)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><RotateCw className="h-4 w-4" />Girar</button>
              {photoPreview?.photoUrl ? <a href={getImageUrl(photoPreview.photoUrl)} download target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><Download className="h-4 w-4" />Baixar</a> : null}
            </div>
            <div className="flex min-h-[480px] items-center justify-center overflow-auto rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/50">
              {photoPreview?.photoUrl ? <img src={getImageUrl(photoPreview.photoUrl)} alt={photoPreview.fieldName || form.name || 'Imagem da igreja'} style={{ transform: `scale(${photoZoom}) rotate(${photoRotation}deg)` }} className="max-h-[70vh] max-w-full rounded-xl object-contain transition-transform duration-200" /> : <div className="text-sm text-slate-500">Imagem indisponível.</div>}
            </div>
          </div>
          <DialogFooter className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <button type="button" onClick={() => setPhotoPreview(null)} className={secondaryButtonClass}>Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {hostedListFor ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => setHostedListFor(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <div className="flex items-start gap-2">
                <Network className="mt-0.5 h-4 w-4 text-purple-600 dark:text-purple-300" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Anexas de {hostedListFor.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(anexasPorHospedeira.get(hostedListFor.id) || []).length} igreja(s) hospedada(s) por esta hospedeira.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHostedListFor(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-auto px-5 py-3">
              {(anexasPorHospedeira.get(hostedListFor.id) || []).length ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {(anexasPorHospedeira.get(hostedListFor.id) || []).map((anexa: any) => (
                    <li key={anexa.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setHostedListFor(null);
                          openChurchDetail(anexa.id);
                        }}
                        className="flex w-full items-center gap-3 py-2.5 text-left hover:text-purple-700 dark:hover:text-purple-300"
                      >
                        <CornerDownRight className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="w-14 shrink-0 text-xs font-semibold text-slate-500">{anexa.code}</span>
                        <span className="flex-1 text-sm font-medium text-slate-800 dark:text-slate-100">{anexa.name}</span>
                        <span className="text-xs text-slate-400">{anexa.periodo || ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-center text-sm text-slate-500">
                  Esta hospedeira ainda não recebeu nenhuma igreja anexa.
                </p>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setHostedListFor(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmLabel="Excluir"
        variant="danger"
        loading={confirmLoading}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          try {
            setConfirmLoading(true);
            await pendingConfirm.onConfirm();
            setPendingConfirm(null);
          } finally {
            setConfirmLoading(false);
          }
        }}
        onCancel={() => (confirmLoading ? null : setPendingConfirm(null))}
      />

      <PrintModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        sortOptions={[
          { value: 'code', label: 'Código' },
          { value: 'name', label: 'Igreja' },
          ...(campoVisible ? [{ value: 'campoName', label: 'Campo' }] : []),
          { value: 'regionalName', label: 'Regional' },
          { value: 'leader', label: 'Dirigente' },
          { value: 'zone', label: 'Zona' },
          { value: 'hostingLabel', label: 'Hospedagem' },
          { value: 'city', label: 'Cidade' },
          { value: 'state', label: 'UF' },
          { value: 'statusLabel', label: 'Status' },
        ]}
        columnOptions={[
          { value: 'code', label: 'Código' },
          { value: 'name', label: 'Igreja' },
          ...(campoVisible ? [{ value: 'campoName', label: 'Campo' }] : []),
          { value: 'regionalName', label: 'Regional' },
          { value: 'leader', label: 'Dirigente' },
          { value: 'zone', label: 'Zona' },
          { value: 'hostingLabel', label: 'Hospedagem' },
          { value: 'city', label: 'Cidade' },
          { value: 'state', label: 'UF' },
          { value: 'statusLabel', label: 'Status' },
        ]}
        defaultSort="name"
        onPrint={(orientation, sortBy, selectedColumns) => {
          const sorted = [...sortedChurches].sort((a, b) =>
            String(a[sortBy as keyof typeof a] ?? '').localeCompare(String(b[sortBy as keyof typeof b] ?? ''), 'pt-BR')
          );
          const allCols = [
            { label: 'Código', key: 'code', width: '80px' },
            { label: 'Igreja', key: 'name' },
            ...(campoVisible ? [{ label: 'Campo', key: 'campoName', width: '100px' }] : []),
            { label: 'Regional', key: 'regionalName', width: '100px' },
            { label: 'Dirigente', key: 'leader' },
            { label: 'Zona', key: 'zone', width: '90px' },
            { label: 'Hospedagem', key: 'hostingLabel', width: '120px' },
            { label: 'Cidade', key: 'city', width: '90px' },
            { label: 'UF', key: 'state', width: '40px' },
            { label: 'Status', key: 'statusLabel', width: '60px' },
          ];
          printReport({
            title: 'Tabela de Igrejas',
            subtitle: filtrosAplicados.campoId ? `Campo: ${sorted[0]?.campoName || ''}` : undefined,
            orientation,
            columns: allCols.filter((c) => selectedColumns.includes(c.key)),
            rows: sorted.map((c) => ({
              code: c.code || '—',
              name: c.name,
              campoName: c.campoName,
              regionalName: c.regionalName,
              leader: c.leader,
              zone: c.zone || '—',
              hostingLabel: c.hostingLabel,
              city: c.city,
              state: c.state,
              statusLabel: c.statusLabel,
            })),
          });
        }}
      />
    </div>
  );
}
