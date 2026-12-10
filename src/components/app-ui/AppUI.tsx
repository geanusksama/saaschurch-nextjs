import { nomeSecao } from './nomeSecao';
import { Outlet, Link, useLocation, useNavigate } from 'react-router';
import { Toaster, toast } from 'sonner';
import { del } from 'idb-keyval';
import { 
  LayoutDashboard, 
  Users, 
  TrendingUp, 
  DollarSign, 
  Calendar, 
  MessageSquare, Bot, 
  Settings,
  Clipboard,
  Search,
  Bell,
  ChevronDown,
  Building2,
  Megaphone,
  Menu,
  X,
  Zap,
  CheckSquare,
  BarChart3,
  Inbox,
  UserPlus,
  FileText,
  Shield,
  CreditCard,
  Crown,
  UserCheck,
  Droplets,
  HandHeart,
  Cake,
  Building,
  Contact,
  Target,
  Wallet,
  Receipt,
  Hash,
  TrendingDown,
  MessageCircle,
  Plus,
  User,
  List,
  Ticket,
  BookOpen,
  LogOut,
  Plug,
  Sun,
  Moon,
  ChevronRight,
  Lock,
  HelpCircle,
  Pin,
  LayoutGrid,
  Snowflake,
  CloudRain,
  Wind,
  Cloud,
  GitBranch,
  FileSpreadsheet,
  MoreHorizontal,
  Award,
  MapPin,
  Palette,
  Camera,
  RotateCcw,
  Check,
  Smartphone,
  QrCode,
  ShoppingCart,
  Video,
  Rss,
  Globe,
  Package,
  ClipboardList,
  ClipboardCheck,
  UserCog,
  PencilLine,
  Church,
  Repeat as RepeatIcon,
  Link2 as Link2Icon,
  ListChecks as ListChecksIcon,
  Landmark,
} from 'lucide-react';
import { BadgeCheck, FileUp, Printer, House, HeartHandshake, Boxes, CalendarDays, Settings2, BookOpenText, UsersRound, Activity, Images, ScanFace } from 'lucide-react';
import { PixIcon } from '../icons/PixIcon';
import { InstagramIcon } from '../icons/InstagramIcon';

function Dove(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={props.className}
      style={props.style}
      width={props.width || "24"}
      height={props.height || "24"}
      {...props}
    >
      <path d="M22 3s-3 1-5.5 3c-3 2.5-5.5 6-6.5 8.5-.75.25-1.5.25-2.25 0-.5-.5-1-1.5-1.25-2.75C5.75 9 4.25 8.75 3 9c1.5 1.5 3 2.5 3.5 4.5.5 2 2 3.5 3.5 4.5.5.25.75.75.5 1.25-.25.75-1 1.75-2.5 2.25 1.25-.25 2.25-.75 2.5-1.5.25-.75.75-.75 1.25-.5 1 1 2.5 2.5 4.5 3.5-.25-1.25-.5-2.75-1.25-3.75C16 18.5 19.5 16 22 13.5c2-2 1.5-5.5 0-7.5-1-1-2-1-2.5-1.5.5-1 1-1.5.5-1.5z" />
    </svg>
  );
}
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GlobalSearchModal } from './GlobalSearchModal';
import { MemberEditDrawer } from './MemberEditDrawer';
import { QuickWidgets, StickyNotesPanel } from './QuickWidgets';
import { usePermissions } from '../../lib/usePermissions';
import { THEME_EVENT_NAME, applyThemeSettings, loadThemeSettings, saveThemeSettings, getRadiusPresetOptions, DEFAULT_THEME_SETTINGS, type ThemeSettings } from '../../lib/themeSettings';

import { apiBase } from '../../lib/apiBase';
import { useTemasComemorativos } from '../../lib/useTemasComemorativos';
import { CantoDaLogo, QuedaNaLogo } from './DecoracaoLogo';
import { temaDaLogo } from '../../lib/datasComemorativas';
import { supabase } from '../../lib/supabaseClient';
import { SantanderIcon } from '../ui/SantanderIcon';
import { MobileAppOverlay } from '../public/MobileAppPreview';
import { MobileBottomNav, escondeTabBar } from './MobileBottomNav';
import { logClientAudit } from '../../lib/auditClient';
import { clearRecentSearches, pushRecentSearch, readRecentSearches } from '../../lib/recentSearches';
import { resolverActionUrl } from '../../lib/notificationLinks';
import { useCampoVisible } from '../../lib/campoVisibility';
import { useFavoritePaths, toggleFavoritePath } from '../../lib/favorites';
import { usePinnedSections, togglePinnedSection } from '../../lib/pinnedSections';
import { Breadcrumbs } from './Breadcrumbs';
import { buildBreadcrumbTrail } from '../../lib/breadcrumbTrail';
import { settingsSections } from './SystemSettings';
import { Permissao } from '../../lib/permissoes/Permissao';


interface ContextSwitcherItem {
  id: string;
  name: string;
  level: 'field' | 'regional' | 'church';
  subtitle: string;
  requiresPassword?: boolean;
}

export interface NavigationSection {
  section: string;
  items: NavigationItem[];
}

export interface NavigationItem {
  name: string;
  path: string;
  icon: any;
  badge?: string;
  /** permissionKey from permissionCatalog — if set, only profiles with view=true for that key can see this item */
  permKey?: string;
  exact?: boolean;
  /** Some da sidebar e da tela de Apps, mas continua aqui para a checagem de
   *  permissão da rota (isCurrentPathAllowed) seguir bloqueando quem não pode. */
  hiddenFromMenu?: boolean;
}

type EcclesiasticalTitleOption = {
  id: string;
  name: string;
  abbreviation?: string | null;
  level: number;
};

function getRequestErrorMessage(error: unknown, fallbackMessage: string) {
  if (error instanceof TypeError) {
    return 'Backend indisponivel. Verifique se a API esta em execucao.';
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallbackMessage;
}

function normalizeNavigationLabel(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getFriendlyScreenName(path: string): string {
  const p = path.toLowerCase();
  if (p === "/app-ui/dashboard/field") return "Dashboard do Campo";
  if (p === "/app-ui/dashboard/regional") return "Dashboard Regional";
  if (p === "/app-ui/notifications") return "Notificações";
  if (p === "/app-ui/inbox") return "Caixa de Entrada";
  if (p === "/app-ui/secretariat/pipeline") return "Pipeline da Secretaria";
  if (p === "/app-ui/secretariat/campaigns") return "Campanhas da Secretaria";
  if (p === "/app-ui/culto") return "Gestão de Culto";
  if (p === "/app-ui/culto/gestao") return "Gestão de Culto";
  if (p === "/app-ui/culto/lancar") return "Lançar dados de culto";
  if (p === "/app-ui/culto/posicoes") return "Posições do Culto";
  if (p === "/app-ui/secretariat/services") return "Serviços e Ocorrências";
  if (p === "/app-ui/secretariat/pipelines") return "Configurar Pipelines";
  if (p === "/app-ui/churches") return "Igrejas";
  if (p === "/app-ui/members") return "Lista de Membros";
  if (p === "/app-ui/members/grid") return "Visualização em Grade de Membros";
  if (p === "/app-ui/members/new") return "Cadastro de Novo Membro";
  if (p.startsWith("/app-ui/members/") && p.endsWith("/edit")) return "Edição de Perfil de Membro";
  if (p.startsWith("/app-ui/members/") && p.endsWith("/documents")) return "Documentos de Membro";
  if (p.startsWith("/app-ui/members/") && p.endsWith("/family")) return "Família de Membro";
  if (p.startsWith("/app-ui/members/") && p.endsWith("/notes")) return "Anotações de Membro";
  if (p.startsWith("/app-ui/members/")) return "Perfil do Membro";
  if (p === "/app-ui/members/import") return "Importação de Membros";
  if (p === "/app-ui/membership-requests") return "Solicitações de Novo Membro";
  if (p === "/app-ui/baptism") return "Módulo de Batismo";
  if (p === "/app-ui/consecration") return "Módulo de Consagração";
  if (p === "/app-ui/transfer") return "Módulo de Transferência";
  if (p === "/app-ui/credentials") return "Credenciais";
  if (p === "/app-ui/secretariat/credential-models") return "Modelos de Credencial";
  if (p === "/app-ui/requirements") return "Requerimentos";
  if (p === "/app-ui/attendance") return "Frequência / Presença";
  if (p === "/app-ui/contacts") return "Contatos / Leads";
  if (p === "/app-ui/reports") return "Painel de Relatórios";
  if (p === "/app-ui/secretariat/word") return "Editor de Documentos";
  if (p === "/app-ui/birthdays") return "Aniversariantes";
  if (p === "/app-ui/pastoral-kanban") return "Gestão Pastoral (Kanban)";
  if (p === "/app-ui/discipleship-tracking") return "Acompanhamento de Discipulado";
  if (p === "/app-ui/pastoral-reports") return "Relatórios Pastorais";
  if (p === "/app-ui/ministries") return "Todos os Ministérios";
  if (p === "/app-ui/ministry-teams") return "Equipes / Escalas de Ministério";
  if (p === "/app-ui/cells") return "Todos os Grupos Familiares (Células)";
  if (p === "/app-ui/assets") return "Bens e Patrimônio";
  if (p === "/app-ui/assets/new") return "Novo Bem Patrimonial";
  if (p.startsWith("/app-ui/assets/") && p.endsWith("/edit")) return "Edição de Bem Patrimonial";
  if (p.startsWith("/app-ui/assets/")) return "Ficha do Bem Patrimonial";
  if (p === "/app-ui/asset-inventories") return "Inventários de Patrimônio";
  if (p === "/app-ui/asset-inventories/start") return "Iniciar Inventário de Patrimônio";
  if (p.startsWith("/app-ui/asset-inventories/") && p.endsWith("/scan")) return "Leitor de Inventário";
  if (p.startsWith("/app-ui/asset-inventories/") && p.endsWith("/report")) return "Relatório de Inventário";
  if (p === "/app-ui/communication/whatsapp-inbox") return "WhatsApp Caixa de Entrada";
  if (p === "/app-ui/system/whatsapp") return "WhatsApp Instâncias";
  if (p === "/app-ui/system/meta-oficial") return "Meta Oficial";
  if (p === "/app-ui/events") return "Agenda de Eventos";
  if (p === "/app-ui/daily-bread") return "Pão Diário";
  if (p === "/app-ui/ticket-purchase") return "Venda de Ingressos";
  if (p === "/app-ui/checkin") return "Check-in";
  if (p === "/app-ui/cms") return "CMS Departamentos";
  if (p === "/app-ui/finance/cashbook") return "Livro Caixa";
  if (p === "/app-ui/finance/lancamento/new") return "Novo Lançamento Financeiro";
  if (p === "/app-ui/finance/contas-a-pagar") return "Contas a Pagar";
  if (p === "/app-ui/finance/blocos-numeracao") return "Blocos de Numeração";
  if (p === "/app-ui/finance/extrato-bancario") return "Extrato Bancário";
  if (p === "/app-ui/finance/config-impressao") return "Configuração de Impressão";
  if (p === "/app-ui/secretariat/config-impressao") return "Configuração de Impressão";
  if (p === "/app-ui/finance/cash-flow") return "Fluxo de Caixa";
  if (p === "/app-ui/finance/santander") return "Banco / Santander";
  if (p === "/app-ui/finance/diretoria") return "Painel Diretoria";
  if (p === "/app-ui/finance/assistentes") return "Smart Report";
  if (p === "/app-ui/crm/spreadsheet") return "Planilhas Financeiras";
  if (p === "/app-ui/financial-reports") return "Relatórios Financeiros";
  if (p.startsWith("/app-ui/conamad")) return "Conamad";
  if (p === "/app-ui/peniel/checkin") return "Check-in Peniel";
  if (p === "/app-ui/peniel") return "Gestão Peniel";
  if (p === "/app-ui/ebd") return "Dashboard EBD";
  if (p === "/app-ui/ebd/cadastros") return "EBD Cadastros";
  if (p === "/app-ui/ebd/estoque") return "EBD Estoque";
  if (p === "/app-ui/ebd/entrega") return "EBD Entrega";
  if (p === "/app-ui/ebd/financeiro") return "Financeiro EBD";
  if (p === "/app-ui/ebd/historico") return "Histórico EBD";
  if (p === "/app-ui/ebd/relatorios") return "Relatórios EBD";
  if (p === "/app-ui/system/users") return "Lista de Usuários";
  if (p === "/app-ui/system/permissions") return "Funções e Permissões";
  if (p === "/app-ui/system/grupos-usuarios") return "Grupos de Usuários";
  if (p === "/app-ui/system-settings") return "Configurações do Sistema";
  if (p === "/app-ui/system/datas-comemorativas") return "Datas Comemorativas";
  if (p === "/app-ui/system/campo-senhas") return "Senha dos Campos";
  if (p === "/app-ui/system/audit-log") return "Log de Auditoria";
  if (p === "/app-ui/system/integrations") return "Integrações";
  if (p === "/app-ui/engajamento") return "Engajamento — Relatório";
  if (p === "/app-ui/engajamento/pessoas") return "Engajamento — Pessoas";
  if (p === "/app-ui/engajamento/fotos") return "Engajamento — Fotos";
  if (p === "/app-ui/engajamento/instagram") return "Engajamento — Instagram";

  if (p === "/app-ui/system/pagamentos-asaas") return "Pagamentos Asaas — Configuração";
  if (p.startsWith("/app-ui/pagamentos")) return "Pagamentos";
  if (p === "/app-ui/mobile") return "Mobile — Painel";
  if (p.startsWith("/app-ui/mobile/")) return `Mobile — ${p.slice("/app-ui/mobile/".length)}`;
  if (p.startsWith("/app-ui/crm/")) return "Ficha de Lead CRM";
  if (p.startsWith("/app-ui/cells/")) return "Ficha de Célula";
  if (p.startsWith("/app-ui/events/")) return "Detalhes do Evento";
  if (p.startsWith("/app-ui/ministries/")) return "Detalhes do Ministério";
  if (p.startsWith("/app-ui/system/users/")) {
    if (p.endsWith("/permissions")) return "Permissões de Usuário";
    if (p.endsWith("/edit")) return "Edição de Usuário";
    return "Ficha de Usuário";
  }
  return "";
}


/** Chave sintetica da "categoria" Favoritos no painel lateral. */
const FAVORITES_SECTION = '__favoritos__';

/** Icone representativo de cada categoria do menu lateral colapsado. */
const SECTION_ICONS: Record<string, any> = {
  'Conamad': Landmark,
  'Principal': House,
  'Secretaria': ClipboardList,
  'Engajamento': Activity,
  'Gestão de Culto': Church,
  'Comunicação': Megaphone,
  'Ministérios': UsersRound,
  'GF (Grupos Familiares)': HeartHandshake,
  'Patrimônio': Boxes,
  'Eventos': CalendarDays,
  'Mobile': Smartphone,
  'Pagamentos': PixIcon,
  'Finanças': Wallet,
  'Gestão EBD': BookOpenText,
  'Peniel': Dove,
  'Sistema': Settings2,
};

export const appNavigation: NavigationSection[] = [
  {
    section: 'Principal',
    items: [
      { name: 'Notificações',    path: '/app-ui/notifications', icon: Bell,    permKey: 'notifications' },
      { name: 'Caixa de Entrada', path: '/app-ui/inbox',        icon: Inbox,   permKey: 'inbox' },
    ]
  },
  // Finanças logo depois de Principal: é o módulo mais usado no dia a dia.
  {
    section: 'Finanças',
    items: [
      { name: 'Livro Caixa',      path: '/app-ui/finance/cashbook',       icon: BookOpen,        permKey: 'cashbook' },
      { name: 'Lançamento',       path: '/app-ui/finance/lancamento/new', icon: TrendingUp,      permKey: 'finance_entries' },
      { name: 'Contas a Pagar',   path: '/app-ui/finance/contas-a-pagar', icon: Receipt,         permKey: 'contas_pagar' },
      { name: 'Blocos de Numeração', path: '/app-ui/finance/blocos-numeracao', icon: Hash,       permKey: 'dizimo_blocos' },
      { name: 'Fluxo de Caixa',   path: '/app-ui/finance/cash-flow',      icon: Wallet,          permKey: 'cash_flow' },
      { name: 'Extrato Bancário', path: '/app-ui/finance/extrato-bancario', icon: FileUp,       permKey: 'extrato_bancario' },
      { name: 'Config. de Impressão', path: '/app-ui/finance/config-impressao', icon: Printer,   permKey: 'config_impressao' },
      { name: 'Banco / Santander',path: '/app-ui/finance/santander',      icon: SantanderIcon,   permKey: 'santander_view', hiddenFromMenu: true }, // fora do menu a pedido do dono (02/11/2026)
      { name: 'Planilhas',        path: '/app-ui/crm/spreadsheet',        icon: FileSpreadsheet, permKey: 'spreadsheets' },
      { name: 'Diretoria',        path: '/app-ui/finance/diretoria',       icon: BarChart3,       permKey: 'finance_executive' },
      { name: 'Rel. Financeiros', path: '/app-ui/financial-reports',      icon: BarChart3,       permKey: 'finance_reports' },
      { name: 'Smart Report',     path: '/app-ui/finance/assistentes',    icon: Snowflake,       permKey: 'ai_assistants' },
    ]
  },
  // Gestão de Culto em terceiro, depois de Finanças: é onde tesoureiro,
  // secretário e dirigente trabalham toda semana.
  {
    section: 'Gestão de Culto',
    items: [
      { name: 'Hospedeiro',       path: '/app-ui/culto',           icon: LayoutGrid,     permKey: 'culto_gestao', exact: true },
      { name: 'Gestão',           path: '/app-ui/culto/gestao',    icon: ClipboardCheck, permKey: 'culto_gestao' },
      { name: 'Lançamentos',      path: '/app-ui/culto/lancar',    icon: PencilLine,     permKey: 'culto_lancar' },
      { name: 'Posições',         path: '/app-ui/culto/posicoes',  icon: UserCog,        permKey: 'culto_posicoes' },
    ]
  },
  {
    section: 'Secretaria',
    items: [
      { name: 'Pipeline',               path: '/app-ui/secretariat/pipeline',          icon: TrendingUp,  permKey: 'crm_pipeline' },
      { name: 'Campanhas',              path: '/app-ui/secretariat/campaigns',          icon: Megaphone,   permKey: 'secretaria_campanhas' },
      { name: 'Igrejas',                path: '/app-ui/churches',                       icon: Building,    permKey: 'churches' },
      { name: 'Lista de Membros',       path: '/app-ui/members',                        icon: Users,       permKey: 'members' },
      { name: 'Quero ser Membro',       path: '/app-ui/membership-requests',            icon: UserPlus,    permKey: 'membership_requests' },
      { name: 'Batismo',                path: '/app-ui/baptism',                        icon: Droplets,    permKey: 'baptism' },
      { name: 'Consagração',            path: '/app-ui/consecration',                   icon: Crown,       permKey: 'consecration' },
      { name: 'Ler QR Code',            path: '/app-ui/qr-reader',                      icon: QrCode,      permKey: 'qr_reader' },
      { name: 'Transferência',          path: '/app-ui/transfer',                       icon: UserCheck,   permKey: 'transfer' },
      { name: 'Credenciais',            path: '/app-ui/credentials',                    icon: Shield,      permKey: 'credentials' },
      { name: 'Modelos de Credencial',  path: '/app-ui/secretariat/credential-models',  icon: CreditCard,  permKey: 'credential_models' },
      { name: 'Config. de Impressão',   path: '/app-ui/secretariat/config-impressao',   icon: Printer,     permKey: 'config_impressao' },
      { name: 'Requerimentos',          path: '/app-ui/requirements',                   icon: FileText,    permKey: 'requirements' },
      { name: 'Presença',               path: '/app-ui/attendance',                     icon: Clipboard,   permKey: 'attendance' },
      { name: 'Gerar Ticket',           path: '/app-ui/secretariat/tickets',            icon: Ticket,      permKey: 'presence_tickets' },
      { name: 'Relatórios',             path: '/app-ui/reports',                        icon: BarChart3,   permKey: 'reports' },
      { name: 'Documentos',             path: '/app-ui/secretariat/word',               icon: FileText,    permKey: 'word_docs' },
      { name: 'Aniversariantes',        path: '/app-ui/birthdays',                      icon: Cake,        permKey: 'birthdays' },
    ]
  },
  {
    // Presença nas fotos que a igreja posta no Instagram (rostos reconhecidos),
    // comparada entre períodos. Nasce só para o master (permissionCatalog.ts).
    section: 'Engajamento',
    items: [
      { name: 'Relatório',   path: '/app-ui/engajamento',           icon: TrendingDown,  permKey: 'engajamento', exact: true },
      { name: 'Pessoas',     path: '/app-ui/engajamento/pessoas',   icon: ScanFace,      permKey: 'engajamento_pessoas' },
      { name: 'Fotos',       path: '/app-ui/engajamento/fotos',     icon: Images,        permKey: 'engajamento_fotos' },
      { name: 'Instagram',   path: '/app-ui/engajamento/instagram', icon: InstagramIcon, permKey: 'engajamento_instagram' },
    ]
  },
  {
    section: 'Comunicação',
    items: [
      { name: 'Gestão',               path: '/app-ui/pastoral-kanban',        icon: LayoutGrid,    permKey: 'pastoral_visits' },
      { name: 'WhatsApp Geral',       path: '/app-ui/communication/whatsapp-inbox', icon: MessageCircle, permKey: 'whatsapp_inbox' },
      { name: 'Meta Oficial',         path: '/app-ui/system/meta-oficial',    icon: BadgeCheck,    permKey: 'whatsapp_oficial' },
    ]
  },
  {
    section: 'Ministérios',
    items: [
      { name: 'Todos Ministérios', path: '/app-ui/ministries',       icon: Users,  permKey: 'ministries',     exact: true },
      { name: 'Equipes / Escalas', path: '/app-ui/ministry-teams',   icon: Award,  permKey: 'ministry_teams' },
    ]
  },
  {
    section: 'GF (Grupos Familiares)',
    items: [
      { name: 'Todos os GF',     path: '/app-ui/cells',         icon: Users,     permKey: 'cells',       exact: true },
    ]
  },
  {
    section: 'Patrimônio',
    items: [
      { name: 'Bens e Patrimônio', path: '/app-ui/assets',                    icon: Package,       permKey: 'assets',         exact: true },
      { name: 'Inventário',        path: '/app-ui/asset-inventories',         icon: ClipboardList, permKey: 'asset_inventory' },
    ]
  },
  {
    section: 'Eventos',
    items: [
      { name: 'Agenda',     path: '/app-ui/events',          icon: Calendar,    permKey: 'events',       exact: true },
      { name: 'Pão Diário', path: '/app-ui/daily-bread',     icon: BookOpen,    permKey: 'daily_bread' },
      { name: 'Ingressos',  path: '/app-ui/ticket-purchase', icon: Ticket,      permKey: 'tickets' },
      { name: 'Check-in',   path: '/app-ui/checkin',         icon: CheckSquare, permKey: 'checkin',     exact: true },
    ]
  },
  {
    // App Igreja v3 (appv3/app). Substitui a antiga "App Móvel", que editava as
    // tabelas app_* do app anterior. Telas em src/app-ui/mobile; o que cada
    // uma edita está em src/lib/mobile/definicoes.ts.
    section: 'Mobile',
    items: [
      { name: 'Painel',              path: '/app-ui/mobile',               icon: LayoutGrid,   permKey: 'mobile_painel',     exact: true },
      { name: 'Secretaria',          path: '/app-ui/mobile/secretaria',    icon: FileText,     permKey: 'mobile_secretaria' },
      { name: 'Dízimos e ofertas',   path: '/app-ui/mobile/tesouraria',    icon: Wallet,       permKey: 'mobile_tesouraria' },
      { name: 'Pedidos e ingressos', path: '/app-ui/mobile/pedidos',       icon: ShoppingCart, permKey: 'mobile_pedidos' },
      { name: 'Eventos',             path: '/app-ui/mobile/eventos',       icon: Calendar,     permKey: 'mobile_eventos' },
      { name: 'Notícias',            path: '/app-ui/mobile/noticias',      icon: Rss,          permKey: 'mobile_noticias' },
      { name: 'Cultos',              path: '/app-ui/mobile/cultos',        icon: Video,        permKey: 'mobile_midias' },
      { name: 'Pão diário',          path: '/app-ui/mobile/pao-diario',    icon: Sun,          permKey: 'mobile_pao_diario' },
      { name: 'Loja',                path: '/app-ui/mobile/loja',          icon: Package,      permKey: 'mobile_loja' },
      { name: 'EBD e jogos',         path: '/app-ui/mobile/ebd',           icon: BookOpen,     permKey: 'mobile_ebd' },
      { name: 'Diário da EBD',       path: '/app-ui/mobile/diario-ebd',    icon: ClipboardCheck, permKey: 'mobile_ebd_diario' },
      { name: 'Igreja e liderança',  path: '/app-ui/mobile/comunidade',    icon: Users,        permKey: 'mobile_comunidade' },
      { name: 'Avisos',              path: '/app-ui/mobile/alertas',       icon: Bell,         permKey: 'mobile_alertas' },
      { name: 'Contas do app',       path: '/app-ui/mobile/contas',        icon: UserPlus,     permKey: 'mobile_membros' },
      { name: 'Configurações',       path: '/app-ui/mobile/configuracoes', icon: Settings,     permKey: 'mobile_config' },
    ]
  },
  {
    // Asaas: Pix, cartão e recorrência do App Igreja v3 + cobrança no balcão.
    // Telas em src/app-ui/asaas; API em /api/asaas/admin.
    section: 'Pagamentos',
    items: [
      // A configuração (chave/webhook) fica em Sistema › Configurações › Integrações.
      { name: 'Visão geral',            path: '/app-ui/pagamentos',               icon: PixIcon,        permKey: 'asaas_visao', exact: true },
      { name: 'Cobrança rápida',        path: '/app-ui/pagamentos/cobrar',        icon: QrCode,         permKey: 'asaas_cobrar' },
      { name: 'Contribuições e vendas', path: '/app-ui/pagamentos/vendas',        icon: ListChecksIcon, permKey: 'asaas_vendas' },
      { name: 'Recorrências',           path: '/app-ui/pagamentos/recorrencias',  icon: RepeatIcon,     permKey: 'asaas_recorrencias' },
      { name: 'Eventos e loja',         path: '/app-ui/pagamentos/eventos',       icon: Calendar,       permKey: 'mobile_eventos' },
      { name: 'Links e campanhas',      path: '/app-ui/pagamentos/links',         icon: Link2Icon,      permKey: 'asaas_links' },
      { name: 'Financeiro',             path: '/app-ui/pagamentos/financeiro',    icon: Wallet,         permKey: 'asaas_financeiro' },
    ]
  },
  {
    section: 'Conamad',
    items: [
      // Estrutura igual à do sistema da convenção: não misturar com o financeiro da igreja.
      { name: 'Visão geral',             path: '/app-ui/conamad',                       icon: Landmark,   permKey: 'conamad', exact: true },
      { name: 'Anuidades',               path: '/app-ui/conamad/anuidades',             icon: Wallet,     permKey: 'conamad' },
      { name: 'Relatórios de Secretaria', path: '/app-ui/conamad/relatorios/secretaria', icon: ClipboardList, permKey: 'conamad' },
      { name: 'Relatórios de Tesouraria', path: '/app-ui/conamad/relatorios/tesouraria', icon: Receipt,   permKey: 'conamad' },
      { name: 'Modelos de documentos',   path: '/app-ui/conamad/documentos',            icon: FileText, permKey: 'conamad' },
      { name: 'Atualizar dados',         path: '/app-ui/conamad/atualizar',             icon: RepeatIcon, permKey: 'conamad' },
    ]
  },
  {
    section: 'Gestão EBD',
    items: [
      { name: 'Dashboard',         path: '/app-ui/ebd',                  icon: BookOpen,    permKey: 'ebd_dashboard', exact: true },
      { name: 'Cadastros',         path: '/app-ui/ebd/cadastros',        icon: FileText,    permKey: 'ebd_cadastros' },
      { name: 'Estoque',           path: '/app-ui/ebd/estoque',          icon: LayoutGrid,  permKey: 'ebd_estoque' },
      { name: 'Separação/Entrega', path: '/app-ui/ebd/entrega',          icon: Clipboard,   permKey: 'ebd_entrega' },
      { name: 'Financeiro EBD',    path: '/app-ui/ebd/financeiro',       icon: DollarSign,  permKey: 'ebd_financeiro' },
      { name: 'Histórico',         path: '/app-ui/ebd/historico',        icon: List,        permKey: 'ebd_historico' },
      { name: 'Relatórios',        path: '/app-ui/ebd/relatorios',       icon: BarChart3,   permKey: 'ebd_relatorios' },
    ]
  },
  {
    section: 'Peniel',
    items: [
      { name: 'Dashboard', path: '/app-ui/peniel', icon: Dove, permKey: 'peniel' },
      { name: 'Check-in (QR)', path: '/app-ui/peniel/checkin', icon: QrCode, permKey: 'peniel_checkin' }
    ]
  },
  {
    section: 'Sistema',
    items: [
      { name: 'Usuários',              path: '/app-ui/system/users',        icon: Users,    permKey: 'system_users' },
      { name: 'Funções e Permissões',  path: '/app-ui/system/permissions',  icon: Shield,   permKey: 'system_roles' },
      { name: 'Configurações',         path: '/app-ui/system-settings',     icon: Settings, permKey: 'system_settings' },
      { name: 'Serviços e Ocorrências', path: '/app-ui/secretariat/services',  icon: List,     permKey: 'services' },
      { name: 'Configurar Pipelines',  path: '/app-ui/secretariat/pipelines', icon: GitBranch, permKey: 'pipeline_config' },
      { name: 'Importação de Membros', path: '/app-ui/members/import',        icon: UserPlus, permKey: 'member_import' },
      { name: 'Contatos / Leads',      path: '/app-ui/contacts',              icon: Contact,  permKey: 'crm_leads' },
      { name: 'WhatsApp Instâncias',   path: '/app-ui/system/whatsapp',       icon: Smartphone, permKey: 'whatsapp_instances' },
      { name: 'Senha dos Campos',      path: '/app-ui/system/campo-senhas', icon: Lock,     permKey: 'campo_passwords' },
      { name: 'Log de Auditoria',      path: '/app-ui/system/audit-log',    icon: FileText, permKey: 'audit_log' },
      { name: 'Integrações',           path: '/app-ui/system/integrations', icon: Plug,     permKey: 'integrations' },
    ]
  },
];

// Ordem alfabética só na exibição da sidebar (pedido do dono, 02/11/2026).
// As listas originais não são reordenadas: `firstAllowedPath` usa a ordem delas.
const alfabetico = new Intl.Collator('pt-BR', { sensitivity: 'base' });
function emOrdemAlfabetica<T>(lista: T[], rotulo: (item: T) => string): T[] {
  return [...lista].sort((a, b) => alfabetico.compare(rotulo(a), rotulo(b)));
}

export function AppUI() {
  const location = useLocation();
  const navigate = useNavigate();

  // Guard: redireciona visitantes não autenticados e perfis pendentes/inválidos
  useEffect(() => {
    const token = localStorage.getItem('mrm_token');
    if (!token) {
      // `/auth/login` é a rota do SPA; `/login` só existe como redirecionamento
      // e sairia do SPA para voltar, custando um carregamento inteiro
      navigate('/auth/login', { replace: true });
      return;
    }
    try {
      const user = JSON.parse(localStorage.getItem('mrm_user') || '{}');
      const VALID_PROFILES = ['master', 'admin', 'campo', 'church'];
      if (!user.profileType || user.profileType === 'pending' || !VALID_PROFILES.includes(user.profileType)) {
        navigate('/pending-activation', { replace: true });
      }
    } catch { /* ignore */ }
  }, [navigate]);

  // Log screen views
  useEffect(() => {
    const screenName = getFriendlyScreenName(location.pathname);
    if (screenName) {
      logClientAudit('read', `Entrou na tela ${screenName}`, screenName);
    }
  }, [location.pathname]);

  // Weather state & dynamic logic
  const [weather, setWeather] = useState<{
    icon: 'sun' | 'cloud-rain' | 'wind' | 'cloud' | 'snowflake';
    label: string;
    animation: string;
  }>({
    icon: 'snowflake',
    label: 'Carregando clima...',
    animation: 'spin 30s linear infinite',
  });

  const renderWeatherIcon = () => {
    const sizeClass = "h-4 w-4";
    const animStyle = weather.animation !== 'none' ? { animation: weather.animation } : undefined;
    
    switch (weather.icon) {
      case 'sun':
        return <Sun className={sizeClass} style={animStyle} />;
      case 'cloud-rain':
        return <CloudRain className={sizeClass} style={animStyle} />;
      case 'wind':
        return <Wind className={sizeClass} style={animStyle} />;
      case 'cloud':
        return <Cloud className={sizeClass} style={animStyle} />;
      case 'snowflake':
      default:
        return <Snowflake className={sizeClass} style={animStyle} />;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const fetchWeather = async (lat: number, lon: number) => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data.current) return;

        const { temperature_2m: temp, weather_code: code, wind_speed_10m: wind } = data.current;

        let icon: 'sun' | 'cloud-rain' | 'wind' | 'cloud' | 'snowflake' = 'sun';
        let label = 'Ensolarado';
        let animation = 'none';

        // Weather mapping
        if (code >= 51 && code <= 99) {
          if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
            icon = 'snowflake';
            label = `Neve (${temp}°C)`;
            animation = 'spin 20s linear infinite';
          } else {
            icon = 'cloud-rain';
            label = `Chuva (${temp}°C)`;
            animation = 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite';
          }
        } else if (wind > 25) {
          icon = 'wind';
          label = `Vento (${temp}°C, ${wind} km/h)`;
          animation = 'pulse 3s ease-in-out infinite';
        } else if (temp < 15) {
          icon = 'snowflake';
          label = `Frio (${temp}°C)`;
          animation = 'spin 40s linear infinite';
        } else if (temp > 30) {
          icon = 'sun';
          label = `Calor (${temp}°C)`;
          animation = 'spin 60s linear infinite';
        } else if (code >= 1 && code <= 48) {
          icon = 'cloud';
          label = `Nublado (${temp}°C)`;
          animation = 'none';
        } else {
          icon = 'sun';
          label = `Agradável (${temp}°C)`;
          animation = 'spin 80s linear infinite';
        }

        const result = { icon, label, animation };
        setWeather(result);
        
        // Cache for 30 minutes
        localStorage.setItem('mrm_weather_cache', JSON.stringify({
          timestamp: Date.now(),
          data: result
        }));
      } catch {
        // API externa de clima indisponível (rede/CORS) — widget é decorativo,
        // falha silenciosa não deve poluir o console nem afetar o resto do app.
      }
    };

    const getPositionAndFetch = async () => {
      // Check cache
      try {
        const cached = localStorage.getItem('mrm_weather_cache');
        if (cached) {
          const parsed = JSON.parse(cached);
          const age = Date.now() - parsed.timestamp;
          if (age < 30 * 60 * 1000) {
            setWeather(parsed.data);
            return;
          }
        }
      } catch {}

      // Try browser geolocation
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            fetchWeather(pos.coords.latitude, pos.coords.longitude);
          },
          async () => {
            // Fallback to IP lookup
            try {
              const ipRes = await fetch('https://ipapi.co/json/');
              if (ipRes.ok) {
                const ipData = await ipRes.json();
                if (ipData.latitude && ipData.longitude) {
                  fetchWeather(ipData.latitude, ipData.longitude);
                  return;
                }
              }
            } catch {}
            // Default fallback: São Paulo
            fetchWeather(-23.5505, -46.6333);
          },
          { timeout: 5000 }
        );
      } else {
        fetchWeather(-23.5505, -46.6333);
      }
    };

    getPositionAndFetch();
    return () => {
      cancelled = true;
    };
  }, []);

  // Campo é invisível na interface por padrão (inclusive para o master). Só
  // aparece depois do destravamento com senha, feito em Configurações.
  const campoVisible = useCampoVisible();
  // Quem o master liberou em mais de um campo (user_campos) vê o seletor de
  // campo sem destravar nada; o master continua precisando destravar.
  const [canSwitchField, setCanSwitchField] = useState(false);
  const switcherVisible = campoVisible || canSwitchField;
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  const [churchSwitcherOpen, setChurchSwitcherOpen] = useState(false);
  const [selectedContext, setSelectedContext] = useState<ContextSwitcherItem>(() => {
    try {
      const stored = localStorage.getItem('mrm_selected_context');
      return stored ? JSON.parse(stored) : { id: '', name: 'Selecione', level: 'church', subtitle: '' };
    } catch {
      return { id: '', name: 'Selecione', level: 'church', subtitle: '' };
    }
  });
  const [switcherItems, setSwitcherItems] = useState<ContextSwitcherItem[]>([]);
  const [switcherLoading, setSwitcherLoading] = useState(false);
  const [switcherError, setSwitcherError] = useState('');
  const [fieldPasswordPrompt, setFieldPasswordPrompt] = useState<ContextSwitcherItem | null>(null);
  const [fieldPassword, setFieldPassword] = useState('');
  const [switchingContext, setSwitchingContext] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  // Contas do app aguardando a secretaria (item Mobile › Contas do app).
  const [contasPendentes, setContasPendentes] = useState(0);
  const [notificationsList, setNotificationsList] = useState<any[]>([]);
  const [notificationDropdownOpen, setNotificationDropdownOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  // Barra superior: busca recolhida na lupa (só no celular).
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [topSearchQuery, setTopSearchQuery] = useState('');
  // Últimas buscas do usuário, mostradas ao focar o campo ainda vazio.
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentSearchesOpen, setRecentSearchesOpen] = useState(false);
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const [memberEditorId, setMemberEditorId] = useState<string | null>(null);
  const [memberTitles, setMemberTitles] = useState<EcclesiasticalTitleOption[]>([]);
  const topSearchInputRef = useRef<HTMLInputElement>(null);
  const favoritePaths = useFavoritePaths();
  const pinnedSections = usePinnedSections();

  const activeContext = switcherItems.find(
    (item) => item.id === selectedContext.id && item.level === selectedContext.level,
  ) || selectedContext;
  const fieldSwitcherItems = switcherItems.filter((item) => item.level === 'field');
  const activeContextFieldName = activeContext.subtitle?.split(' • ').filter(Boolean).pop() || activeContext.name;
  const activeFieldContext = activeContext.level === 'field'
    ? activeContext
    : fieldSwitcherItems.find(
        (item) => item.name.toLowerCase() === activeContextFieldName.toLowerCase(),
      ) || fieldSwitcherItems[0] || activeContext;

  const [storedUserState, setStoredUserState] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mrm_user') || '{}'); } catch { return {}; }
  });
  const storedUser = storedUserState;
  const explicitActiveFieldId = localStorage.getItem('mrm_active_field_id') || '';
  const explicitActiveFieldName = localStorage.getItem('mrm_active_field_name') || '';
  const displayName = storedUser.fullName || 'Usuário';
  const displayRole = storedUser.roleName || (storedUser.profileType ? ({
    master: 'Master', admin: 'Administrador', campo: 'Campo', church: 'Igreja'
  }[storedUser.profileType as string] || storedUser.profileType) : 'Visitante');
  const initials = displayName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase();

  const [profileOpen, setProfileOpen] = useState(false);
  const [myProfileOpen, setMyProfileOpen] = useState(false);
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [showNotesPanel, setShowNotesPanel] = useState(false);
  const [userFoto, setUserFoto] = useState<string | null>(() => storedUser.foto || null);

  // ── Alterar senha ────────────────────────────────────────────────────
  const [showPwSection, setShowPwSection] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const profilePhotoRef = useRef<HTMLInputElement>(null);

  function handleProfilePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { alert('Imagem deve ter no máximo 3MB'); return; }
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target?.result as string;
      setUserFoto(dataUrl);
      try {
        const user = JSON.parse(localStorage.getItem('mrm_user') || '{}');
        user.foto = dataUrl;
        localStorage.setItem('mrm_user', JSON.stringify(user));
      } catch { /* noop */ }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }
  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (!pwNew.trim() || !pwCurrent.trim()) { setPwError('Preencha todos os campos.'); return; }
    if (pwNew.length < 6) { setPwError('A nova senha deve ter pelo menos 6 caracteres.'); return; }
    if (pwNew !== pwConfirm) { setPwError('As senhas não coincidem.'); return; }
    setPwLoading(true);
    // Re-authenticate with current password to verify it
    const email = storedUser.email as string;
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: pwCurrent });
    if (signInError) {
      setPwError('Senha atual incorreta.');
      setPwLoading(false);
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: pwNew });
    if (updateError) {
      setPwError(updateError.message);
      setPwLoading(false);
      return;
    }
    setPwSuccess('Senha alterada com sucesso!');
    setPwCurrent(''); setPwNew(''); setPwConfirm('');
    setPwLoading(false);
    setTimeout(() => { setPwSuccess(''); setShowPwSection(false); }, 2000);
  }

  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('mrm_theme') === 'dark');
  const [showAppPreview, setShowAppPreview] = useState(false);
  const [branding, setBranding] = useState<ThemeSettings>(() => loadThemeSettings());
  // Datas comemorativas (Configurações): enfeite de época na logo.
  const temaLogo = temaDaLogo(useTemasComemorativos());
  const profileRef = useRef<HTMLDivElement>(null);

  // ── Mobile detection & sidebar behavior ────────────────────────────
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(true); // always open on desktop
      else setSidebarOpen(false); // collapse when going to mobile
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close sidebar on navigation when mobile
  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [location.pathname, isMobile]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('mrm_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('mrm_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const current = loadThemeSettings();
    setBranding(current);
    applyThemeSettings(current);

    const handleThemeChange = (event: Event) => {
      const next = (event as CustomEvent<ThemeSettings>).detail;
      if (next) setBranding(next);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'mrm_branding') {
        setBranding(loadThemeSettings());
      }
      if (event.key === 'mrm_user') {
        try {
          const user = JSON.parse(event.newValue || localStorage.getItem('mrm_user') || '{}');
          setStoredUserState(user);
          setUserFoto(user.foto || null);
        } catch { /* noop */ }
      }
    };

    window.addEventListener(THEME_EVENT_NAME, handleThemeChange as EventListener);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(THEME_EVENT_NAME, handleThemeChange as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setNotificationDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setSearchExpanded(true);
        topSearchInputRef.current?.focus();
        topSearchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('mrm_token');
    if (!token) {
      setMemberTitles([]);
      return;
    }

    let cancelled = false;
    const loadMemberTitles = async () => {
      try {
        const response = await fetch(`${apiBase}/ecclesiastical-titles`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
          throw new Error('Falha ao carregar títulos eclesiásticos.');
        }

        const data = await response.json();
        if (!cancelled) {
          setMemberTitles(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!cancelled) {
          setMemberTitles([]);
        }
      }
    };

    loadMemberTitles();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('mrm_token');
    const loadSwitcherOptions = async (attempt = 1) => {
      if (!token) {
        setSwitcherItems([]);
        setSwitcherError('');
        setSwitcherLoading(false);
        return;
      }

      try {
        setSwitcherLoading(true);
        setSwitcherError('');

        const response = await fetch(`${apiBase}/context-switcher/options`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            setSwitcherItems([]);
            return;
          }
          throw new Error('Falha ao carregar contextos de acesso.');
        }

        const data = await response.json();
        setCanSwitchField(Boolean(data.canSwitchField));

        // O navegador acompanha o servidor. Se o mrm_user guardado aponta para
        // outro campo, igreja ou regional, corrige, limpa os filtros guardados
        // e recarrega uma vez — depois disso os dois batem e não recarrega mais.
        if ('activeFieldId' in data) {
          try {
            const local = JSON.parse(localStorage.getItem('mrm_user') || '{}');
            const diferente =
              (local.campoId || null) !== (data.activeFieldId || null) ||
              (local.churchId || null) !== (data.activeChurchId || null) ||
              (local.regionalId || null) !== (data.activeRegionalId || null);
            if (diferente) {
              const campoNome = (data.fields || []).find((f: { id: string; name: string }) => f.id === data.activeFieldId)?.name;
              localStorage.setItem('mrm_user', JSON.stringify({
                ...local,
                campoId: data.activeFieldId || null,
                campoName: campoNome ?? local.campoName ?? null,
                churchId: data.activeChurchId || null,
                churchName: data.activeChurchName || null,
                regionalId: data.activeRegionalId || null,
                regionalName: data.activeRegionalName || null,
              }));
              for (const key of Object.keys(localStorage)) {
                if (key.startsWith('secretaria-') && key.endsWith('-filters')) localStorage.removeItem(key);
              }
              localStorage.removeItem('mrm_permissions');
              await del('secretaria-cache').catch(() => undefined);
              window.location.reload();
              return;
            }
          } catch { /* mrm_user ilegível: segue com o que tem */ }
        }
        const nextItems: ContextSwitcherItem[] = [
          ...(data.fields || []).map((field) => ({
            id: field.id,
            name: field.name,
            level: 'field' as const,
            subtitle: 'Campo',
            requiresPassword: field.requiresPassword,
          })),
          ...(data.regionals || []).map((regional) => ({
            id: regional.id,
            name: regional.name,
            level: 'regional' as const,
            subtitle: regional.fieldName ? `Regional • ${regional.fieldName}` : 'Regional',
          })),
          ...(data.churches || []).map((church) => ({
            id: church.id,
            name: church.name,
            level: 'church' as const,
            subtitle: [church.regionalName, church.fieldName].filter(Boolean).join(' • ') || 'Igreja',
          })),
        ];

        setSwitcherItems(nextItems);

        if (nextItems.length) {
          setSelectedContext((current) => {
            // O servidor manda: é o campo dele que filtra os dados.
            const serverField = data.activeFieldId
              ? nextItems.find((item) => item.level === 'field' && item.id === data.activeFieldId)
              : null;
            if (serverField) {
              localStorage.setItem('mrm_selected_context', JSON.stringify(serverField));
              localStorage.setItem('mrm_active_field_id', serverField.id);
              localStorage.setItem('mrm_active_field_name', serverField.name);
              return serverField;
            }
            const matchedItem = nextItems.find((item) => item.id === current.id && item.level === current.level);
            const explicitField = nextItems.find((item) => item.level === 'field' && item.id === explicitActiveFieldId)
              || (explicitActiveFieldName
                ? nextItems.find((item) => item.level === 'field' && item.name === explicitActiveFieldName)
                : null);
            const profileField = nextItems.find((item) => item.level === 'field' && item.id === storedUser.campoId)
              || (storedUser.campoName ? nextItems.find((item) => item.level === 'field' && item.name === storedUser.campoName) : null);
            const preferredField = explicitField || profileField || nextItems.find((item) => item.level === 'field');
            const nextSelectedContext = explicitField || profileField || matchedItem || preferredField || nextItems[0];

            localStorage.setItem('mrm_selected_context', JSON.stringify(nextSelectedContext));
            if (nextSelectedContext.level === 'field') {
              localStorage.setItem('mrm_active_field_id', nextSelectedContext.id);
              localStorage.setItem('mrm_active_field_name', nextSelectedContext.name);
            }
            return nextSelectedContext;
          });
        }
      } catch (error) {
        // Retry up to 3 times with exponential backoff (server may be restarting)
        if (attempt < 3) {
          setTimeout(() => loadSwitcherOptions(attempt + 1), attempt * 1500);
          return;
        }
        setSwitcherError(getRequestErrorMessage(error, 'Falha ao carregar contextos.'));
      } finally {
        setSwitcherLoading(false);
      }
    };

    loadSwitcherOptions();
  }, [explicitActiveFieldId, storedUser.campoId, storedUser.campoName]);

  useEffect(() => {
    const token = localStorage.getItem('mrm_token');

    const loadNotificationCount = async () => {
      if (!token) {
        setNotificationCount(0);
        return;
      }

      try {
        const response = await fetch(`${apiBase}/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
          setNotificationCount(0);
          return;
        }

        const notifications = await response.json();
        if (Array.isArray(notifications)) {
          setNotificationsList(notifications);
          setNotificationCount(notifications.filter((item: any) => !item.read && !item.archived).length);
        } else {
          setNotificationsList([]);
          setNotificationCount(0);
        }
      } catch {
        setNotificationCount(0);
      }
    };

    loadNotificationCount();
  }, []);

  /**
   * Troca de campo. Toda troca passa pelo servidor (context-switcher/verify-field):
   * é ele que grava o novo campo e a lotação nele, e daí em diante rotas e RLS
   * só enxergam o campo novo. Antes, campo sem senha trocava só no navegador.
   */
  const switchField = async (item: ContextSwitcherItem, password: string) => {
    try {
      setSwitchingContext(true);
      setSwitcherError('');
      const token = localStorage.getItem('mrm_token');
      const response = await fetch(`${apiBase}/context-switcher/verify-field`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ fieldId: item.id, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Não foi possível trocar de campo.');
      }
      await applyContextSelection(item, payload);
    } catch (error) {
      setSwitcherError(getRequestErrorMessage(error, 'Falha ao trocar de campo.'));
    } finally {
      setSwitchingContext(false);
    }
  };

  const applyContextSelection = async (
    item: ContextSwitcherItem,
    lotacao: { churchId?: string | null; churchName?: string | null; regionalId?: string | null; regionalName?: string | null },
  ) => {
    setSelectedContext(item);
    localStorage.setItem('mrm_selected_context', JSON.stringify(item));
    localStorage.setItem('mrm_active_field_id', item.id);
    localStorage.setItem('mrm_active_field_name', item.name);

    // O navegador acompanha o que o servidor gravou: campo novo e a igreja/
    // regional da pessoa NESSE campo. Sem isto as telas abriam com a igreja do
    // campo anterior pré-selecionada e mostravam dados dele.
    try {
      const user = JSON.parse(localStorage.getItem('mrm_user') || '{}');
      user.campoId = item.id;
      user.campoName = item.name;
      user.churchId = lotacao.churchId ?? null;
      user.churchName = lotacao.churchName ?? null;
      user.regionalId = lotacao.regionalId ?? null;
      user.regionalName = lotacao.regionalName ?? null;
      localStorage.setItem('mrm_user', JSON.stringify(user));
    } catch { /* noop */ }

    // Caches e filtros guardados com dados do campo anterior.
    localStorage.removeItem('mrm_permissions');
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('secretaria-') && key.endsWith('-filters')) localStorage.removeItem(key);
    }
    await del('secretaria-cache').catch(() => undefined);

    setFieldPassword('');
    setFieldPasswordPrompt(null);
    setChurchSwitcherOpen(false);
    window.location.reload();
  };

  const handleContextSelection = (item: ContextSwitcherItem) => {
    if (item.level !== 'field' || item.id === activeFieldContext.id) {
      setChurchSwitcherOpen(false);
      return;
    }
    if (item.requiresPassword) {
      setFieldPassword('');
      setSwitcherError('');
      setFieldPasswordPrompt(item);
      return;
    }

    void switchField(item, '');
  };

  const handleFieldPasswordSubmit = async () => {
    if (!fieldPasswordPrompt) {
      return;
    }
    await switchField(fieldPasswordPrompt, fieldPassword);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut().catch(() => undefined);
    localStorage.removeItem('mrm_token');
    localStorage.removeItem('mrm_user');
    localStorage.removeItem('mrm_permissions');
    localStorage.removeItem('mrm_selected_context');
    localStorage.removeItem('mrm_active_field_id');
    localStorage.removeItem('mrm_active_field_name');
    await del('secretaria-cache').catch(() => undefined);
    navigate('/auth/login');
  };

  const churches = [
    { name: 'Campo Nacional', level: 'Campo', members: 15420 },
    { name: 'Regional Norte', level: 'Regional', members: 8200 },
    { name: 'Sede Principal', level: 'Igreja', members: 3500 },
    { name: 'Campus Norte', level: 'Igreja', members: 2100 },
  ];

  const getItemBadge = (item: NavigationItem) => {
    if (item.path === '/app-ui/notifications') {
      return notificationCount > 0 ? String(notificationCount) : '';
    }

    if (item.path === '/app-ui/mobile/contas') {
      return podeVerContas && contasPendentes > 0 ? String(contasPendentes) : '';
    }

    return '';
  };

  const profileType: string = storedUser.profileType || 'church';
  const { canView, canCreate } = usePermissions(profileType);

  // Contador do menu: pendentes do campo ativo. Mesma rota da lista (confere
  // permissão e campo no servidor); recarrega ao trocar de tela e ao decidir.
  const podeVerContas = canView('mobile_membros');
  useEffect(() => {
    if (!podeVerContas) return;
    let vivo = true;
    const carregar = () => {
      const token = localStorage.getItem('mrm_token');
      const campo = localStorage.getItem('mrm_active_field_id') || String(storedUser.campoId || '');
      const q = `pagina=1&pageSize=10&f_acesso=PENDENTE${campo ? `&campoId=${encodeURIComponent(campo)}` : ''}`;
      fetch(`${apiBase}/mobile/perfis?${q}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (vivo) setContasPendentes(Number(d?.total) || 0); })
        .catch(() => undefined);
    };
    carregar();
    window.addEventListener('mobile-contas-mudou', carregar);
    return () => { vivo = false; window.removeEventListener('mobile-contas-mudou', carregar); };
  }, [podeVerContas, location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atalhos que existem FORA do menu lateral (engrenagem ao lado do nome, itens
  // do menu do perfil, botão "Novo Membro" no topo). O menu lateral já passa
  // pelo canViewItem; estes não passavam, então um perfil sem acesso continuava
  // vendo a porta de entrada e só descobria o bloqueio ao clicar.
  const podeVerConfiguracoes = canView('system_settings');
  const podeVerUsuarios = canView('system_users');
  const podeCriarMembro = canCreate('members');
  const canViewItem = (pt: string, permKey?: string) => {
    if (!permKey) return true;
    return canView(permKey);
  };

  // Menus que expõem campo (senha dos campos, dashboard do campo) somem para
  // todo mundo — inclusive admin. Só o master os enxerga, e "Senha dos Campos"
  // continua visível para ele mesmo sem destravar, senão ele nunca conseguiria
  // cadastrar a primeira senha.
  const CAMPO_ONLY_PATHS = ['/app-ui/dashboard/field'];
  const MASTER_ONLY_CAMPO_PATHS = ['/app-ui/system/campo-senhas'];
  const isCampoMenuAllowed = (path: string) => {
    if (MASTER_ONLY_CAMPO_PATHS.includes(path)) return profileType === 'master';
    if (CAMPO_ONLY_PATHS.includes(path)) return profileType === 'master' && campoVisible;
    return true;
  };

  const visibleNavigation = appNavigation
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.hiddenFromMenu && canViewItem(profileType, item.permKey) && isCampoMenuAllowed(item.path),
      ),
    }))
    .filter((section) => section.items.length > 0);

  // Primeira rota permitida — usada como fallback de redirecionamento
  const firstAllowedPath = visibleNavigation[0]?.items[0]?.path || '/app-ui';

  // Caminho de navegação da tela atual. Sai das listas que já existem — o menu
  // lateral e os cartões de Configurações — para não virar um mapa paralelo que
  // esquece a tela nova.
  const breadcrumbTrail = useMemo(
    () => buildBreadcrumbTrail({
      pathname: location.pathname,
      navigation: appNavigation,
      settings: settingsSections.map((secao) => ({ section: secao.category, items: secao.items })),
      homePath: firstAllowedPath,
      screenName: getFriendlyScreenName(location.pathname),
    }),
    [location.pathname, firstAllowedPath]
  );

  // Verifica se a rota atual é permitida (RENDER-TIME — segurança real)
  // Itens com exact:true só casam se o pathname for idêntico, evitando que
  // rotas filhas (ex: /finance/cashbook) sejam bloqueadas pelo item pai (/finance).
  const allNavItems = appNavigation.flatMap((s) => s.items);
  const currentNavItem = allNavItems.find((item) =>
    item.exact
      ? location.pathname === item.path
      : location.pathname === item.path || location.pathname.startsWith(item.path + '/'),
  );
  const isCurrentPathAllowed =
    !currentNavItem?.permKey || canViewItem(profileType, currentNavItem.permKey);

  // Redireciona quando o usuário cai em uma rota proibida
  useEffect(() => {
    if (!isCurrentPathAllowed && location.pathname !== firstAllowedPath) {
      navigate(firstAllowedPath, { replace: true });
    }
  }, [isCurrentPathAllowed, firstAllowedPath, location.pathname]);

  const quickAccessItems = appNavigation.flatMap((section) =>
    section.items
      .filter((item) => !item.hiddenFromMenu && canViewItem(profileType, item.permKey) && isCampoMenuAllowed(item.path))
      .map((item) => ({
        ...item,
        section: section.section,
      })),
  );
  const normalizedSidebarSearchQuery = normalizeNavigationLabel(sidebarSearchQuery.trim());
  const matchesSidebarSearch = (label: string, section: string) => {
    if (!normalizedSidebarSearchQuery) {
      return true;
    }

    const haystack = normalizeNavigationLabel(`${label} ${section}`);
    return haystack.includes(normalizedSidebarSearchQuery);
  };

  const filteredNavigation = visibleNavigation
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => matchesSidebarSearch(item.name, section.section)),
    }))
    .filter((section) => section.items.length > 0);

  const favoriteQuickAccessItems = favoritePaths
    .map((path) => quickAccessItems.find((item) => item.path === path))
    .filter((item): item is (typeof quickAccessItems)[number] => Boolean(item))
    .filter((item) => matchesSidebarSearch(item.name, item.section));

  const toggleFavorite = toggleFavoritePath;

  // ── Menu lateral colapsado ────────────────────────────────────────────────
  // A sidebar lista apenas as categorias; os itens abrem em um painel flutuante
  // ao lado, evitando a lista longa e o scroll interminável.
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [sectionPanelTop, setSectionPanelTop] = useState(0);
  const sectionPanelRef = useRef<HTMLDivElement | null>(null);
  const sectionTriggerRef = useRef<HTMLElement | null>(null);

  const activeSection: { section: string; items: NavigationItem[] } | null =
    openSection === FAVORITES_SECTION
      ? { section: 'Favoritos', items: favoriteQuickAccessItems }
      : openSection
        ? visibleNavigation.find((section) => section.section === openSection) ?? null
        : null;

  const openSectionPanel = (sectionName: string, trigger: HTMLElement) => {
    if (openSection === sectionName) {
      setOpenSection(null);
      return;
    }
    sectionTriggerRef.current = trigger;
    setSectionPanelTop(trigger.getBoundingClientRect().top);
    setOpenSection(sectionName);
  };

  // Reposiciona o painel para que ele nunca ultrapasse o rodapé da janela.
  useLayoutEffect(() => {
    if (!activeSection) return;
    const panel = sectionPanelRef.current;
    if (!panel) return;

    const reposition = () => {
      const margin = 16;
      const anchorTop = sectionTriggerRef.current?.getBoundingClientRect().top ?? sectionPanelTop;
      const maxTop = window.innerHeight - panel.offsetHeight - margin;
      setSectionPanelTop(Math.max(margin, Math.min(anchorTop, maxTop)));
    };

    reposition();
    window.addEventListener('resize', reposition);
    return () => window.removeEventListener('resize', reposition);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  // Fecha no Esc e em cliques fora do painel/gatilho.
  useEffect(() => {
    if (!openSection) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenSection(null);
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (sectionPanelRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.('[data-section-trigger]')) return;
      setOpenSection(null);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [openSection]);

  // Some ao navegar ou quando a sidebar fecha.
  useEffect(() => { setOpenSection(null); }, [location.pathname]);
  useEffect(() => { if (!sidebarOpen) setOpenSection(null); }, [sidebarOpen]);

  const closeSectionPanel = () => {
    setOpenSection(null);
    if (isMobile) setSidebarOpen(false);
  };

  /** Linha de item de menu — usada nos resultados de busca e no painel da categoria. */
  const renderNavItem = (item: NavigationItem) => {
    const Icon = item.icon;
    const isActive = item.exact
      ? location.pathname === item.path
      : location.pathname === item.path || location.pathname.startsWith(item.path + '/');
    const badge = getItemBadge(item);
    const isFavorite = favoritePaths.includes(item.path);

    return (
      <div
        key={item.path}
        className={`group flex items-center gap-2 rounded-full text-sm transition-all ${
          isActive ? 'bg-[var(--sl-primary-soft)]' : 'hover:bg-[var(--sl-chip)]'
        }`}
      >
        <Link
          to={item.path}
          onClick={closeSectionPanel}
          className={`flex min-w-0 flex-1 items-center gap-3 rounded-full px-1.5 py-1.5 text-sm transition-all ${
            isActive
              ? 'font-bold text-[var(--sl-text)]'
              : 'font-medium text-[var(--sl-text-2)] hover:text-[var(--sl-text)]'
          }`}
        >
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors ${
            isActive
              ? 'bg-[var(--sl-primary)] text-white'
              : 'bg-[var(--sl-chip)] text-[var(--sl-text-2)] group-hover:bg-[var(--sl-solid)]'
          }`}>
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
          <span className="flex-1 truncate">{item.name}</span>
          {badge && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isActive
                ? 'bg-[var(--sl-primary)] text-white'
                : 'bg-[var(--sl-chip)] text-[var(--sl-text-2)]'
            }`}>
              {badge}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleFavorite(item.path);
          }}
          className={`mr-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors ${
            isFavorite
              ? 'text-[var(--sl-primary)] hover:bg-[var(--sl-primary-soft)]'
              : 'text-[var(--sl-text-4)] hover:bg-[var(--sl-solid)] hover:text-[var(--sl-text-2)]'
          }`}
          title={isFavorite ? 'Desafixar atalho' : 'Fixar atalho'}
        >
          <Pin className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      </div>
    );
  };

  const isUnassigned =
    storedUser &&
    storedUser.profileType === 'church' &&
    !storedUser.churchId &&
    !storedUser.regionalId;

  if (isUnassigned) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-12 sm:px-6 lg:px-8 relative overflow-hidden font-sans w-full">
        {/* Background decorative blobs */}
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-purple-900/20 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-rose-950/20 blur-[120px] pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="w-full max-w-md space-y-8 bg-slate-800/80 backdrop-blur-xl border border-slate-700/60 p-8 rounded-3xl shadow-2xl relative z-10 text-center"
        >
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-500/20 to-purple-500/20 border border-rose-500/30 flex items-center justify-center mb-6 shadow-inner animate-pulse">
            <Lock className="w-8 h-8 text-rose-400" />
          </div>

          <div className="space-y-3">
            <h2 className="text-2xl font-black tracking-tight text-white">
              Acesso Restrito
            </h2>
            <p className="text-sm font-semibold uppercase tracking-wider text-rose-400">
              Perfil Incompleto
            </p>
          </div>

          <div className="space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Olá, <span className="font-bold text-white">{displayName}</span>. Identificamos que a sua conta não possui uma <span className="font-semibold text-purple-300">Regional</span> ou <span className="font-semibold text-purple-300">Igreja</span> vinculada.
            </p>
            <div className="p-4 bg-slate-900/50 rounded-2xl border border-slate-700/30 text-xs text-slate-400 leading-normal text-left">
              <span className="font-bold text-slate-300 block mb-1">O que fazer?</span>
              Para sua segurança e conformidade de dados, o acesso ao sistema fica bloqueado até que as atribuições sejam definidas. Por favor, entre em contato com o <span className="font-semibold text-slate-200">administrador do sistema</span> para atualizar os dados de seu perfil.
            </div>
          </div>

          <div className="pt-2 flex flex-col gap-3">
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-purple-950/40 hover:shadow-purple-900/30 transition-all hover:scale-[1.02]"
            >
              <LogOut className="w-4 h-4" />
              Sair da Conta
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-shell flex h-screen bg-slate-50 dark:bg-slate-900 transition-colors duration-200">
      {/* Mobile backdrop */}
      <AnimatePresence>
        {sidebarOpen && isMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: -288 }}
            animate={{ x: 0 }}
            exit={{ x: -288 }}
            transition={{ type: 'tween', duration: 0.22 }}
            className={`sl-sidebar w-72 border-r border-[var(--sl-border)] flex flex-col transition-colors duration-200${isMobile ? ' fixed inset-y-0 left-0 z-50 bg-[var(--sl-solid)] shadow-[var(--sl-shadow-lg)]' : ' bg-[var(--sl-side)] backdrop-blur-[20px]'}`}
          >
            {/* Logo */}
            <div className="px-5 py-5 border-b border-[var(--sl-border)]">
              <div className="flex items-center gap-3">
                <Link to="/" onClick={() => isMobile && setSidebarOpen(false)} className="flex items-center gap-3 group">
                  <div className="relative">
                  <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-[14px] bg-black shadow-[0_10px_24px_-12px_rgba(15,23,42,.6)] ring-1 ring-white/10 group-hover:ring-white/30 transition-all">
                    {/* Sem logo cadastrada, o quadrado fica neutro. A logo da
                        AD Campinas estava fixa aqui e aparecia no sistema de
                        toda igreja que ainda não subiu a sua. */}
                    {branding.logoUrl ? (
                      <img src={branding.logoUrl} alt="Logo" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[11px] font-extrabold tracking-[.02em] text-white/85">MRM</span>
                    )}
                    {temaLogo && <QuedaNaLogo tema={temaLogo} />}
                  </div>
                  {temaLogo && <CantoDaLogo tema={temaLogo} />}
                  </div>
                  <div>
                    <h1 className="text-[15px] font-extrabold tracking-[-.01em] text-[var(--sl-text)]">MRM</h1>
                    <p className="text-xs text-[var(--sl-text-3)]">Gestão Ministerial</p>
                  </div>
                </Link>
                {isMobile && (
                  <button
                    onClick={() => setSidebarOpen(false)}
                    className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px"
                    aria-label="Fechar menu"
                  >
                    <X className="w-5 h-5 text-[var(--sl-text-2)]" />
                  </button>
                )}
              </div>
            </div>

            {/* Church Switcher — só existe com a visão de campo destravada */}
            {switcherVisible && <div className="p-4 border-b border-[var(--sl-border)]">
              <button
                onClick={() => setChurchSwitcherOpen(!churchSwitcherOpen)}
                className="w-full flex items-center gap-3 px-3 py-2.5 bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] hover:-translate-y-px rounded-full transition"
              >
                <Building2 className="w-5 h-5 text-[var(--sl-primary)]" />
                <div className="flex-1 text-left">
                  <p className="text-sm font-semibold text-[var(--sl-text)]">{activeFieldContext.name}</p>
                  <p className="text-xs text-[var(--sl-text-3)]">Campo</p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
            </div>}

            {/* Navigation */}
            <nav className="flex-1 overflow-y-auto px-3 py-4">
              <div className="sticky top-0 z-10 mb-3 pb-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sl-text-4)]" />
                  <input
                    value={sidebarSearchQuery}
                    onChange={(event) => setSidebarSearchQuery(event.target.value)}
                    placeholder="Buscar atalho ou módulo"
                    className="h-11 w-full rounded-full border border-[var(--sl-border)] bg-[var(--sl-solid)] pl-10 pr-9 text-sm text-[var(--sl-text)] outline-none transition placeholder:text-[var(--sl-text-4)] focus:border-[var(--sl-primary)] focus:shadow-[0_0_0_4px_var(--sl-primary-soft)]"
                  />
                  {sidebarSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearchQuery('')}
                      title="Limpar busca"
                      aria-label="Limpar busca"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--sl-text-4)] transition hover:bg-[var(--sl-chip)] hover:text-[var(--sl-text)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Apps — volta para a tela inicial com todos os modulos */}
              <Link
                to="/app-ui"
                onClick={() => isMobile && setSidebarOpen(false)}
                className={`group mb-1 flex items-center gap-2.5 rounded-full px-2 py-1.5 md:gap-3 md:px-2 transition-all ${
                  location.pathname === '/app-ui'
                    ? 'bg-[var(--sl-solid)] shadow-[var(--sl-shadow)]'
                    : 'hover:bg-[var(--sl-hover)]'
                }`}
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full md:h-10 md:w-10 transition-colors ${
                  location.pathname === '/app-ui'
                    ? 'bg-[var(--sl-primary)] text-white'
                    : 'bg-[var(--sl-chip)] text-[var(--sl-text-2)]'
                }`}>
                  <LayoutGrid className="h-4 w-4 md:h-[18px] md:w-[18px]" strokeWidth={1.8} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[14px] font-bold text-[var(--sl-text)] md:text-[15px]">Apps</span>
                  <span className="text-[11.5px] font-medium text-[var(--sl-text-3)] md:text-[12.5px]">Todos os módulos</span>
                </span>
              </Link>

              {/* Favoritos — agora colapsado como as categorias; abre no painel lateral.
                  Só aparece quando há favorito: vazio era uma linha que não levava a nada. */}
              {favoriteQuickAccessItems.length > 0 && (
              <button
                type="button"
                data-section-trigger
                aria-expanded={openSection === FAVORITES_SECTION}
                onClick={(event) => openSectionPanel(FAVORITES_SECTION, event.currentTarget)}
                className={`group mb-1 flex w-full cursor-pointer items-center gap-2.5 rounded-full px-2 py-1.5 md:gap-3 md:px-2 text-left transition-all ${
                  openSection === FAVORITES_SECTION
                    ? 'bg-[var(--sl-solid)] shadow-[var(--sl-shadow)]'
                    : 'hover:bg-[var(--sl-hover)]'
                }`}
              >
                {/* Âmbar em hex: as classes amber são repintadas pelo tema (globals.css). */}
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full md:h-10 md:w-10 bg-[var(--sl-yellow-soft)] text-[var(--sl-warn)]">
                  <Pin className="h-4 w-4 fill-current md:h-[18px] md:w-[18px]" strokeWidth={1.8} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-bold text-[var(--sl-text)] md:text-[15px]">Favoritos</span>
                  <span className="text-[11.5px] font-medium text-[var(--sl-text-3)] md:text-[12.5px]">
                    {favoriteQuickAccessItems.length} {favoriteQuickAccessItems.length === 1 ? 'atalho' : 'atalhos'}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sl-text-4)]" />
              </button>
              )}

              {sidebarSearchQuery.trim() ? (
                /* Busca ativa: lista achatada dos resultados, sem precisar abrir categoria */
                <div className="space-y-4">
                  {emOrdemAlfabetica(filteredNavigation, (s) => s.section).map((section) => (
                    <div key={section.section}>
                      <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-[.08em] text-[var(--sl-text-4)]">{nomeSecao(section.section)}</p>
                      {emOrdemAlfabetica(section.items, (i) => i.name).map((item) => renderNavItem(item))}
                    </div>
                  ))}
                  {!filteredNavigation.length ? (
                    <div className="rounded-[16px] border border-dashed border-[var(--sl-border-2)] px-4 py-5 text-sm text-[var(--sl-text-3)]">
                      Nenhum menu encontrado para "{sidebarSearchQuery}".
                    </div>
                  ) : null}
                </div>
              ) : (
                /* Menu principal: so as categorias — os itens abrem no painel lateral */
                <div className="space-y-1">
                  {[
                    { titulo: 'Fixados', secoes: visibleNavigation.filter((s) => pinnedSections.includes(s.section)) },
                    { titulo: 'Módulos', secoes: visibleNavigation.filter((s) => !pinnedSections.includes(s.section)) },
                  ].filter((grupo) => grupo.secoes.length > 0).map((grupo) => (
                  <div key={grupo.titulo} className="space-y-1">
                  <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[.08em] text-[var(--sl-text-4)]">{grupo.titulo}</p>
                  {emOrdemAlfabetica(grupo.secoes, (s) => s.section).map((section) => {
                    const isPinned = pinnedSections.includes(section.section);
                    const SectionIcon = SECTION_ICONS[section.section] ?? LayoutGrid;
                    const hasActiveItem = section.items.some((item) =>
                      item.exact
                        ? location.pathname === item.path
                        : location.pathname === item.path || location.pathname.startsWith(item.path + '/'),
                    );
                    const isOpen = openSection === section.section;

                    return (
                      <div key={section.section} className="group/sec relative">
                      <button
                        type="button"
                        data-section-trigger
                        aria-expanded={isOpen}
                        onClick={(event) => openSectionPanel(section.section, event.currentTarget)}
                        className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-full px-2 py-1.5 md:gap-3 md:px-2 text-left transition-all ${
                          hasActiveItem || isOpen
                            ? 'bg-[var(--sl-solid)] shadow-[var(--sl-shadow)]'
                            : 'hover:bg-[var(--sl-hover)]'
                        }`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full md:h-10 md:w-10 transition-colors ${
                          hasActiveItem || isOpen
                            ? 'bg-[var(--sl-primary)] text-white'
                            : section.section === 'Finanças'
                              // Verde leve em hex: as classes emerald/green são
                              // repintadas pelo tema (globals.css) e sairiam escuras.
                              ? 'bg-[var(--sl-ok-soft)] text-[var(--sl-ok)]'
                              : 'bg-[var(--sl-chip)] text-[var(--sl-text-2)]'
                        }`}>
                          <SectionIcon className="h-4 w-4 md:h-[18px] md:w-[18px]" strokeWidth={1.8} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col pr-7">
                          <span className="truncate text-[14px] font-bold text-[var(--sl-text)] md:text-[15px]">{nomeSecao(section.section)}</span>
                          <span className="text-[11.5px] font-medium text-[var(--sl-text-3)] md:text-[12.5px]">
                            {hasActiveItem ? 'Você está aqui' : `${section.items.length} ${section.items.length === 1 ? 'tela' : 'telas'}`}
                          </span>
                        </span>
                        <ChevronRight className={`h-4 w-4 shrink-0 text-[var(--sl-text-4)] transition-transform ${isOpen ? 'translate-x-0.5' : ''}`} />
                      </button>
                      {/* Fixar/desafixar o módulo no topo (botão irmão: não cabe botão dentro de botão) */}
                      <button
                        type="button"
                        onClick={() => togglePinnedSection(section.section)}
                        title={isPinned ? 'Desafixar módulo' : 'Fixar no topo'}
                        aria-label={isPinned ? `Desafixar ${section.section}` : `Fixar ${section.section}`}
                        className={`absolute right-8 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full transition ${
                          isPinned
                            ? 'text-[var(--sl-primary)] hover:bg-[var(--sl-chip)]'
                            : 'text-[var(--sl-text-4)] opacity-100 hover:bg-[var(--sl-chip)] hover:text-[var(--sl-text-2)] md:opacity-0 md:group-hover/sec:opacity-100 md:focus-visible:opacity-100'
                        }`}
                      >
                        {isPinned ? <Pin className="h-3.5 w-3.5 fill-current" /> : <Pin className="h-3.5 w-3.5" />}
                      </button>
                      </div>
                    );
                  })}
                  </div>
                  ))}
                </div>
              )}
            </nav>

            {/* User Profile */}
            <div className="p-3 border-t border-[var(--sl-border)]">
              <div className="flex items-center gap-3 rounded-full bg-[var(--sl-solid)] px-2 py-2 shadow-[var(--sl-shadow)]">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-[var(--sl-primary)] md:h-10 md:w-10">
                  <span className="text-sm font-bold text-white">{initials}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[var(--sl-text)] truncate">{displayName}</p>
                  <p className="text-xs text-[var(--sl-text-3)]">{displayRole}</p>
                </div>
                {podeVerConfiguracoes && (
                  <Link
                    to="/app-ui/system-settings"
                    title="Configurações"
                    className="grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-[var(--sl-chip)]"
                  >
                    <Settings className="w-4 h-4 text-[var(--sl-text-3)] hover:text-[var(--sl-text)]" />
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  title="Sair"
                  className="mr-1 grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-[var(--sl-bad-soft)]"
                >
                  <LogOut className="w-4 h-4 text-[var(--sl-text-3)] hover:text-[var(--sl-bad)]" />
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Church Switcher Modal */}
      <AnimatePresence>
        {churchSwitcherOpen && switcherVisible && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-40"
              onClick={() => setChurchSwitcherOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onClick={() => setChurchSwitcherOpen(false)}
            >
              <div
                className="bg-white rounded-xl shadow-xl max-w-md w-full max-h-[calc(100vh-2rem)] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Building2 className="w-6 h-6 text-purple-600" />
                    <h2 className="text-lg font-bold text-slate-900">Alternar Campo</h2>
                  </div>
                  <button
                    onClick={() => setChurchSwitcherOpen(false)}
                    className="p-1 hover:bg-slate-100 rounded-lg"
                  >
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <div className="p-4 space-y-2 overflow-y-auto min-h-0">
                  {switcherLoading ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      Carregando contextos...
                    </div>
                  ) : null}

                  {fieldPasswordPrompt ? (
                    <div className="rounded-lg border border-purple-200 bg-purple-50 p-4 space-y-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Senha do campo</p>
                        <p className="text-sm text-slate-600">Informe a senha para acessar {fieldPasswordPrompt.name}.</p>
                      </div>
                      <input
                        type="password"
                        value={fieldPassword}
                        onChange={(event) => setFieldPassword(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="Senha do campo"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFieldPassword('');
                            setFieldPasswordPrompt(null);
                          }}
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleFieldPasswordSubmit}
                          disabled={switchingContext || !fieldPassword}
                          className="flex-1 rounded-lg bg-purple-600 px-3 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-60"
                        >
                          {switchingContext ? 'Validando...' : 'Entrar'}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {switcherError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-2">
                      <span>{switcherError}</span>
                      <button
                        type="button"
                        onClick={() => { setSwitcherError(''); setChurchSwitcherOpen(false); setTimeout(() => setChurchSwitcherOpen(true), 100); }}
                        className="shrink-0 rounded-md bg-red-100 px-2 py-1 text-xs font-medium hover:bg-red-200"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  ) : null}

                  {fieldSwitcherItems.map((item) => (
                    <button
                      key={`${item.level}-${item.id}`}
                      onClick={() => handleContextSelection(item)}
                      className={`w-full text-left px-4 py-3 rounded-lg border-2 transition-all ${
                        activeFieldContext.id === item.id && activeFieldContext.level === item.level
                          ? 'border-purple-600 bg-purple-50'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-sm text-slate-500">
                        Campo{item.requiresPassword ? ' • senha obrigatoria' : ''}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        initialQuery={topSearchQuery}
        onEditMember={(memberId) => setMemberEditorId(memberId)}
      />

      <AnimatePresence>
        {showNotesPanel && (
          <StickyNotesPanel onClose={() => setShowNotesPanel(false)} />
        )}
      </AnimatePresence>

      <MemberEditDrawer
        memberId={memberEditorId}
        open={!!memberEditorId}
        onClose={() => setMemberEditorId(null)}
        onSaved={() => setMemberEditorId(null)}
        titles={memberTitles}
      />

      {showAppPreview && <MobileAppOverlay onClose={() => setShowAppPreview(false)} />}

      <AnimatePresence>
        {quickAddOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50"
              onClick={() => setQuickAddOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-24"
              onClick={() => setQuickAddOpen(false)}
            >
              <div
                className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 dark:bg-purple-900/40">
                      <Plus className="h-5 w-5 text-purple-600 dark:text-purple-300" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Atalhos Favoritos</h2>
                        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-650 dark:text-slate-300 shadow-sm animate-in fade-in slide-in-from-top-1 duration-300">
                          {renderWeatherIcon()}
                          <span>{weather.label}</span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400">Favorite itens no menu lateral para acessa-los aqui.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen(false)}
                    className="rounded-lg p-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <X className="h-5 w-5 text-slate-400" />
                  </button>
                </div>

                <QuickWidgets
                  churchId={
                    storedUser.profileType === 'church'
                      ? storedUser.churchId
                      : undefined
                  }
                  campoId={explicitActiveFieldId || storedUser.campoId}
                  notesOpen={showNotesPanel}
                  onToggleNotes={() => setShowNotesPanel(v => !v)}
                />

                <div className="max-h-[60vh] overflow-y-auto p-4">
                  {favoriteQuickAccessItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-slate-600">
                      <Pin className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-500" />
                      <p className="font-medium text-slate-700 dark:text-slate-200">Nenhum atalho favoritado ainda.</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Clique no pin ao lado de um item do menu para ele aparecer aqui.</p>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {favoriteQuickAccessItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => setQuickAddOpen(false)}
                            className="group rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all hover:border-purple-300 hover:bg-purple-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-purple-500/60 dark:hover:bg-slate-700"
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-slate-800">
                                <Icon className="h-5 w-5 text-purple-600 dark:text-purple-300" />
                              </div>
                              <Permissao chave="tela_moldura.app_ui.remover_dos_favoritos" rotulo="Remover dos favoritos — App UI" herda="tela_moldura.view">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    toggleFavorite(item.path);
                                  }}
                                  className="rounded-lg p-1.5 text-sky-400 transition-colors hover:bg-sky-50 dark:hover:bg-sky-500/10"
                                  title="Remover dos favoritos"
                                >
                                  <Pin className="h-4 w-4 fill-current" />
                                </button>
                              </Permissao>
                            </div>
                            <p className="font-semibold text-slate-900 group-hover:text-purple-700 dark:text-white dark:group-hover:text-purple-300">{item.name}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{nomeSecao(item.section)}</p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Painel da categoria — renderizado fora da sidebar para nao herdar o
          transform da animacao (que quebraria o position: fixed) nem ser
          cortado pelo overflow do <nav>. O topo e reposicionado para nunca
          passar do rodape da janela. */}
      {activeSection && sidebarOpen && (
        <div
          ref={sectionPanelRef}
          role="dialog"
          aria-label={activeSection.section}
          style={{
            top: sectionPanelTop,
            left: isMobile ? 16 : 296,
            width: isMobile ? 'calc(100vw - 32px)' : 288,
            maxHeight: 'calc(100vh - 32px)',
          }}
          className="fixed z-[60] flex flex-col overflow-hidden rounded-[20px] border border-[var(--sl-border)] bg-[var(--sl-solid)] shadow-[var(--sl-shadow-lg)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--sl-border)] px-4 py-3">
            <p className="truncate text-[15px] font-bold text-[var(--sl-text)]">{nomeSecao(activeSection.section)}</p>
            <button
              type="button"
              onClick={() => setOpenSection(null)}
              title="Fechar"
              aria-label="Fechar"
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--sl-solid)] text-[var(--sl-text-3)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px hover:text-[var(--sl-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {activeSection.items.length ? (
              (activeSection.section === 'Favoritos' ? activeSection.items : emOrdemAlfabetica(activeSection.items, (i) => i.name)).map((item) => renderNavItem(item))
            ) : (
              <div className="rounded-[16px] border border-dashed border-[var(--sl-border-2)] px-3 py-4 text-sm text-[var(--sl-text-3)]">
                Fixe telas com o pin para montar seus atalhos aqui.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        {/* Celular: os ícones se distribuem pela barra inteira (justify-between, grupos viram "contents"). */}
        {/* Com o menu do perfil ou de notificações aberto, o header sobe acima
            de telas com camadas altas (ex.: cabeçalho fixo da Planilha, z-50),
            que antes cortavam o menu. Fechado, volta ao z-20. */}
        <header className={`relative ${profileOpen || notificationDropdownOpen ? 'z-[60]' : 'z-20'} bg-[var(--sl-surface)] backdrop-blur-[20px] border-b border-[var(--sl-border)] h-16 flex items-center px-3 sm:px-6 gap-2 sm:gap-4 max-md:justify-between transition-colors duration-200`}>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px"
          >
            <Menu className="w-5 h-5 text-[var(--sl-text-2)]" />
          </button>

          {/* Início da barra: busca, chat e Novo Membro */}
          <div className="flex items-center gap-1 sm:gap-2 max-md:contents">
            {/* Busca: aberta no computador. No celular é só a lupa e, aberta,
                cobre a barra inteira. */}
            <div
              className={
                searchExpanded
                  ? 'absolute inset-x-0 top-0 z-30 flex h-16 items-center gap-2 bg-[var(--sl-solid)] px-3 sm:static sm:h-auto sm:bg-transparent sm:px-0'
                  : 'relative flex items-center'
              }
            >
              {!searchExpanded && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchExpanded(true);
                    requestAnimationFrame(() => topSearchInputRef.current?.focus());
                  }}
                  title="Buscar membro (Ctrl K)"
                  aria-label="Buscar membro"
                  className="grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px sm:hidden"
                >
                  <Search className="w-5 h-5 text-[var(--sl-text-2)]" />
                </button>
              )}
              <div className={searchExpanded ? 'relative flex-1 sm:w-64 sm:flex-none lg:w-80' : 'absolute h-0 w-0 overflow-hidden opacity-0 sm:relative sm:h-auto sm:w-64 sm:overflow-visible sm:opacity-100 lg:w-80'}>
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[var(--sl-text-4)]" />
                  <input
                    ref={topSearchInputRef}
                    type="text"
                    value={topSearchQuery}
                    onChange={(event) => {
                      setTopSearchQuery(event.target.value);
                      setRecentSearchesOpen(!event.target.value.trim());
                    }}
                    onFocus={() => {
                      setRecentSearches(readRecentSearches());
                      setRecentSearchesOpen(!topSearchQuery.trim());
                    }}
                    // Fecha depois do clique na sugestão, senão o blur derruba a lista antes.
                    // Campo vazio volta a ser só a lupa.
                    onBlur={() => setTimeout(() => {
                      setRecentSearchesOpen(false);
                      if (!topSearchInputRef.current?.value.trim()) setSearchExpanded(false);
                    }, 150)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        if (!topSearchQuery.trim()) {
                          return;
                        }
                        setRecentSearches(pushRecentSearch(topSearchQuery));
                        setRecentSearchesOpen(false);
                        setSearchOpen(true);
                        return;
                      }

                      if (event.key === 'Escape') {
                        setTopSearchQuery('');
                        setRecentSearchesOpen(false);
                        setSearchExpanded(false);
                        topSearchInputRef.current?.blur();
                      }
                    }}
                    placeholder="Buscar membro por nome ou rol..."
                    className="h-10 w-full rounded-full border border-[var(--sl-border)] bg-[var(--sl-solid)] py-2 pl-10 pr-16 text-sm text-[var(--sl-text)] placeholder:text-[var(--sl-text-4)] transition focus:outline-none focus:border-[var(--sl-primary)] focus:shadow-[0_0_0_4px_var(--sl-primary-soft)]"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 sm:inline-flex items-center gap-1 rounded-full bg-[var(--sl-chip)] px-2 py-1 text-[11px] font-semibold text-[var(--sl-text-3)]">Ctrl K</span>

                  {recentSearchesOpen && recentSearches.length > 0 ? (
                    <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[16px] border border-[var(--sl-border)] bg-[var(--sl-solid)] p-1.5 shadow-[var(--sl-shadow-lg)]">
                      <div className="flex items-center justify-between px-2.5 py-2 text-[11px] font-bold uppercase tracking-[.08em] text-[var(--sl-text-4)]">
                        <span>Buscas recentes</span>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => setRecentSearches(clearRecentSearches())}
                          className="font-semibold normal-case tracking-normal text-[var(--sl-text-3)] hover:text-[var(--sl-text)]"
                        >
                          Limpar
                        </button>
                      </div>
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setTopSearchQuery(term);
                            setRecentSearches(pushRecentSearch(term));
                            setRecentSearchesOpen(false);
                            setSearchOpen(true);
                          }}
                          className="flex h-[38px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13.5px] font-medium text-[var(--sl-text-2)] hover:bg-[var(--sl-chip)] hover:text-[var(--sl-text)]"
                        >
                          <Search className="h-3.5 w-3.5 flex-shrink-0 text-[var(--sl-text-4)]" />
                          <span className="truncate">{term}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
              </div>
              {searchExpanded && (
                <button
                  type="button"
                  onClick={() => { setTopSearchQuery(''); setSearchExpanded(false); }}
                  aria-label="Fechar busca"
                  className="grid h-10 w-10 place-items-center rounded-full text-[var(--sl-text-3)] hover:bg-[var(--sl-chip)] sm:hidden"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Novo Membro — só para quem pode criar */}
            {podeCriarMembro && (
              <Link
                to="/app-ui/members/new"
                title="Novo Membro"
                aria-label="Novo Membro"
                className="grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px"
              >
                <UserPlus className="w-5 h-5 text-[var(--sl-text-2)]" />
              </Link>
            )}
          </div>

          {/* Caminho de navegação na própria barra, só texto. No celular fica
              de fora: cada tela mostra o próprio título. */}
          <div className="hidden min-w-0 flex-1 md:block">
            <Breadcrumbs trail={breadcrumbTrail} naBarra />
          </div>

          {/* Direita: sininho e o ⋯ (perfil + opções) — ml-auto garante o alinhamento */}
          <div className="ml-auto flex items-center gap-1 sm:gap-2 max-md:contents">
            {/* Notifications button */}
            <div className="relative" ref={notificationRef}>
              <button 
                onClick={() => setNotificationDropdownOpen(!notificationDropdownOpen)}
                className="relative grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-solid)] shadow-[var(--sl-shadow)] transition hover:-translate-y-px"
              >
                <Bell className="w-5 h-5 text-[var(--sl-text-2)]" />
                {notificationCount > 0 ? (
                  <span className="absolute -top-1 -right-1 box-border flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[var(--sl-solid)] bg-[var(--sl-badge)] px-1 text-[10.5px] font-bold leading-none text-white">
                    {notificationCount > 99 ? '99+' : notificationCount}
                  </span>
                ) : (
                  <span className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--sl-ok)] ring-2 ring-[var(--sl-solid)]"></span>
                )}
              </button>

              {/* Notifications Dropdown */}
              <AnimatePresence>
                {notificationDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-[var(--sl-solid)] rounded-[20px] shadow-[var(--sl-shadow-lg)] border border-[var(--sl-border)] z-50 flex flex-col overflow-hidden"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--sl-border)] px-4 py-3">
                      <h3 className="text-[15px] font-bold text-[var(--sl-text)]">Notificações</h3>
                      {notificationCount > 0 && (
                        <span className="rounded-full bg-[var(--sl-primary-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--sl-primary)]">
                          {notificationCount} não lidas
                        </span>
                      )}
                    </div>

                    <div className="flex-1 overflow-y-auto max-h-96">
                      {notificationsList.length > 0 ? (
                        <div className="divide-y divide-[var(--sl-border)]">
                          {notificationsList.slice(0, 5).map((notification) => (
                            <Link
                              key={notification.id}
                              to={resolverActionUrl(notification.actionUrl)}
                              onClick={() => setNotificationDropdownOpen(false)}
                              className={`block px-4 py-3 hover:bg-[var(--sl-chip)] transition-colors ${
                                !notification.read ? 'bg-[var(--sl-primary-soft)]/50' : ''
                              }`}
                            >
                              <div className="flex gap-3">
                                <div className="mt-1 shrink-0">
                                  <div className={`h-2 w-2 rounded-full mt-1.5 ${!notification.read ? 'bg-[var(--sl-primary)]' : 'bg-[var(--sl-border-2)]'}`} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm ${!notification.read ? 'font-bold text-[var(--sl-text)]' : 'font-medium text-[var(--sl-text-2)]'}`}>
                                    {notification.title}
                                  </p>
                                  {notification.message && (
                                    <p className="mt-0.5 text-xs text-[var(--sl-text-3)] line-clamp-2">
                                      {notification.message}
                                    </p>
                                  )}
                                  <p className="mt-1.5 text-[11px] font-semibold text-[var(--sl-text-4)] uppercase tracking-wider">
                                    {new Date(notification.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              </div>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-8 text-center px-4">
                          <Bell className="mb-2 h-8 w-8 text-[var(--sl-text-4)]" />
                          <p className="text-sm font-bold text-[var(--sl-text)]">Nenhuma notificação</p>
                          <p className="mt-1 text-xs text-[var(--sl-text-3)]">Você está em dia com tudo!</p>
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[var(--sl-border)] p-2">
                      <Link
                        to="/app-ui/notifications"
                        onClick={() => setNotificationDropdownOpen(false)}
                        className="block w-full rounded-full px-4 py-2 text-center text-sm font-semibold text-[var(--sl-primary)] hover:bg-[var(--sl-primary-soft)] transition-colors"
                      >
                        Ver todas as notificações
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ⋯ — menu único: perfil da pessoa, aplicativos, Mais, ajuda, tema e sair */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                title="Perfil e opções"
                aria-label="Perfil e opções"
                className={`grid h-10 w-10 place-items-center rounded-full bg-[var(--sl-primary)] text-white shadow-[0_6px_14px_-6px_var(--sl-primary)] transition ${
                  profileOpen ? 'brightness-110 ring-4 ring-[var(--sl-primary-soft)]' : 'hover:-translate-y-px hover:brightness-110'
                }`}
              >
                <MoreHorizontal className="w-5 h-5 text-white" />
              </button>

              {/* Profile dropdown */}
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-2 w-80 bg-[var(--sl-solid)] rounded-[20px] shadow-[var(--sl-shadow-lg)] border border-[var(--sl-border)] z-50 overflow-hidden"
                  >
                    {/* Header */}
                    <div className="p-4 border-b border-[var(--sl-border)]">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-[var(--sl-primary-soft)] rounded-full flex items-center justify-center overflow-hidden">
                          {userFoto
                            ? <img src={userFoto} alt={displayName} className="w-12 h-12 rounded-full object-cover" />
                            : <span className="text-[var(--sl-primary)] font-bold text-lg">{initials}</span>
                          }
                        </div>
                        <div>
                          <p className="font-bold text-[var(--sl-text)]">{displayName}</p>
                          <p className="text-[var(--sl-text-3)] text-[12.5px]">{storedUser.email}</p>
                          <span className="inline-block mt-1 px-2.5 py-0.5 bg-[var(--sl-primary-soft)] text-[var(--sl-primary)] text-xs font-bold rounded-full">{displayRole}</span>
                        </div>
                      </div>
                    </div>

                    {/* Menu items */}
                    <div className="max-h-[calc(100vh-14rem)] overflow-y-auto p-1.5">
                      <Link
                        to="/app-ui"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-chip)] rounded-full flex items-center justify-center">
                          <LayoutGrid className="w-4 h-4 text-[var(--sl-text-2)]" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">Todos os aplicativos</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Tela inicial dos módulos</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); setQuickAddOpen(true); }}
                        title={weather.label}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-chip)] rounded-full flex items-center justify-center text-[var(--sl-text-2)]">
                          {renderWeatherIcon()}
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">Mais</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Atalhos rápidos</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                      {/* Celular: favoritos ficam na gaveta lateral */}
                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); setMobileDrawerOpen(true); }}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group sm:hidden"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-chip)] rounded-full flex items-center justify-center">
                          <Pin className="w-4 h-4 text-[var(--sl-text-2)]" />
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">Atalhos favoritos</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Seus atalhos marcados</p>
                        </div>
                      </button>
                      {/* Central de Ajuda — página com a documentação do sistema e a IA
                          que responde só com base nela. Diferente dos Assistentes
                          (Finanças), que analisam os dados do banco. */}
                      <Link
                        to="/app-ui/help"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-chip)] rounded-full flex items-center justify-center">
                          <HelpCircle className="w-4 h-4 text-[var(--sl-text-2)]" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">Central de Ajuda</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Documentação e dúvidas</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </Link>

                      <div className="mx-2.5 my-1 border-t border-[var(--sl-border)]" />

                      <Permissao chave="tela_moldura.app_ui.meu_perfil_ver_e_editar_dados" rotulo="Meu Perfil Ver e editar dados — App UI" herda="tela_moldura.view">
                        <button
                          type="button"
                          onClick={() => { setProfileOpen(false); setMyProfileOpen(true); }}
                          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                        >
                          <div className="w-9 h-9 bg-[var(--sl-primary-soft)] rounded-full flex items-center justify-center">
                            <User className="w-4 h-4 text-[var(--sl-primary)]" />
                          </div>
                          <div className="flex-1 text-left">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">Meu Perfil</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Ver e editar dados</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      </Permissao>

                      {podeVerUsuarios && (
                        <Link
                          to="/app-ui/system/users"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                        >
                          <div className="w-9 h-9 bg-[var(--sl-blue-soft)] rounded-full flex items-center justify-center">
                            <Shield className="w-4 h-4 text-[var(--sl-blue)]" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">Usuários e Permissões</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Gerenciar acessos</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                      )}

                      {podeVerConfiguracoes && (
                        <Link
                          to="/app-ui/system-settings"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                        >
                          <div className="w-9 h-9 bg-[var(--sl-chip)] rounded-full flex items-center justify-center">
                            <Settings className="w-4 h-4 text-[var(--sl-text-2)]" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">Configurações</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Preferências do sistema</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); setThemeEditorOpen(true); }}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-chip)] transition-colors group"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-primary-soft)] rounded-full flex items-center justify-center">
                          <Palette className="w-4 h-4 text-[var(--sl-primary)]" />
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">Tema Global</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Personalizar cores</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>

                      {/* Dark mode row */}
                      <div className="flex items-center gap-3 px-2.5 py-2 rounded-[10px]">
                        <div className="w-9 h-9 bg-[var(--sl-yellow-soft)] rounded-full flex items-center justify-center">
                          {darkMode ? <Sun className="w-4 h-4 text-[var(--sl-warn)]" /> : <Moon className="w-4 h-4 text-[var(--sl-warn)]" />}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{darkMode ? 'Modo Claro' : 'Modo Escuro'}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{darkMode ? 'Mudar para claro' : 'Mudar para escuro'}</p>
                        </div>
                        <button
                          onClick={() => setDarkMode(!darkMode)}
                          className={`relative inline-flex h-6 w-[42px] items-center rounded-full transition-colors ${
                            darkMode ? 'bg-[var(--sl-primary)]' : 'bg-[var(--sl-border-2)]'
                          }`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            darkMode ? 'translate-x-6' : 'translate-x-1'
                          }`} />
                        </button>
                      </div>

                      <div className="mx-2.5 my-1 border-t border-[var(--sl-border)]" />

                      <button
                        onClick={() => { setProfileOpen(false); handleLogout(); }}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-[var(--sl-bad-soft)] transition-colors group"
                      >
                        <div className="w-9 h-9 bg-[var(--sl-bad-soft)] rounded-full flex items-center justify-center">
                          <LogOut className="w-4 h-4 text-[var(--sl-bad)]" />
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-semibold text-[var(--sl-bad)]">Sair</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Encerrar sessão</p>
                        </div>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

      {/* ── Mobile Right Drawer ──────────────────────────────────────────── */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 sm:hidden"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-72 bg-white dark:bg-slate-800 shadow-2xl sm:hidden flex flex-col"
            >
              {/* Drawer header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 px-4 py-4">
                <h2 className="font-bold text-slate-900 dark:text-white">Ações Rápidas</h2>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>

              {/* Drawer content */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {/* Novo Membro — primary CTA */}
                {podeCriarMembro && (
                  <Link
                    to="/app-ui/members/new"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="flex items-center gap-3 w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-white font-semibold transition-colors"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20">
                      <UserPlus className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Novo Membro</p>
                      <p className="text-xs text-emerald-100">Cadastrar na secretaria</p>
                    </div>
                  </Link>
                )}

                {/* Atalhos favoritos */}
                <div className="pt-2">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Atalhos favoritos</p>
                  {favoriteQuickAccessItems.length > 0 ? (
                    <div className="space-y-1">
                      {favoriteQuickAccessItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => setMobileDrawerOpen(false)}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                          >
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700">
                              <Icon className="h-4 w-4 text-purple-600 dark:text-purple-300" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">{item.name}</p>
                              <p className="text-xs text-slate-400">{nomeSecao(item.section)}</p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 px-4 py-4 text-center">
                      <Pin className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                      <p className="text-sm text-slate-500">Nenhum atalho favoritado.</p>
                      <p className="mt-0.5 text-xs text-slate-400">Abra o menu lateral e clique no pin</p>
                    </div>
                  )}
                </div>

                {/* Mais atalhos rápidos */}
                <div className="pt-1">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Menu completo</p>
                  <button
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); setQuickAddOpen(true); }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-purple-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/40">
                      <LayoutGrid className="h-4 w-4 text-purple-600 dark:text-purple-300" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Mais atalhos</p>
                      <p className="text-xs text-slate-400">Ver favoritos completos</p>
                    </div>
                  </button>
                </div>

                {/* Divider */}
                <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Minha Conta</p>

                  {/* User info */}
                  <div className="mb-2 flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 dark:bg-purple-900/50 shrink-0">
                      <span className="text-purple-700 dark:text-purple-300 font-bold text-sm">{initials}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{displayName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{displayRole}</p>
                    </div>
                  </div>

                  {/* Meu Perfil */}
                  <Permissao chave="tela_moldura.app_ui.meu_perfil_ver_e_editar_dados" rotulo="Meu Perfil Ver e editar dados — App UI" herda="tela_moldura.view">
                    <button
                      type="button"
                      onClick={() => { setMobileDrawerOpen(false); setMyProfileOpen(true); }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/40">
                        <User className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">Meu Perfil</p>
                        <p className="text-xs text-slate-400">Ver e editar dados</p>
                      </div>
                    </button>
                  </Permissao>

                  {/* Usuários e Permissões */}
                  {podeVerUsuarios && (
                    <Link
                      to="/app-ui/system/users"
                      onClick={() => setMobileDrawerOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/40">
                        <Shield className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">Usuários e Permissões</p>
                        <p className="text-xs text-slate-400">Gerenciar acessos</p>
                      </div>
                    </Link>
                  )}

                  {/* Configurações */}
                  {podeVerConfiguracoes && (
                    <Link
                      to="/app-ui/system-settings"
                      onClick={() => setMobileDrawerOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700">
                        <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">Configurações</p>
                        <p className="text-xs text-slate-400">Preferências do sistema</p>
                      </div>
                    </Link>
                  )}

                  {/* Modo Escuro */}
                  <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40">
                      {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{darkMode ? 'Modo Claro' : 'Modo Escuro'}</p>
                      <p className="text-xs text-slate-400">{darkMode ? 'Mudar para claro' : 'Mudar para escuro'}</p>
                    </div>
                    <button
                      onClick={() => setDarkMode(!darkMode)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${darkMode ? 'bg-purple-600' : 'bg-slate-200'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${darkMode ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>

                  {/* Sair */}
                  <button
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); handleLogout(); }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 dark:bg-red-900/40">
                      <LogOut className="h-4 w-4 text-red-600 dark:text-red-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-red-600 dark:text-red-400">Sair</p>
                      <p className="text-xs text-slate-400">Encerrar sessão</p>
                    </div>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

        <Toaster position="top-right" richColors closeButton />
        {/* Tab bar do celular (< 640px): Início · Membros · Criar · Avisos · Módulos */}
        <MobileBottomNav
          sections={visibleNavigation}
          sectionIcons={SECTION_ICONS}
          podeCriarMembro={podeCriarMembro}
          notificationCount={notificationCount}
          displayName={displayName}
          displayRole={displayRole}
          initials={initials}
          onOpenProfile={() => setMobileDrawerOpen(true)}
        />
        {/* Content */}
        <main className={`flex-1 overflow-auto bg-slate-50 dark:bg-slate-900 transition-colors duration-200 ${escondeTabBar(location.pathname) ? '' : 'max-sm:pb-[calc(72px+env(safe-area-inset-bottom))]'}`}>
          {isCurrentPathAllowed ? (
            <>
              <Outlet />
            </>
          ) : (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-md text-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 shadow-sm">
                <div className="mx-auto w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center mb-4">
                  <Shield className="w-7 h-7 text-rose-600 dark:text-rose-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                  Acesso negado
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                  Você não tem permissão para acessar esta página. Caso precise de acesso,
                  entre em contato com o administrador.
                </p>
                <button
                  onClick={() => navigate(firstAllowedPath, { replace: true })}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Voltar
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ── Modal: Meu Perfil ──────────────────────────────────────────── */}
      <AnimatePresence>
        {myProfileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              onClick={() => setMyProfileOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-2xl shadow-2xl pointer-events-auto overflow-hidden">
                {/* Header */}
                <div className="relative bg-slate-900 dark:bg-slate-950 px-6 pt-6 pb-16">
                  <button
                    onClick={() => setMyProfileOpen(false)}
                    className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <X className="w-4 h-4 text-white" />
                  </button>
                  <h2 className="text-white font-semibold text-lg">Meu Perfil</h2>
                  <p className="text-slate-400 text-sm">Suas informações pessoais</p>
                </div>

                <div className="flex justify-center -mt-10 px-6 relative z-10">
                  <div className="relative">
                    <div className="w-20 h-20 bg-white dark:bg-slate-700 rounded-full ring-4 ring-white dark:ring-slate-800 flex items-center justify-center shadow-md overflow-hidden">
                      {userFoto ? (
                        <img src={userFoto} alt={displayName} className="w-20 h-20 rounded-full object-cover" />
                      ) : (
                        <span className="text-slate-700 dark:text-slate-300 font-bold text-2xl">{initials}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => profilePhotoRef.current?.click()}
                      className="absolute bottom-0 right-0 w-7 h-7 bg-white dark:bg-slate-700 border-2 border-white dark:border-slate-800 rounded-full flex items-center justify-center shadow hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
                      title="Alterar foto"
                    >
                      <Camera className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    </button>
                    <input ref={profilePhotoRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleProfilePhotoUpload} />
                  </div>
                </div>

                {/* Info */}
                <div className="px-6 pt-4 pb-6 space-y-3">
                  <div className="text-center mb-4">
                    <p className="text-lg font-bold text-slate-900 dark:text-white">{displayName}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{storedUser.email || '—'}</p>
                    <span className="inline-block mt-1.5 px-3 py-0.5 bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-xs font-medium rounded-full">{displayRole}</span>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                      <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wide font-medium">Igreja</p>
                        <p className="text-slate-700 dark:text-slate-200 font-medium">{storedUser.church?.name || storedUser.churchName || 'Não vinculada'}</p>
                      </div>
                    </div>
                    {campoVisible && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                        <Building className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400 uppercase tracking-wide font-medium">Campo</p>
                          <p className="text-slate-700 dark:text-slate-200 font-medium">{storedUser.campo?.name || storedUser.campoName || 'Não vinculado'}</p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                      <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wide font-medium">Regional</p>
                        <p className="text-slate-700 dark:text-slate-200 font-medium">{storedUser.regional?.name || storedUser.regionalName || 'Não vinculada'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                      <Award className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wide font-medium">Título</p>
                        <p className="text-slate-700 dark:text-slate-200 font-medium">{storedUser.ecclesiasticalTitle || storedUser.title || 'Nenhum'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                      <User className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wide font-medium">ROL</p>
                        <p className="text-slate-700 dark:text-slate-200 font-medium">{storedUser.rol || 'Nenhum'}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    {/* Alterar Senha — apenas campo, admin e master */}
                    {storedUser.profileType !== 'church' && (
                    <button
                      type="button"
                      onClick={() => { setShowPwSection((v) => !v); setPwError(''); setPwSuccess(''); }}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors mb-2"
                    >
                      <span className="flex items-center gap-2"><Lock className="w-4 h-4 text-slate-400" />Alterar senha</span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showPwSection ? 'rotate-180' : ''}`} />
                    </button>
                    )}

                    {storedUser.profileType !== 'church' && showPwSection && (
                      <form onSubmit={handleChangePassword} className="mb-2 p-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 space-y-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 uppercase tracking-wide font-medium mb-1">Senha atual</label>
                          <input
                            type="password"
                            value={pwCurrent}
                            onChange={(e) => setPwCurrent(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                            placeholder="••••••••"
                            autoComplete="current-password"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 uppercase tracking-wide font-medium mb-1">Nova senha</label>
                          <input
                            type="password"
                            value={pwNew}
                            onChange={(e) => setPwNew(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                            placeholder="Mínimo 6 caracteres"
                            autoComplete="new-password"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 uppercase tracking-wide font-medium mb-1">Confirmar nova senha</label>
                          <input
                            type="password"
                            value={pwConfirm}
                            onChange={(e) => setPwConfirm(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                            placeholder="Repita a nova senha"
                            autoComplete="new-password"
                          />
                        </div>
                        {pwError && <p className="text-xs text-red-500 font-medium">{pwError}</p>}
                        {pwSuccess && <p className="text-xs text-emerald-600 font-medium">{pwSuccess}</p>}
                        <button
                          type="submit"
                          disabled={pwLoading}
                          className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                        >
                          {pwLoading ? 'Salvando...' : 'Alterar senha'}
                        </button>
                      </form>
                    )}


                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── Modal: Tema Global ──────────────────────────────────────────── */}
      <AnimatePresence>
        {themeEditorOpen && (
          <ThemeEditorModal
            onClose={() => setThemeEditorOpen(false)}
            currentBranding={branding}
            onBrandingChange={(next) => {
              setBranding(next);
              applyThemeSettings(next);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ThemeEditorModal({
  onClose,
  currentBranding,
  onBrandingChange,
}: {
  onClose: () => void;
  currentBranding: ThemeSettings;
  onBrandingChange: (next: ThemeSettings) => void;
}) {
  const savedRef = useRef<ThemeSettings>(currentBranding);
  const [data, setData] = useState<ThemeSettings>(currentBranding);
  const [primaryText, setPrimaryText] = useState(currentBranding.primaryColor);
  const [secondaryText, setSecondaryText] = useState(currentBranding.secondaryColor);
  const [saved, setSaved] = useState(false);
  const radiusOptions = getRadiusPresetOptions();

  useEffect(() => { setPrimaryText(data.primaryColor); }, [data.primaryColor]);
  useEffect(() => { setSecondaryText(data.secondaryColor); }, [data.secondaryColor]);
  useEffect(() => {
    onBrandingChange(data);
    return () => onBrandingChange(savedRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function handlePrimary(v: string) {
    setPrimaryText(v);
    if (/^#[0-9a-fA-F]{6}$/.test(v)) setData(d => ({ ...d, primaryColor: v }));
  }

  function handleSecondary(v: string) {
    setSecondaryText(v);
    if (/^#[0-9a-fA-F]{6}$/.test(v)) setData(d => ({ ...d, secondaryColor: v }));
  }

  function handleSave() {
    saveThemeSettings(data);
    savedRef.current = data;
    applyThemeSettings(data);
    onBrandingChange(data);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  function handleReset() {
    const next = { ...DEFAULT_THEME_SETTINGS, logoUrl: data.logoUrl };
    setData(next);
    setPrimaryText(next.primaryColor);
    setSecondaryText(next.secondaryColor);
  }

  const inputCls = 'flex-1 px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm';

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
      >
        <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl pointer-events-auto overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-violet-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Tema Global</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Primary color */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Cor predominante</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={data.primaryColor}
                  onChange={e => { setData(d => ({ ...d, primaryColor: e.target.value })); setPrimaryText(e.target.value); }}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <input type="text" value={primaryText} maxLength={7} onChange={e => handlePrimary(e.target.value)} className={inputCls} placeholder="#334155" />
              </div>
            </div>

            {/* Secondary color */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Cor de apoio</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={data.secondaryColor}
                  onChange={e => { setData(d => ({ ...d, secondaryColor: e.target.value })); setSecondaryText(e.target.value); }}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <input type="text" value={secondaryText} maxLength={7} onChange={e => handleSecondary(e.target.value)} className={inputCls} placeholder="#7b8fb3" />
              </div>
            </div>

            {/* Radius */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Curvatura</label>
              <div className="grid grid-cols-3 gap-2">
                {radiusOptions.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setData(d => ({ ...d, radius: option.value }))}
                    className={`rounded-lg border px-2 py-2 text-left text-xs transition-all ${data.radius === option.value ? 'border-violet-400 bg-violet-50 font-semibold text-violet-700' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Preview */}
            <div className="rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 flex items-center gap-2">
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-semibold text-white shadow-sm shrink-0"
                style={{ backgroundColor: data.primaryColor, borderRadius: `${data.radius}px` }}
              >
                Primário
              </button>
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-semibold text-white shadow-sm shrink-0"
                style={{ backgroundColor: data.secondaryColor, borderRadius: `${data.radius}px` }}
              >
                Apoio
              </button>
              <div className="flex gap-1 ml-auto">
                {[data.primaryColor, data.secondaryColor].map((c, i) => (
                  <div key={i} className="w-5 h-5 rounded-full shadow-sm" style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <Permissao chave="tela_moldura.app_ui.salvo_salvar" rotulo="Salvo! Salvar — App UI" herda="tela_moldura.view">
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition hover:opacity-90"
                  style={{ backgroundColor: data.primaryColor }}
                >
                  {saved ? <Check className="w-3.5 h-3.5" /> : null}
                  {saved ? 'Salvo!' : 'Salvar'}
                </button>
              </Permissao>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
}