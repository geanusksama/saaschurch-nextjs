import { NavPublica } from './vitrine/comum';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router';
import { Download, Gamepad2, History, User, Play, Radio, Camera, Users, MapPin, Sun, Moon, MessageSquare, Info, HeartHandshake, Calendar, Check, AlertCircle, Sparkles, BookOpen, X, Loader2, LogIn, DollarSign, Briefcase, Laptop, Heart, Baby, Clock, Home as HomeIcon, UserPlus, ShoppingBag, CalendarDays, ArrowRight, Church, HandCoins, MessageCircle, Copy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MembroLogin } from '../membro/MembroLogin';
import { MembroProvider } from '../membro/MembroProvider';
import { PenielRegistrationModal } from './PenielRegistrationModal';
import { ContabilidadeModal } from './ContabilidadeModal';
import { apiBase } from '../../lib/apiBase';
import { useTemasComemorativos } from '../../lib/useTemasComemorativos';
import { NatalCena } from './NatalCena';
import { toast } from 'sonner';
import { ScrollHint } from './ScrollHint';
import { InstallAppCard } from '../pwa/InstallAppCard';
import { CicloDaFe3D, CardDoCiclo, MenuDeOpcoes } from './CicloDaFe3D';
import { resolveHomeIcon } from './homeIcons';
import {
  EMPTY_FICHA, faltandoNaFicha, MembershipFullFormFields,
  type FichaCompleta, type IgrejaPublica,
} from './MembershipFullFormFields';
import { cpfValido, digitos, mascaraTelefone } from './fichaHelpers';
import {
  DEFAULT_HOME_PAYLOAD, mapsUrlFor, mergeHomePayload, resolveCardUrl,
  type HomeCard, type HomeConfigPayload, type HomeSede,
} from '../../lib/homeConfig';
import { SERVICOS_HOME, type ServicoHomeId } from '@/lib/servicosHome';
import { linkWhatsRecepcao, RECEPCAO_PADRAO } from '@/lib/recepcaoWhatsapp';

interface FloatingItem {
  id: number;
  type: number;
  left: number;
  top: number;
  size: number;
  duration: number;
  delay: number;
  fadeDuration: number;
  fadeDelay: number;
  color: string;
  peak: number;
}

// Total de símbolos bíblicos disponíveis (0..TOTAL-1)
const BIBLICAL_SYMBOL_COUNT = 15;

// Paleta de cores suaves para os símbolos (alternam entre os elementos)
const BIBLICAL_COLORS = [
  '#d4af37', // dourado
  '#22c55e', // esmeralda
  '#38bdf8', // azul céu
  '#f59e0b', // âmbar
  '#a78bfa', // violeta
  '#2dd4bf', // teal
  '#f472b6', // rosa
  '#e2e8f0', // claro
];

function BiblicalFloatingElements({ isDark, colors }: { isDark: boolean; colors?: string[] }) {
  const [items, setItems] = useState<FloatingItem[]>([]);
  // A paleta vem da configuração da igreja; sem ela, a original.
  const palette = colors && colors.length ? colors : BIBLICAL_COLORS;
  const paletteKey = palette.join(',');

  useEffect(() => {
    const generated: FloatingItem[] = [];
    // Mais elementos para uma amostragem maior alternando na tela
    for (let i = 0; i < 24; i++) {
      generated.push({
        id: i,
        type: i % BIBLICAL_SYMBOL_COUNT,
        left: Math.random() * 85 + 5,
        top: Math.random() * 80 + 10,
        size: Math.floor(Math.random() * 30) + 38,
        duration: Math.floor(Math.random() * 12) + 16,
        delay: Math.floor(Math.random() * 8),
        // Ciclo de aparecer/sumir (fade) defasado por elemento
        fadeDuration: Math.floor(Math.random() * 6) + 7,
        fadeDelay: Math.floor(Math.random() * 10),
        color: palette[i % palette.length],
        // Opacidade de pico (mais visível que antes, mas sem competir com o texto)
        peak: (isDark ? 0.16 : 0.12) + Math.random() * 0.1,
      });
    }
    setItems(generated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDark, paletteKey]);

  const renderSvgContent = (type: number) => {
    switch (type) {
      case 0: // Ark of Noah
        return <path d="M10 60 C20 85, 80 85, 90 60 C80 60, 20 60, 10 60 Z M30 60 L30 45 L70 45 L70 60 M30 45 L50 35 L70 45 M5 75 C20 70, 30 80, 50 75 C70 70, 80 80, 95 75" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 1: // Cross of Calvary
        return <path d="M50 10 L50 90 M25 35 L75 35" stroke="currentColor" strokeWidth="3.5" fill="none" strokeLinecap="round" />;
      case 2: // Bible
        return <path d="M15 25 C30 15, 45 25, 50 25 C55 25, 70 15, 85 25 L85 75 C70 65, 55 75, 50 75 C45 75, 30 65, 15 75 Z M50 25 L50 75 M30 40 L35 40 M30 50 L40 50 M30 60 L35 60 M65 40 L70 40 M60 50 L70 50 M65 60 L70 60" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 3: // Ichthys Fish
        return <path d="M10 50 C30 30, 70 30, 90 50 C70 70, 30 70, 10 50 Z M90 50 L95 40 L85 50 L95 60 Z" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 4: // Anchor
        return <path d="M50 15 A 6 6 0 1 1 50 27 A 6 6 0 1 1 50 15 M50 27 L50 80 M30 55 L70 55 M20 60 C30 85, 70 85, 80 60 M15 62 L25 58 M75 58 L85 62" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 5: // Lamb
        return <path d="M25 65 C20 65, 15 60, 15 50 C15 45, 20 40, 30 40 C32 35, 38 30, 45 30 C50 30, 55 35, 57 40 C62 40, 67 45, 67 52 C67 60, 60 65, 50 65 Z M30 65 L30 75 M45 65 L45 75 M55 65 L55 75 M20 50 L20 75 M65 42 C70 40, 75 42, 78 48 C80 52, 78 56, 74 58" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 6: // Cup and Bread
        return <path d="M25 40 L35 40 M30 40 C30 60, 60 60, 60 40 M45 56 L45 75 M35 75 L55 75 M62 65 C68 58, 82 58, 88 65 C85 72, 65 72, 62 65 Z" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 7: // Dove (Holy Spirit)
        return <path d="M18 52 C30 44, 44 42, 58 48 C66 38, 82 36, 90 46 C82 48, 78 53, 76 59 C83 63, 80 73, 71 75 C68 66, 56 62, 46 63 C34 64, 24 60, 18 52 Z M58 48 L54 32 M54 32 L62 38 M54 32 L46 39" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 8: // Crown
        return <path d="M20 70 L24 36 L38 54 L50 30 L62 54 L76 36 L80 70 Z M20 72 L80 72 M20 80 L80 80 M38 54 L38 54 M50 30 L50 30" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 9: // Flame (fire / Pentecost)
        return <path d="M50 12 C40 34, 28 44, 34 62 C38 76, 46 84, 50 86 C54 84, 62 76, 66 62 C72 44, 60 34, 50 12 Z M50 52 C45 60, 47 72, 50 78 C53 72, 55 60, 50 52 Z" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 10: // Star of David
        return <path d="M50 14 L72 58 L28 58 Z M50 86 L28 42 L72 42 Z" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 11: // Candle / light
        return <path d="M44 46 L56 46 L56 82 L44 82 Z M38 82 L62 82 M50 46 C46 38, 50 28, 50 28 C50 28, 54 38, 50 46 Z M50 22 L50 28" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 12: // Lion (Leão de Judá)
        return <path d="M28 62 C22 62 16 56 18 48 C14 44 16 36 24 36 C24 28 32 22 40 24 C42 18 50 16 56 20 C62 18 68 22 66 30 C74 28 80 34 76 42 C82 44 82 52 74 54 C76 60 70 65 62 62 C58 66 46 66 42 62 Z M30 62 L28 76 M44 62 L44 76 M56 60 L58 76 M40 40 L42 43 M52 40 L54 43 M44 50 Q48 53 52 50 M76 42 C86 40 92 48 88 56 C85 62 78 60 76 54" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 13: // Candelabro (Menorá)
        return <path d="M50 85 L50 28 M50 60 L38 60 L38 28 M50 60 L62 60 L62 28 M50 68 L26 68 L26 28 M50 68 L74 68 L74 28 M50 76 L14 76 L14 28 M50 76 L86 76 L86 28 M35 85 L65 85 M40 91 L60 91 M50 28 C47 22 47 18 50 14 C53 18 53 22 50 28 M38 28 C36 24 36 22 38 19 C40 22 40 24 38 28 M62 28 C60 24 60 22 62 19 C64 22 64 24 62 28 M26 28 C24 24 24 22 26 19 C28 22 28 24 26 28 M74 28 C72 24 72 22 74 19 C76 22 76 24 74 28 M14 28 C12 24 12 22 14 19 C16 22 16 24 14 28 M86 28 C84 24 84 22 86 19 C88 22 88 24 86 28" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 14: // Templo de Salomão
        return <path d="M50 15 L15 40 L85 40 Z M15 40 L85 40 M20 40 L20 71 M30 40 L30 71 M40 40 L40 71 M60 40 L60 71 M70 40 L70 71 M80 40 L80 71 M25 71 L75 71 M20 78 L80 78 M15 85 L85 85 M45 71 L45 60 L55 60 L55 71" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      default:
        return null;
    }
  };

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
      {items.map((item) => (
        <div
          key={item.id}
          className="absolute"
          style={{
            left: `${item.left}%`,
            top: `${item.top}%`,
            width: `${item.size}px`,
            height: `${item.size}px`,
            color: item.color,
            opacity: 0,
            // Movimento de flutuação + ciclo de fade (aparecer/sumir) defasado
            animationName: `float-v${(item.id % 4) + 1}, biblical-fade`,
            animationDuration: `${item.duration}s, ${item.fadeDuration}s`,
            animationDelay: `${item.delay}s, ${item.fadeDelay}s`,
            animationTimingFunction: 'ease-in-out, ease-in-out',
            animationIterationCount: 'infinite, infinite',
            ['--peak' as any]: item.peak,
          }}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {renderSvgContent(item.type)}
          </svg>
        </div>
      ))}
    </div>
  );
}

const COMMON_CHURCHES = [
  'Assembléia de Deus',
  'Igreja Batista',
  'Igreja Presbiteriana',
  'Igreja do Evangelho Quadrangular',
  'Congregação Cristã no Brasil',
  'Igreja Adventista',
  'Igreja Mundial do Poder de Deus',
  'Igreja Universal do Reino de Deus',
  'Igreja Metodista',
];


// Lista (id + rótulo) em src/lib/servicosHome.ts — o agente de IA do WhatsApp
// oferece as mesmas opções. Aqui só o visual de cada uma.
const FAB_VISUAL: Record<ServicoHomeId, { icon: typeof LogIn; color: string }> = {
  membro_login: { icon: LogIn, color: 'bg-blue-600' },
  membership: { icon: Users, color: 'bg-amber-600' },
  visita_pastoral: { icon: MapPin, color: 'bg-emerald-600' },
  aconselhamento: { icon: HeartHandshake, color: 'bg-emerald-600' },
  pedido_oracao: { icon: Sparkles, color: 'bg-emerald-600' },
  emergencial: { icon: AlertCircle, color: 'bg-rose-600' },
  reconciliacao: { icon: HeartHandshake, color: 'bg-emerald-600' },
  familiar: { icon: Users, color: 'bg-emerald-600' },
  jovem: { icon: Sun, color: 'bg-emerald-600' },
  infantil: { icon: Moon, color: 'bg-emerald-600' },
  financeiro: { icon: DollarSign, color: 'bg-emerald-600' },
  ministerial: { icon: Briefcase, color: 'bg-emerald-600' },
  online: { icon: Laptop, color: 'bg-emerald-600' },
  presencial: { icon: MapPin, color: 'bg-emerald-600' },
  casamento: { icon: Heart, color: 'bg-emerald-600' },
  apresentacao_criancas: { icon: Baby, color: 'bg-emerald-600' },
};
const FAB_OPTIONS = SERVICOS_HOME.map(s => ({ id: s.id as string, label: s.label as string, ...FAB_VISUAL[s.id] }));

export function PublicHome() {
  /**
   * Tema salvo (compartilhado com a página pública do Peniel), lido já na
   * criação do estado. Ler num efeito não funcionava: o efeito que PERSISTE
   * rodava antes de o estado lido ser aplicado e regravava `isDark: true` por
   * cima — na prática o escuro voltava a cada recarga, por mais que a pessoa
   * escolhesse o claro. O SPA é client-only (`ssr: false`), então ler o
   * localStorage aqui não gera divergência de hidratação.
   */
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('mrm_theme_settings');
      return saved ? JSON.parse(saved).isDark !== false : true;
    } catch {
      return true;
    }
  });
  /**
   * Personalização da igreja (logo, textos, cores, cartões e serviços).
   * Começa no padrão — que é exatamente o conteúdo de hoje — e é substituída
   * quando a API responde: a home nunca aparece vazia nem pisca.
   */
  const [home, setHome] = useState<HomeConfigPayload>(DEFAULT_HOME_PAYLOAD);
  /** A configuração da igreja já chegou? Antes disso a grade de apps fica invisível:
   *  com os cards padrão, um card oculto pela igreja aparecia e sumia (ex.: Culto ao vivo). */
  const [homeCarregada, setHomeCarregada] = useState(false);

  /**
   * Se a pessoa já escolheu claro/escuro alguma vez. Precisa ser lido ANTES do
   * efeito que persiste o tema rodar — depois dele a chave sempre existe e o
   * tema padrão da igreja nunca seria aplicado.
   */
  const [tinhaPreferenciaDeTema] = useState(() => {
    if (typeof window === 'undefined') return true;
    try { return !!localStorage.getItem('mrm_theme_settings'); } catch { return true; }
  });

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        // `no-store` também aqui: o cache do próprio navegador guardava a
        // resposta anterior e a home continuava mostrando a configuração
        // antiga mesmo depois de a igreja salvar.
        const res = await fetch(`${apiBase}/public/home-config`, { cache: 'no-store' });
        if (!res.ok) return;
        const payload = mergeHomePayload(await res.json());
        if (!vivo) return;
        setHome(payload);
        // Tema inicial escolhido pela igreja só vale para quem ainda não
        // clicou no sol/lua — a preferência da pessoa vence sempre.
        if (!tinhaPreferenciaDeTema) setIsDark(payload.config.defaultDark);
      } catch { /* sem configuração, segue com o padrão */ }
      finally { if (vivo) setHomeCarregada(true); }
    })();
    return () => { vivo = false; };
  }, [tinhaPreferenciaDeTema]);

  const cfg = home.config;
  const temas = useTemasComemorativos();
  const sede = home.sede;
  /**
   * A home sempre abre no modo clássico (a tela de antes). O joystick liga o
   * ciclo animado; o botão "Modo clássico" volta. Não fica guardado: cada
   * visita começa no clássico.
   */
  const [modoAnimado, setModoAnimado] = useState(false);
  // Peniel agora fica no menu do topo (NavPublica); o card sai do meio da home.
  const cardsVisiveis = home.cards.filter(card => card.visible && card.action !== 'peniel');

  /** "Sou Visitante" → WhatsApp da recepção, com a mesma mensagem do QR code. */
  const whatsVisitante = cfg.services.visitorWhatsapp;
  const pixChave = cfg.services.pixKey;
  const abrirWhatsVisitante = () =>
    window.open(linkWhatsRecepcao(whatsVisitante, RECEPCAO_PADRAO.mensagem), '_blank', 'noopener');
  const abrirPix = () => { setPixCopiado(false); setShowPix(true); };
  const copiarPix = async () => {
    try {
      await navigator.clipboard.writeText(pixChave);
      setPixCopiado(true);
      toast.success('Chave PIX copiada');
    } catch {
      toast.error('Não foi possível copiar — selecione a chave e copie manualmente.');
    }
  };

  const [showMembroLogin, setShowMembroLogin] = useState(false);
  const [showPenielModal, setShowPenielModal] = useState(false);
  // Atalhos configurados em Sistema → Home Pública → Serviços (vazio = não aparece)
  const [showPix, setShowPix] = useState(false);
  const [pixCopiado, setPixCopiado] = useState(false);
  const [eventosMenu, setEventosMenu] = useState(false);
  /** App aberto na grade da home (expande num cartão com a descrição e a ação). */
  const [appAberto, setAppAberto] = useState<{ card: HomeCard | 'ciclo'; instalar?: () => void } | null>(null);
  const [showVerseModal, setShowVerseModal] = useState(false);
  // Círculo que se expande a partir do ponto clicado até cobrir a tela,
  // antes de ir para /gf. A navegação só dispara ao fim da animação.
  const [gfSliding, setGfSliding] = useState(false);
  const [gfOrigin, setGfOrigin] = useState({ x: 0, y: 0 });
  const [showContabilidade, setShowContabilidade] = useState(false);
  // 7 toques seguidos no gatilho invisivel do cabecalho abrem a contabilidade.
  // Se demorar mais de 2 s entre um toque e outro, a contagem recomeca.
  const contabilidadeToques = useRef(0);
  const contabilidadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function registrarToqueContabilidade() {
    if (contabilidadeTimer.current) clearTimeout(contabilidadeTimer.current);
    contabilidadeToques.current += 1;

    if (contabilidadeToques.current >= 7) {
      contabilidadeToques.current = 0;
      setShowContabilidade(true);
      return;
    }

    contabilidadeTimer.current = setTimeout(() => { contabilidadeToques.current = 0; }, 2000);
  }
  const [showFabModal, setShowFabModal] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [activeForm, setActiveForm] = useState<'options' | 'pastoral' | 'membership' | 'otp' | 'scheduler' | 'success' | 'duplicate'>('options');
  const [otpFlow, setOtpFlow] = useState<'pastoral' | 'membership'>('pastoral');
  
  // Form States
  const [visitorName, setVisitorName] = useState('');
  const [phone, setPhone] = useState('');
  const [attendanceType, setAttendanceType] = useState('visita_pastoral');
  const [notes, setNotes] = useState('');
  
  // Membership Form States
  const [isMarried, setIsMarried] = useState(false);
  const [selectedPastChurches, setSelectedPastChurches] = useState<string[]>([]);
  const [afroBackgrounds, setAfroBackgrounds] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState('');
  
  // OTP challenge state
  const [otpToken, setOtpToken] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [loadingOtp, setLoadingOtp] = useState(false);
  const [formError, setFormError] = useState('');
  const [successInfo, setSuccessInfo] = useState<{ date?: string; position?: number }>({});
  // pedido igual já vivo no pipeline — vira aviso, não erro (o dado é válido,
  // só não faz sentido abrir um segundo card para o mesmo assunto)
  const [duplicateInfo, setDuplicateInfo] = useState<{ message: string; stage: string } | null>(null);
  // campo escolhido pela pessoa — decide para qual igreja SEDE o pedido vai
  const [campos, setCampos] = useState<Array<{ id: string; name: string }>>([]);
  const [campoId, setCampoId] = useState('');

  // ── "Quero ser Membro": dados básicos (agenda a entrevista e a ficha vem
  //    depois pelo WhatsApp) ou ficha completa preenchida aqui mesmo.
  const [membershipTab, setMembershipTab] = useState<'basico' | 'ficha'>('basico');
  const [ficha, setFicha] = useState<FichaCompleta>(EMPTY_FICHA);
  const [igrejas, setIgrejas] = useState<IgrejaPublica[]>([]);
  const [carregandoIgrejas, setCarregandoIgrejas] = useState(false);
  // igreja escolhida na ficha completa — é para ela que a adesão vai, sem
  // depender do campo (a lista pública traz todas as igrejas ativas)
  const [churchId, setChurchId] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState('');
  const fotoPreviewRef = useRef('');

  const fichaAtiva = otpFlow === 'membership' && membershipTab === 'ficha';

  const setFichaCampo = <K extends keyof FichaCompleta>(k: K, v: FichaCompleta[K]) =>
    setFicha(f => ({ ...f, [k]: v }));
  const patchFicha = (p: Partial<FichaCompleta>) => setFicha(f => ({ ...f, ...p }));

  const escolherFoto = (file: File) => {
    if (fotoPreviewRef.current) URL.revokeObjectURL(fotoPreviewRef.current);
    const url = URL.createObjectURL(file);
    fotoPreviewRef.current = url;
    setFotoFile(file);
    setFotoPreview(url);
  };

  const removerFoto = () => {
    if (fotoPreviewRef.current) URL.revokeObjectURL(fotoPreviewRef.current);
    fotoPreviewRef.current = '';
    setFotoFile(null);
    setFotoPreview('');
  };

  // libera a URL local do preview ao sair da tela
  useEffect(() => () => { if (fotoPreviewRef.current) URL.revokeObjectURL(fotoPreviewRef.current); }, []);

  // a lista de igrejas só é buscada quando a aba da ficha é aberta
  useEffect(() => {
    if (activeForm !== 'membership' || membershipTab !== 'ficha' || igrejas.length) return;
    (async () => {
      setCarregandoIgrejas(true);
      try {
        const res = await fetch(`${apiBase}/public/churches`);
        if (!res.ok) return;
        const data = await res.json();
        setIgrejas(Array.isArray(data) ? data : []);
      } catch { /* sem lista, a pessoa usa a aba de dados básicos */ }
      finally { setCarregandoIgrejas(false); }
    })();
  }, [activeForm, membershipTab, igrejas.length]);

  useEffect(() => {
    // os dois formulários mostram o select de campo — carregar só no de
    // membresia deixava o do atendimento pastoral com a lista vazia
    if ((activeForm !== 'membership' && activeForm !== 'pastoral') || campos.length) return;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/campos/public`);
        if (!res.ok) return;
        const data = await res.json();
        setCampos(Array.isArray(data) ? data : []);
      } catch { /* sem lista, o pedido cai na sede padrão */ }
    })();
  }, [activeForm, campos.length]);

  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Persiste o tema escolhido para que outras páginas públicas (Peniel) o sigam
  useEffect(() => {
    try {
      localStorage.setItem("mrm_theme_settings", JSON.stringify({ isDark }));
    } catch { /* ignore */ }
  }, [isDark]);

  /**
   * A classe `.dark` do <html> é do app da secretaria (localStorage
   * `mrm_theme`), e ficava ligada aqui mesmo com a home no claro. Como o
   * globals.css tem regras `.dark .text-slate-800 { color: #f8fafc !important }`
   * — mas nenhuma equivalente para `bg-white/90` —, os rótulos do menu de
   * serviços viravam texto branco sobre pílula branca no celular.
   *
   * A home passa a mandar na classe enquanto está na tela, e devolve o estado
   * anterior ao sair, como as outras páginas públicas já fazem.
   */
  useEffect(() => {
    const root = document.documentElement;
    const anterior = root.classList.contains('dark');
    root.classList.toggle('dark', isDark);
    return () => { root.classList.toggle('dark', anterior); };
  }, [isDark]);

  const bg        = isDark ? cfg.bgDark : cfg.bgLight;
  const accent    = cfg.accentColor;
  const textPrimary = isDark ? 'text-white' : 'text-gray-900';
  const textSub   = isDark ? 'text-slate-400' : 'text-gray-500';
  const textMuted = isDark ? 'text-slate-500' : 'text-gray-400';
  const border    = isDark ? 'border-slate-600' : 'border-gray-300';
  const iconColor = isDark ? 'text-slate-200' : 'text-gray-600';
  const avatarCls = isDark
    ? 'bg-slate-800 border border-slate-700 hover:bg-slate-700'
    : 'bg-white border border-gray-200 hover:bg-gray-50';

  const modalBg = isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200';

  // Available dates for scheduler (next 15 days, excluding sundays)
  const getAvailableDates = () => {
    const dates = [];
    const today = new Date();
    for (let i = 1; i <= 20; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      if (d.getDay() !== 0) { // Exclude Sundays
        dates.push(d);
      }
    }
    return dates;
  };

  const handleSendOtp = async () => {
    if (fichaAtiva) {
      // Na ficha completa a igreja substitui o campo: a pessoa escolhe direto
      // onde quer se membrar, e o pedido vai para lá.
      if (!phone.trim()) {
        setFormError('Informe o WhatsApp — é por ele que confirmamos seu pedido.');
        return;
      }
      const faltando = faltandoNaFicha(ficha, churchId);
      if (faltando.length) {
        setFormError(`Preencha: ${faltando.join(', ')}.`);
        return;
      }
      if (!cpfValido(ficha.cpf)) {
        setFormError('CPF inválido. Confira os números — é com ele que você acessa o Portal do Membro.');
        return;
      }
    } else {
      if (!visitorName.trim() || !phone.trim()) {
        setFormError('Por favor, preencha o seu nome e telefone.');
        return;
      }
      // sem o campo o pedido cairia na sede padrão, provavelmente a errada.
      // Só exige quando a lista carregou — se `/campos/public` falhar, é melhor
      // aceitar o pedido na sede padrão do que travar a pessoa na tela.
      if (campos.length > 0 && !campoId) {
        setFormError('Escolha o campo para sabermos qual igreja vai te atender.');
        return;
      }
    }
    // DDD + número: o código do WhatsApp é enviado para este número, e um
    // telefone incompleto só voltaria como erro do servidor depois da espera
    if (digitos(phone).length < 10) {
      setFormError('WhatsApp incompleto — informe DDD e número, ex.: (19) 99999-9999.');
      return;
    }
    setFormError('');
    setLoadingOtp(true);
    try {
      const res = await fetch(`${apiBase}/public/pastoral/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar OTP');
      setOtpToken(data.otp_token);
      setOtpError('');
      setOtpCode('');
      setActiveForm('otp');
    } catch (e: any) {
      setFormError(e.message || 'Erro ao iniciar verificação.');
    } finally {
      setLoadingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length < 6) {
      setOtpError('O código deve conter 6 dígitos.');
      return;
    }
    setOtpError('');
    setLoadingOtp(true);
    try {
      if (otpFlow === 'pastoral') {
        const res = await fetch(`${apiBase}/public/pastoral/create-attendance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: visitorName,
            phone,
            type: attendanceType,
            notes,
            campoId: campoId || undefined,
            otp_token: otpToken,
            code: otpCode,
          }),
        });
        const data = await res.json();
        if (res.status === 409 && data.duplicate) {
          setDuplicateInfo({ message: data.error, stage: data.stage });
          setActiveForm('duplicate');
          return;
        }
        if (!res.ok) throw new Error(data.error || 'Erro ao criar atendimento');

        setSuccessInfo({});
        setActiveForm('success');
      } else {
        // Go to calendar scheduler
        setActiveForm('scheduler');
      }
    } catch (e: any) {
      setOtpError(e.message || 'Código incorreto ou inválido.');
    } finally {
      setLoadingOtp(false);
    }
  };

  const handleConfirmSchedule = async (dateStr: string) => {
    setLoadingOtp(true);
    try {
      const pastChurchesStr = selectedPastChurches.join(', ');
      // O WhatsApp verificado é sempre o telefone do pedido; na ficha ele também
      // preenche o campo de contato quando a pessoa não informou outro.
      const formData = fichaAtiva ? { ...ficha, phone: ficha.phone || phone } : undefined;
      const nomeCompleto = fichaAtiva
        ? `${ficha.firstName} ${ficha.lastName}`.trim()
        : visitorName;

      const res = await fetch(`${apiBase}/public/pastoral/create-membership-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nomeCompleto,
          whatsapp: phone,
          isMarried: fichaAtiva ? ficha.maritalStatus === 'married' : isMarried,
          pastChurches: fichaAtiva ? ficha.pastChurch : pastChurchesStr,
          afroBackground: fichaAtiva ? false : afroBackgrounds.length > 0,
          scheduledDate: dateStr,
          campoId: fichaAtiva ? undefined : campoId || undefined,
          churchId: fichaAtiva ? churchId : undefined,
          formData,
          otp_token: otpToken,
          code: otpCode,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.duplicate) {
        setDuplicateInfo({ message: data.error, stage: data.stage });
        setActiveForm('duplicate');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Erro ao agendar');

      // A foto sobe depois do pedido criado: é o token da ficha que autoriza o
      // upload. Falha aqui não invalida a adesão — a pessoa reenvia a foto pelo
      // link da ficha que recebe no WhatsApp.
      if (fichaAtiva && fotoFile && data.formToken) {
        try {
          const fd = new FormData();
          fd.append('file', fotoFile);
          const up = await fetch(`${apiBase}/public/membership-form/${data.formToken}/photo`, {
            method: 'POST',
            body: fd,
          });
          const dataUp = await up.json().catch(() => ({}));
          if (up.ok && dataUp.url) {
            await fetch(`${apiBase}/public/membership-form/${data.formToken}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ formData: { ...formData, photoUrl: dataUp.url }, documents: [] }),
            });
          } else {
            toast.error('Não conseguimos enviar sua foto — use o link da ficha no WhatsApp.');
          }
        } catch {
          toast.error('Não conseguimos enviar sua foto — use o link da ficha no WhatsApp.');
        }
      }

      setSuccessInfo({
        date: new Date(dateStr + 'T12:00:00').toLocaleDateString('pt-BR'),
        position: data.position,
      });
      setActiveForm('success');
    } catch (e: any) {
      toast.error(e.message || 'Erro ao realizar agendamento.');
    } finally {
      setLoadingOtp(false);
    }
  };

  // ── Cartões da home ───────────────────────────────────────────────────────
  // Cada card da tela é uma linha de `home_cards`: título, destino e ordem vêm
  // de Sistema → Home Pública. O desenho é o da home nova (CardDoCiclo).

  /** "linha 1\nlinha 2" → linha 1<br />linha 2 */
  const comQuebras = (texto: string) =>
    texto.split('\n').map((linha, i) => (
      <span key={i}>{i > 0 && <br />}{linha}</span>
    ));

  /** Programação da sede agrupada por dia, na ordem cadastrada. */
  const agendaPorDia = (dados: HomeSede) => {
    const dias: { dia: string; itens: string[] }[] = [];
    for (const linha of dados.schedules) {
      const existente = dias.find(d => d.dia === linha.dayOfWeek);
      const item = [linha.time, linha.name].filter(Boolean).join(' ');
      if (existente) existente.itens.push(item);
      else dias.push({ dia: linha.dayOfWeek, itens: [item] });
    }
    return dias;
  };

  // ── Home clássica (a de antes da animação) ──────────────────────────────

  /** Joystick grande, ao lado do "Sou Membro": liga o ciclo da fé animado. */
  const joystick = (
    <button
      key="__joystick"
      type="button"
      onClick={() => setModoAnimado(true)}
      aria-label="Ver o ciclo da fé animado"
      className="home-card flex items-center gap-4 group text-left"
    >
      <span
        className="flex-shrink-0 w-16 h-16 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
        style={{ background: accent, color: '#071C30', boxShadow: `0 0 24px ${accent}80` }}
      >
        <Gamepad2 className="w-8 h-8" />
      </span>
      <span className="flex flex-col justify-center min-h-[3.5rem]">
        <span className={`text-lg font-bold mb-1 ${textPrimary}`}>Ciclo da fé</span>
        <span className={`text-xs leading-relaxed ${textSub}`}>Veja a jornada animada,<br />do evangelho à multiplicação.</span>
      </span>
    </button>
  );
  const corpoDoCartao = (card: HomeCard) => {
    if (card.action === 'maps') {
      return (
        <p className={`text-xs leading-relaxed ${textSub}`}>
          {sede.address}
          {sede.phone && <><br />Telefone/WhatsApp: {sede.phone}</>}
        </p>
      );
    }

    if (card.action === 'agenda') {
      return (
        <div className={`text-xs leading-relaxed space-y-0.5 ${textSub}`}>
          {agendaPorDia(sede).map(({ dia, itens }) => (
            <p key={dia}>
              <strong className={textPrimary}>{dia}:</strong> {itens.join(' · ')}
            </p>
          ))}
        </div>
      );
    }

    if (!card.subtitle) return null;

    return (
      <p className={`text-xs leading-relaxed ${card.liveDot ? 'flex items-center gap-2' : ''} ${textSub}`}>
        {comQuebras(card.subtitle)}
        {card.liveDot && <span className="w-2.5 h-2.5 rounded-full bg-[#00b894] animate-pulse" />}
      </p>
    );
  };

  const renderCard = (card: HomeCard) => {
    // O convite de instalar o app tem lógica própria (some se já instalado ou
    // se o navegador não sabe instalar) e é padrão da plataforma.
    if (card.action === 'pwa') return <InstallAppCard key={card.key} isDark={isDark} />;

    const Icone = resolveHomeIcon(card.icon);
    const destacado = !!card.iconColor;

    const anel = (
      <div
        className={`home-card-ring flex-shrink-0 w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
          destacado ? 'border-2' : `border ${border}`
        } ${card.pulse ? 'animate-pulse' : ''}`}
        style={destacado ? {
          borderColor: card.iconColor as string,
          background: `${card.iconColor}1f`,
          ...(card.pulse ? { boxShadow: `0 0 16px ${card.iconColor}73` } : {}),
        } : undefined}
      >
        <Icone
          className={`home-card-icon w-6 h-6 transition-colors ${destacado ? '' : iconColor}`}
          style={destacado ? { color: card.iconColor as string } : undefined}
        />
      </div>
    );

    const conteudo = (
      <>
        {anel}
        <div className="flex flex-col justify-center min-h-[3.5rem]">
          <h3 className={`text-lg font-bold mb-1 ${textPrimary}`}>{card.title}</h3>
          {corpoDoCartao(card)}
        </div>
      </>
    );

    const classe = `home-card flex items-start gap-4 group hover:opacity-80 transition-opacity text-left${
      card.fullWidth ? ' lg:col-span-2' : ''
    }`;
    // Cor de hover vira variável CSS: classe Tailwind dinâmica não existe em
    // build time, e a cor vem do banco.
    const estilo = card.hoverColor ? ({ ['--hv' as any]: card.hoverColor }) : undefined;

    if (card.action === 'link' || card.action === 'maps') {
      const href = card.action === 'maps' ? mapsUrlFor(sede) : resolveCardUrl(card, sede);
      // Link sem destino (rede social ainda não cadastrada em Informações da
      // Igreja) não vira um <a> quebrado — vira um bloco sem clique.
      if (!href) return <div key={card.key} className={classe} style={estilo}>{conteudo}</div>;
      return (
        <a key={card.key} href={href} target="_blank" rel="noopener noreferrer" className={classe} style={estilo}>
          {conteudo}
        </a>
      );
    }

    if (card.action === 'agenda') {
      return <div key={card.key} className={classe} style={estilo}>{conteudo}</div>;
    }

    const aoClicar = (e: React.MouseEvent) => {
      if (card.action === 'membro') return setShowMembroLogin(true);
      if (card.action === 'peniel') return setShowPenielModal(true);
      if (card.action === 'verse') return setShowVerseModal(true);
      if (card.action === 'gf') {
        // A navegação só acontece quando o círculo termina de cobrir a tela.
        setGfOrigin({ x: e.clientX, y: e.clientY });
        setGfSliding(true);
      }
    };

    return (
      <button key={card.key} onClick={aoClicar} className={classe} style={estilo}>
        {conteudo}
      </button>
    );
  };

  /** Clique dos cards que abrem algo dentro da home (membro, Peniel, versículo, GF). */
  const aoClicarCard = (card: HomeCard) => (e: React.MouseEvent) => {
    if (card.action === 'membro') return setShowMembroLogin(true);
    if (card.action === 'peniel') return setShowPenielModal(true);
    if (card.action === 'verse') return setShowVerseModal(true);
    if (card.action === 'gf') {
      // A navegação só acontece quando o círculo termina de cobrir a tela.
      setGfOrigin({ x: e.clientX, y: e.clientY });
      setGfSliding(true);
    }
  };

  /** Descrição curta do card na home nova: uma ou duas linhas (a agenda inteira). */
  const descricaoCurta = (card: HomeCard): string | null => {
    if (card.action === 'maps') return sede.address || null;
    if (card.action === 'agenda') {
      const linhas = agendaPorDia(sede).map(({ dia, itens }) => `${dia}: ${itens.join(' · ')}`);
      return linhas.join(' — ') || null;
    }
    return card.subtitle ? card.subtitle.split('\n').join(' ') : null;
  };

  /**
   * Card da home nova (número, título, descrição e seta). Mesmos destinos e
   * ações do card antigo — só muda o desenho.
   */
  const renderCardCiclo = (card: HomeCard, i: number) => {
    const visual = (titulo: string, descricao: string | null) => (
      <CardDoCiclo
        numero={String(i + 1).padStart(2, '0')}
        titulo={titulo}
        descricao={descricao}
        destaque={i === 0}
        isDark={isDark}
        accent={accent}
        extra={card.liveDot ? <span className="w-2 h-2 rounded-full bg-[#00b894] animate-pulse" /> : undefined}
      />
    );
    const classe = 'group block w-full h-full text-left';

    if (card.action === 'pwa') {
      return (
        <InstallAppCard
          key={card.key}
          isDark={isDark}
          botao={(instalar) => (
            <button type="button" onClick={instalar} className={classe} data-card-acao data-card-pwa>
              {visual('Instalar o app', 'Adicione à tela de início e abra direto, sem navegador.')}
            </button>
          )}
        />
      );
    }
    if (card.action === 'link' || card.action === 'maps') {
      const href = card.action === 'maps' ? mapsUrlFor(sede) : resolveCardUrl(card, sede);
      if (!href) return <div key={card.key} className={classe}>{visual(card.title, descricaoCurta(card))}</div>;
      return (
        <a key={card.key} href={href} target="_blank" rel="noopener noreferrer" className={classe} data-card-acao>
          {visual(card.title, descricaoCurta(card))}
        </a>
      );
    }
    if (card.action === 'agenda') {
      return <div key={card.key} className={classe}>{visual(card.title, descricaoCurta(card))}</div>;
    }
    return (
      <button key={card.key} type="button" onClick={aoClicarCard(card)} className={classe} data-card-acao>
        {visual(card.title, descricaoCurta(card))}
      </button>
    );
  };

  // ── Grade de apps (home clássica) ─────────────────────────────────────────
  // Cada card vira um ícone quadrado de "app" com o nome embaixo; tocar expande
  // (mesmo layoutId do motion) num cartão com o que ele significa e a ação.

  /** Rótulo do botão principal do cartão expandido. */
  const rotuloAcao = (card: HomeCard): string | null => {
    switch (card.action) {
      case 'membro': return 'Entrar na área do membro';
      case 'gf': return 'Encontrar um GF';
      case 'maps': return 'Ver no mapa';
      case 'verse': return 'Ler o versículo';
      case 'pwa': return 'Instalar o app';
      case 'link': return 'Abrir';
      default: return null;
    }
  };

  const executarApp = (card: HomeCard, e: React.MouseEvent, instalar?: () => void) => {
    setAppAberto(null);
    if (card.action === 'pwa') return instalar?.();
    if (card.action === 'link' || card.action === 'maps') {
      const href = card.action === 'maps' ? mapsUrlFor(sede) : resolveCardUrl(card, sede);
      if (href) window.open(href, '_blank', 'noopener');
      return;
    }
    aoClicarCard(card)(e);
  };

  const tileApp = (key: string, Icone: React.ElementType, cor: string | null, titulo: string, onClick: () => void, extra?: React.ReactNode) => (
    <button key={key} type="button" onClick={onClick} className="group flex flex-col items-center gap-2 text-center focus:outline-none" data-card-acao>
      <motion.span
        layoutId={`app-${key}`}
        className={`relative w-[68px] h-[68px] md:w-[76px] md:h-[76px] rounded-[22px] flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95 ${cor ? '' : isDark ? 'bg-white/[0.06] ring-1 ring-white/10' : 'bg-black/[0.04] ring-1 ring-black/5'}`}
        style={cor ? { background: `linear-gradient(145deg, ${cor}33, ${cor}14)`, boxShadow: `inset 0 0 0 1px ${cor}55, 0 10px 30px -14px ${cor}` } : undefined}
      >
        <Icone className="w-7 h-7 md:w-8 md:h-8" style={{ color: cor || (isDark ? '#e2e8f0' : '#334155') }} />
        {extra}
      </motion.span>
      <span className={`text-[11px] md:text-xs font-semibold leading-tight line-clamp-2 max-w-[84px] ${textPrimary}`}>{titulo}</span>
    </button>
  );

  const gradeDeApps = (
    <div className={`grid grid-cols-3 sm:grid-cols-4 gap-x-4 gap-y-7 md:gap-x-8 md:gap-y-9 place-items-center transition-opacity duration-500 ${homeCarregada ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {cardsVisiveis.flatMap((card, i) => {
        const tituloCurto = card.title.split(/\s+e\s+|\n/)[0];
        const Icone = resolveHomeIcon(card.icon);
        const vivo = card.liveDot ? <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#00b894] animate-pulse ring-2 ring-black/40" /> : undefined;
        const tile = card.action === 'pwa'
          ? <InstallAppCard key={card.key} isDark={isDark} botao={(instalar) => tileApp(card.key, Download, card.iconColor || '#38bdf8', 'Instalar o app', () => setAppAberto({ card, instalar }))} />
          : tileApp(card.key, Icone, card.iconColor, tituloCurto, () => setAppAberto({ card }), vivo);
        if (i !== 0) return [tile];
        const extras = [tile, tileApp('__ciclo', Gamepad2, accent, 'Ciclo da fé', () => setAppAberto({ card: 'ciclo' }))];
        const cadastroDisponivel = cfg.services.enabled && !cfg.services.hidden.includes('membership');
        if (whatsVisitante) {
          // Ordem pedida pelo dono: Sou Membro · Sou Visitante (WhatsApp) ·
          // Quero ser Membro (o cadastro) · Ofertas e Dízimos · Ciclo da fé
          const novos = [tileApp('__sou_visitante', MessageCircle, '#8b5cf6', 'Sou Visitante', abrirWhatsVisitante)];
          if (cadastroDisponivel) novos.push(
            <button key="__quero_ser_membro" type="button" onClick={() => escolherServico('membership')} className="group flex flex-col items-center gap-2 text-center focus:outline-none" data-card-acao>
              <span
                className="relative w-[68px] h-[68px] md:w-[76px] md:h-[76px] rounded-[22px] flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95"
                style={{ background: 'linear-gradient(145deg, #3b82f633, #3b82f614)', boxShadow: 'inset 0 0 0 1px #3b82f655, 0 10px 30px -14px #3b82f6' }}
              >
                <UserPlus className="w-7 h-7 md:w-8 md:h-8" style={{ color: '#3b82f6' }} />
              </span>
              <span className={`text-[11px] md:text-xs font-semibold leading-tight line-clamp-2 max-w-[84px] ${textPrimary}`}>
                Quero ser Membro
              </span>
            </button>
          );
          if (pixChave) novos.push(tileApp('__ofertas', HandCoins, '#f59e0b', 'Ofertas e Dízimos', abrirPix));
          extras.splice(1, 0, ...novos);
          return extras;
        }
        if (pixChave) extras.splice(1, 0, tileApp('__ofertas', HandCoins, '#f59e0b', 'Ofertas e Dízimos', abrirPix));
        // "Sou Visitante": o mesmo cadastro da opção "Quero ser Membro" do atendimento. Some se
        // a igreja ocultou esse serviço em Sistema → Home Pública.
        if (cadastroDisponivel) {
          // Logo depois de "Sou Membro", antes do Ciclo da fé (pedido do dono).
          extras.splice(1, 0,
            <button key="__sou_visitante" type="button" onClick={() => escolherServico('membership')} className="group flex flex-col items-center gap-2 text-center focus:outline-none" data-card-acao>
              <span
                className="relative w-[68px] h-[68px] md:w-[76px] md:h-[76px] rounded-[22px] flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95"
                style={{ background: 'linear-gradient(145deg, #8b5cf633, #8b5cf614)', boxShadow: 'inset 0 0 0 1px #8b5cf655, 0 10px 30px -14px #8b5cf6' }}
              >
                <UserPlus className="w-7 h-7 md:w-8 md:h-8" style={{ color: '#8b5cf6' }} />
              </span>
              <span className={`text-[11px] md:text-xs font-semibold leading-tight line-clamp-2 max-w-[84px] ${textPrimary}`}>
                Sou Visitante
              </span>
            </button>
          );
        }
        return extras;
      })}
    </div>
  );

  const appExpandido = (
    <AnimatePresence>
      {appAberto && (() => {
        const ciclo = appAberto.card === 'ciclo';
        const card = ciclo ? null : (appAberto.card as HomeCard);
        const key = ciclo ? '__ciclo' : card!.key;
        const Icone = ciclo ? Gamepad2 : card!.action === 'pwa' ? Download : resolveHomeIcon(card!.icon);
        const cor = ciclo ? accent : card!.iconColor || (card!.action === 'pwa' ? '#38bdf8' : accent);
        const titulo = ciclo ? 'Ciclo da fé' : card!.action === 'pwa' ? 'Instalar o app' : card!.title;
        const acao = ciclo ? 'Ver a jornada animada' : rotuloAcao(card!);
        return (
          <motion.div key="app-aberto" className="fixed inset-0 z-[60] flex items-center justify-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={() => setAppAberto(null)} />
            <motion.div
              layoutId={`app-${key}`}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className={`relative w-full max-w-sm rounded-[32px] p-7 overflow-hidden ${isDark ? 'bg-[#141414] ring-1 ring-white/10' : 'bg-white ring-1 ring-black/5'}`}
              style={{ boxShadow: `0 30px 80px -20px ${cor}66` }}
            >
              <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl opacity-40" style={{ background: cor }} />
              <button onClick={() => setAppAberto(null)} aria-label="Fechar" className={`absolute top-4 right-4 z-20 w-9 h-9 rounded-full flex items-center justify-center ${isDark ? 'bg-white/10 text-white' : 'bg-black/5 text-slate-700'}`}><X className="w-4 h-4" /></button>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="relative space-y-4">
                <span className="w-16 h-16 rounded-[20px] flex items-center justify-center" style={{ background: `linear-gradient(145deg, ${cor}40, ${cor}14)`, boxShadow: `inset 0 0 0 1px ${cor}66` }}>
                  <Icone className="w-8 h-8" style={{ color: cor }} />
                </span>
                <h3 className={`text-2xl font-extrabold tracking-tight ${textPrimary}`}>{titulo}</h3>
                <div className="text-sm">
                  {ciclo
                    ? <p className={`text-xs leading-relaxed ${textSub}`}>Veja a jornada animada, do evangelho à multiplicação.</p>
                    : card!.action === 'pwa'
                      ? <p className={`text-xs leading-relaxed ${textSub}`}>Adicione à tela de início e abra direto, sem navegador.</p>
                      : corpoDoCartao(card!)}
                </div>
                {acao && (
                  <button type="button"
                    onClick={(e) => (ciclo ? (setAppAberto(null), setModoAnimado(true)) : executarApp(card!, e, appAberto.instalar))}
                    className="w-full py-3.5 rounded-full font-bold text-sm text-black hover:brightness-110 transition"
                    style={{ background: cor }}>
                    {acao}
                  </button>
                )}
              </motion.div>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );

  // Opções do atendimento da secretaria, filtradas e renomeadas pela igreja.
  const fabOptions = FAB_OPTIONS
    .filter(opt => !cfg.services.hidden.includes(opt.id))
    .map(opt => ({ ...opt, label: cfg.services.labels[opt.id] || opt.label }));

  // ── Home no celular (< 768 px, modo clássico) ─────────────────────────────
  // Estrutura do guia adcampinas-mobile-first (Main): header fixo, cartão da
  // missão, Sou Membro / Sou Visitante em destaque, Rádio em largura total,
  // demais atalhos em cartões neutros e tab bar embaixo. Cores: as do tema da
  // home (escuro refinado). Só apresentação — cada toque chama a MESMA função
  // que a home já usava; nenhuma regra nova.
  const cardMembro = cardsVisiveis.find(c => c.action === 'membro') || null;
  const cardRadio = cardsVisiveis.find(c => c.liveDot) || null;
  const cardsNeutros = cardsVisiveis.filter(c => c !== cardMembro && c !== cardRadio);
  const visitanteDisponivel = cfg.services.enabled && !cfg.services.hidden.includes('membership');
  const rotuloVisitante = cfg.services.labels['membership'] || 'Sou Visitante';

  /** Mesmo caminho da opção "Quero ser Membro" do botão de atendimento. */
  const abrirCadastroVisitante = () => {
    setFabOpen(false);
    setVisitorName('');
    setPhone('');
    setNotes('');
    setSelectedPastChurches([]);
    setAfroBackgrounds([]);
    setFormError('');
    setMembershipTab('basico');
    setFicha(EMPTY_FICHA);
    setChurchId('');
    removerFoto();
    setOtpFlow('membership');
    setActiveForm('membership');
    setShowFabModal(true);
  };

  const superficie = isDark ? 'bg-white/[0.06] ring-1 ring-white/10' : 'bg-black/[0.04] ring-1 ring-black/5';
  const quadradoIcone = isDark ? 'bg-white/10' : 'bg-white';
  const corIcone = isDark ? '#e2e8f0' : '#334155';

  const cartaoNeutro = (key: string, Icone: React.ElementType, titulo: string, sub: string | null, onClick: () => void, cor?: string | null) => (
    <button key={key} type="button" onClick={onClick} data-card-acao
      className={`flex min-h-[104px] flex-col items-start gap-3 rounded-[22px] p-4 text-left transition active:scale-[.98] ${superficie}`}>
      <span className={`grid h-[42px] w-[42px] place-items-center rounded-[14px] ${quadradoIcone}`}>
        <Icone className="h-5 w-5" strokeWidth={1.8} style={{ color: cor || corIcone }} />
      </span>
      <span className="min-w-0">
        <span className={`block text-[15px] font-extrabold leading-tight ${textPrimary}`}>{titulo}</span>
        {sub && <span className={`mt-0.5 block text-[12px] leading-snug line-clamp-2 ${textSub}`}>{sub}</span>}
      </span>
    </button>
  );

  const cartaoDestaque = (key: string, Icone: React.ElementType, titulo: string, sub: string, cor: string, onClick: () => void) => (
    <button key={key} type="button" onClick={onClick} data-card-acao
      className="flex min-h-[112px] flex-col items-start justify-between gap-3 rounded-[22px] p-4 text-left text-white transition active:scale-[.98]"
      style={{ background: `linear-gradient(145deg, ${cor}, ${cor}cc)`, boxShadow: `0 14px 30px -14px ${cor}` }}>
      <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px]" style={{ background: 'rgba(255,255,255,.18)' }}>
        <Icone className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span>
        <span className="block text-[16px] font-extrabold leading-tight">{titulo}</span>
        <span className="mt-0.5 block text-[12px] text-white/80">{sub}</span>
      </span>
    </button>
  );

  /** Nome do dia como a pessoa lê (o cadastro grava "Terca", "Sabado"). */
  const diaLegivel = (dia: string) =>
    ({ Terca: 'Terça', Sabado: 'Sábado' } as Record<string, string>)[dia] || dia;

  /** "Dias de culto" no celular: um item por horário, em vez do parágrafo corrido. */
  const cartaoAgenda = (card: HomeCard) => (
    <div key={card.key} className={`col-span-2 rounded-[22px] p-4 ${superficie}`}>
      <div className="mb-3 flex items-center gap-3">
        <span className={`grid h-[42px] w-[42px] place-items-center rounded-[14px] ${quadradoIcone}`}>
          <CalendarDays className="h-5 w-5" strokeWidth={1.8} style={{ color: card.iconColor || corIcone }} />
        </span>
        <span className={`text-[15px] font-extrabold ${textPrimary}`}>{card.title.split('\n')[0]}</span>
      </div>
      <ul className="flex flex-col">
        {sede.schedules.map((linha, i) => {
          const ehCulto = /culto/i.test(linha.name);
          const Icone = ehCulto ? Church : /ebd|escola/i.test(linha.name) ? BookOpen : /vig[ií]lia/i.test(linha.name) ? Moon : Calendar;
          return (
            <li key={`${linha.dayOfWeek}-${linha.time}-${i}`}
              className={`flex items-center gap-3 py-2.5 ${i > 0 ? `border-t ${isDark ? 'border-white/10' : 'border-black/5'}` : ''}`}>
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${quadradoIcone}`}>
                <Icone className="h-[18px] w-[18px]" strokeWidth={1.8} style={{ color: ehCulto ? accent : corIcone }} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[14px] font-bold leading-snug ${textPrimary}`}>{linha.name}</span>
                <span className={`mt-0.5 flex items-center gap-3 text-[12px] ${textSub}`}>
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{diaLegivel(linha.dayOfWeek)}</span>
                  {linha.time && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{linha.time}</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const homeCelular = (
    <div className="md:hidden relative z-10 flex flex-col px-5 pb-[132px]">
      {/* Acesso rápido */}
      <h2 className={`mt-2 mb-3 text-[16px] font-bold ${textPrimary}`}>Acesso rápido</h2>
      <div className={`grid grid-cols-2 gap-3 transition-opacity duration-500 ${homeCarregada ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {cardMembro && cartaoDestaque('__membro', resolveHomeIcon(cardMembro.icon), cardMembro.title.split('\n')[0], 'Acesse sua área', cardMembro.iconColor || '#0E8A5F', () => setShowMembroLogin(true))}
        {whatsVisitante
          ? cartaoDestaque('__sou_visitante', MessageCircle, 'Sou Visitante', 'Fale com a recepção', '#4A3AA0', abrirWhatsVisitante)
          : visitanteDisponivel && (
          <button type="button" onClick={abrirCadastroVisitante} data-card-acao
            className="flex min-h-[112px] flex-col items-start justify-between gap-3 rounded-[22px] p-4 text-left text-white transition active:scale-[.98]"
            style={{ background: 'linear-gradient(145deg, #4A3AA0, #4A3AA0cc)', boxShadow: '0 14px 30px -14px #4A3AA0' }}>
            <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px]" style={{ background: 'rgba(255,255,255,.18)' }}>
              <UserPlus className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <span>
              <span className="block text-[16px] font-extrabold leading-tight">Sou Visitante</span>
              <span className="mt-0.5 block text-[12px] text-white/80">{rotuloVisitante === 'Sou Visitante' ? 'Faça seu cadastro' : rotuloVisitante}</span>
            </span>
          </button>
        )}
        {whatsVisitante && visitanteDisponivel && (
          <button type="button" onClick={abrirCadastroVisitante} data-card-acao
            className="flex min-h-[112px] flex-col items-start justify-between gap-3 rounded-[22px] p-4 text-left text-white transition active:scale-[.98]"
            style={{ background: 'linear-gradient(145deg, #1D6FD8, #1D6FD8cc)', boxShadow: '0 14px 30px -14px #1D6FD8' }}>
            <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px]" style={{ background: 'rgba(255,255,255,.18)' }}>
              <UserPlus className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <span>
              <span className="block text-[16px] font-extrabold leading-tight">Quero ser Membro</span>
              <span className="mt-0.5 block text-[12px] text-white/80">Faça seu cadastro</span>
            </span>
          </button>
        )}
        {pixChave && cartaoDestaque('__ofertas', HandCoins, 'Ofertas e Dízimos', 'Contribua via PIX', '#B7791F', abrirPix)}
      </div>

      {/* Cartão da missão: abaixo dos botões de acesso rápido, acima da rádio (pedido do dono) */}
      <section className={`mt-3 rounded-[24px] p-5 ${isDark ? 'bg-white/[0.05] ring-1 ring-white/10' : 'bg-[#1c1d22] text-white'}`}>
        {cfg.heroEyebrow && <p className={`text-[13px] ${isDark ? textMuted : 'text-white/60'}`}>{cfg.heroEyebrow}</p>}
        <h1 className={`mt-1 text-[44px] font-extrabold leading-none tracking-[-0.03em] ${isDark ? textPrimary : 'text-white'}`}>
          {cfg.heroTitle || cfg.siteTitle || '—'}
        </h1>
        {cfg.heroText && <p className={`mt-3 text-[14px] leading-relaxed ${isDark ? textSub : 'text-white/75'}`}>{cfg.heroText}</p>}
        {cfg.showVerse && (
          <div className="mt-4 flex items-center gap-3">
            <span className={`text-[12px] ${isDark ? textMuted : 'text-white/55'}`}>{cfg.verseRef}</span>
            <button type="button" onClick={() => setShowVerseModal(true)} className="inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: accent }}>
              {cfg.verseLabel} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      <div className={`mt-3 grid grid-cols-2 gap-3 transition-opacity duration-500 ${homeCarregada ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Rádio: largura total, com o mesmo destino do cartão da rádio */}
        {cardRadio && (
          <div className={`col-span-2 flex items-center gap-3 rounded-[22px] p-4 ${superficie}`}>
            <span className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] ${quadradoIcone}`}>
              {(() => { const I = resolveHomeIcon(cardRadio.icon); return <I className="h-5 w-5" strokeWidth={1.8} style={{ color: cardRadio.iconColor || corIcone }} />; })()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.12em] text-[#00b894]">
                <span className="h-2 w-2 rounded-full bg-[#00b894] animate-pulse" /> Ao vivo
              </span>
              <span className={`block truncate text-[16px] font-extrabold ${textPrimary}`}>{cardRadio.title.split('\n')[0]}</span>
              <span className={`block text-[12px] ${textSub}`}>Toque para ouvir</span>
            </span>
            <button type="button" aria-label={`Ouvir ${cardRadio.title}`} onClick={(e) => executarApp(cardRadio, e)} data-card-acao
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-[#071C30]" style={{ background: accent }}>
              <Play className="h-5 w-5 fill-current" />
            </button>
          </div>
        )}

        {/* Ciclo da fé + demais atalhos: mesmo comportamento da grade de ícones */}
        {cartaoNeutro('__ciclo', Gamepad2, 'Ciclo da fé', 'Sua jornada', () => setAppAberto({ card: 'ciclo' }), accent)}
        {cardsNeutros.map((card) => {
          if (card.action === 'agenda' && sede.schedules.length > 0) return cartaoAgenda(card);
          if (card.action === 'pwa') {
            return (
              <InstallAppCard key={card.key} isDark={isDark}
                botao={(instalar) => cartaoNeutro(card.key, Download, 'Instalar o app', 'Abra direto da tela de início', () => setAppAberto({ card, instalar }), card.iconColor || '#38bdf8')} />
            );
          }
          return cartaoNeutro(card.key, resolveHomeIcon(card.icon), card.title.split(/\n/)[0], descricaoCurta(card), () => setAppAberto({ card }), card.iconColor);
        })}
      </div>
    </div>
  );

  /**
   * Escolha de um serviço do atendimento. Era o onClick inline do menu do botão
   * flutuante; virou função (corpo idêntico) para o menu do celular usar o
   * MESMO caminho.
   */
  const escolherServico = (id: string) => {
    setFabOpen(false);
    setVisitorName('');
    setPhone('');
    setNotes('');
    setSelectedPastChurches([]);
    setAfroBackgrounds([]);
    setFormError('');
    setMembershipTab('basico');
    setFicha(EMPTY_FICHA);
    setChurchId('');
    removerFoto();

    if (id === 'membro_login') {
      setShowMembroLogin(true);
    } else if (id === 'membership') {
      setOtpFlow('membership');
      setActiveForm('membership');
      setShowFabModal(true);
    } else {
      setOtpFlow('pastoral');
      setAttendanceType(id);
      setActiveForm('pastoral');
      setShowFabModal(true);
    }
  };

  // Atendimento no celular (guia: tela Atendimento). Mesmas opções do menu do
  // botão flutuante (respeita as ocultas e os rótulos de Sistema → Home
  // Pública), só agrupadas.
  const GRUPOS_ATENDIMENTO: { titulo: string; ids: string[] }[] = [
    { titulo: 'Membresia', ids: ['membro_login', 'membership'] },
    { titulo: 'Cuidado pastoral', ids: ['visita_pastoral', 'aconselhamento', 'pedido_oracao', 'reconciliacao'] },
    { titulo: 'Atendimentos', ids: ['familiar', 'jovem', 'infantil', 'financeiro', 'ministerial'] },
    { titulo: 'Celebrações', ids: ['casamento', 'apresentacao_criancas'] },
  ];
  const opcaoPorId = new Map(fabOptions.map(o => [o.id, o]));
  const idsAgrupados = new Set(['online', 'presencial', 'emergencial', ...GRUPOS_ATENDIMENTO.flatMap(g => g.ids)]);
  const gruposAtendimento = [
    ...GRUPOS_ATENDIMENTO.map(g => ({ titulo: g.titulo, opcoes: g.ids.map(id => opcaoPorId.get(id)).filter((o): o is NonNullable<typeof o> => !!o) })),
    { titulo: 'Outros', opcoes: fabOptions.filter(o => !idsAgrupados.has(o.id)) },
  ].filter(g => g.opcoes.length > 0);
  const opcaoOnline = opcaoPorId.get('online');
  const opcaoPresencial = opcaoPorId.get('presencial');
  const opcaoEmergencial = opcaoPorId.get('emergencial');

  /** Tab bar do celular: Início · Eventos · Atendimento (FAB) · Loja · Perfil. */
  const tabBarCelular = (
    <nav aria-label="Navegação" className={`md:hidden fixed inset-x-0 bottom-0 z-40 flex items-end justify-around border-t px-2 pt-2 backdrop-blur-xl ${isDark ? 'border-white/10 bg-[#0b0d12]/90' : 'border-black/5 bg-white/95'}`}
      style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}>
      <Link to="/" className="flex min-h-[52px] w-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold">
        <span className="grid h-[30px] w-[52px] place-items-center rounded-full" style={pathname === '/' ? { background: `${accent}2e`, color: accent } : { color: isDark ? '#94a3b8' : '#64748b' }}>
          <HomeIcon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <span style={{ color: pathname === '/' ? accent : (isDark ? '#94a3b8' : '#64748b') }}>Início</span>
      </Link>
      {/* Eventos abre um menu: agenda, Peniel e CIBE (antes numa linha própria no topo) */}
      <div className="relative">
        {eventosMenu && (
          <>
            <button type="button" aria-label="Fechar menu de eventos" className="fixed inset-0 z-0 cursor-default" onClick={() => setEventosMenu(false)} />
            <div role="menu" className={`absolute bottom-[64px] left-0 z-10 w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl ${isDark ? 'bg-[#16181f] ring-1 ring-white/10' : 'bg-white ring-1 ring-black/5'}`}>
              {[
                { rotulo: 'Agenda de eventos', Icone: CalendarDays, acao: () => navigate('/eventos') },
                { rotulo: 'Peniel', Icone: Sparkles, acao: () => setShowPenielModal(true) },
                { rotulo: 'CIBE', Icone: BookOpen, acao: () => navigate('/eventos?dep=cibe') },
              ].map(({ rotulo, Icone, acao }) => (
                <button key={rotulo} type="button" role="menuitem" onClick={() => { setEventosMenu(false); acao(); }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold ${isDark ? 'text-white/90 hover:bg-white/[0.06]' : 'text-slate-800 hover:bg-black/[0.04]'}`}>
                  <Icone className="h-[18px] w-[18px]" strokeWidth={1.8} style={{ color: accent }} />
                  {rotulo}
                </button>
              ))}
            </div>
          </>
        )}
        <button type="button" onClick={() => setEventosMenu(o => !o)} aria-expanded={eventosMenu} aria-haspopup="menu"
          className="flex min-h-[52px] w-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold">
          <span className="grid h-[30px] w-[52px] place-items-center rounded-full" style={eventosMenu ? { background: `${accent}2e`, color: accent } : { color: isDark ? '#94a3b8' : '#64748b' }}>
            <CalendarDays className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <span style={{ color: eventosMenu ? accent : (isDark ? '#94a3b8' : '#64748b') }}>Eventos</span>
        </button>
      </div>
      {cfg.services.enabled ? (
        <button type="button" onClick={() => setFabOpen(o => !o)} aria-label="Atendimento" className="flex w-20 flex-col items-center gap-1 text-[11px] font-semibold text-[#10b981]">
          <span className="-mt-[26px] grid h-14 w-14 place-items-center rounded-full text-white shadow-lg"
            style={{ background: 'linear-gradient(135deg,#059669,#10b981)', border: `4px solid ${isDark ? '#0b0d12' : '#ffffff'}` }}>
            {fabOpen ? <X className="h-6 w-6" /> : <MessageSquare className="h-6 w-6" />}
          </span>
          Atendimento
        </button>
      ) : <span className="w-20" />}
      {[
        { rotulo: 'Loja', Icone: ShoppingBag, to: '/loja' },
        { rotulo: 'Perfil', Icone: User, to: '/auth/login' },
      ].map(({ rotulo, Icone, to }) => (
        <Link key={rotulo} to={to} className="flex min-h-[52px] w-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold" style={{ color: isDark ? '#94a3b8' : '#64748b' }}>
          <span className="grid h-[30px] w-[52px] place-items-center rounded-full"><Icone className="h-5 w-5" strokeWidth={1.8} /></span>
          {rotulo}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden font-sans transition-colors duration-500"
      style={{ background: bg }}>

      <style>{`
        .spotlight-left{position:absolute;bottom:-20vh;left:30%;width:150px;height:120vh;background:linear-gradient(to top,rgba(255,255,255,0.03),transparent);transform-origin:bottom center;filter:blur(30px);animation:spotlightLeft 15s ease-in-out infinite}
        .spotlight-right{position:absolute;bottom:-20vh;right:30%;width:150px;height:120vh;background:linear-gradient(to top,rgba(255,255,255,0.03),transparent);transform-origin:bottom center;filter:blur(30px);animation:spotlightRight 18s ease-in-out infinite}
        .comet{position:absolute;width:4px;height:4px;background:rgba(255,255,255,0.6);border-radius:50%;box-shadow:0 0 10px 2px rgba(255,255,255,0.3);opacity:0}
        .comet-1{animation:cometAnim 25s linear infinite 2s;top:-10%;right:20%}
        .comet-2{animation:cometAnimR 30s linear infinite 7s;top:-10%;left:30%}
        .comet-3{animation:cometAnim 35s linear infinite 11s;top:-10%;right:50%}
        @keyframes spotlightLeft{0%,100%{transform:rotate(-35deg)}50%{transform:rotate(15deg)}}
        @keyframes spotlightRight{0%,100%{transform:rotate(35deg)}50%{transform:rotate(-15deg)}}
        @keyframes cometAnim{0%{transform:translate(0,0) rotate(45deg);opacity:0}5%{opacity:1}20%,100%{transform:translate(-100vw,100vh) rotate(45deg);opacity:0}}
        @keyframes cometAnimR{0%{transform:translate(0,0) rotate(-45deg);opacity:0}5%{opacity:1}20%,100%{transform:translate(100vw,100vh) rotate(-45deg);opacity:0}}
        .btn-phone{transition:transform 0.2s,box-shadow 0.2s}
        .btn-phone:hover{transform:scale(1.09)}
        /* Cor de hover de cada cartão vem do banco: classe Tailwind dinâmica
           não existe em build time, então a cor viaja numa variável CSS. */
        .home-card:hover .home-card-ring{border-color:var(--hv,inherit)}
        .home-card:hover .home-card-icon{color:var(--hv,inherit)}
        *::-webkit-scrollbar{display:none}
        
        /* Estilos globais para forçar cores de texto corretas nos inputs e selects em modo escuro/claro */
        select, input, textarea {
          color: ${isDark ? '#ffffff' : '#1e293b'} !important;
          background-color: ${isDark ? '#1e293b' : '#f8fafc'} !important;
        }
        select option {
          background-color: ${isDark ? '#1e293b' : '#ffffff'} !important;
          color: ${isDark ? '#ffffff' : '#1e293b'} !important;
        }
        input::placeholder, textarea::placeholder {
          color: ${isDark ? '#94a3b8' : '#6b7280'} !important;
          opacity: 0.8 !important;
        }

        /* Biblical Floating background styles */
        .animate-float-v1 {
          animation-name: float-v1;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
        .animate-float-v2 {
          animation-name: float-v2;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
        .animate-float-v3 {
          animation-name: float-v3;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
        .animate-float-v4 {
          animation-name: float-v4;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
        @keyframes float-v1 {
          0% { transform: translate(0px, 0px) rotate(0deg); }
          25% { transform: translate(15px, -20px) rotate(3deg) scale(1.01); }
          50% { transform: translate(-10px, -45px) rotate(-4deg) scale(0.99); }
          75% { transform: translate(-25px, -20px) rotate(2deg) scale(1); }
          100% { transform: translate(0px, 0px) rotate(0deg); }
        }
        @keyframes float-v2 {
          0% { transform: translate(0px, 0px) rotate(0deg); }
          25% { transform: translate(-20px, -25px) rotate(-4deg) scale(0.99); }
          50% { transform: translate(15px, -50px) rotate(6deg) scale(1.02); }
          75% { transform: translate(30px, -25px) rotate(-2deg) scale(1); }
          100% { transform: translate(0px, 0px) rotate(0deg); }
        }
        @keyframes float-v3 {
          0% { transform: translate(0px, 0px) rotate(0deg); }
          25% { transform: translate(25px, -15px) rotate(5deg) scale(1.02); }
          50% { transform: translate(-5px, -40px) rotate(-6deg) scale(0.98); }
          75% { transform: translate(-20px, -15px) rotate(3deg) scale(1.01); }
          100% { transform: translate(0px, 0px) rotate(0deg); }
        }
        @keyframes float-v4 {
          0% { transform: translate(0px, 0px) rotate(0deg); }
          25% { transform: translate(-15px, -30px) rotate(-6deg) scale(0.98); }
          50% { transform: translate(20px, -55px) rotate(8deg) scale(1.02); }
          75% { transform: translate(-10px, -30px) rotate(-4deg) scale(0.99); }
          100% { transform: translate(0px, 0px) rotate(0deg); }
        }
        /* Ciclo de aparecer/sumir dos símbolos (um some, outro aparece) */
        @keyframes biblical-fade {
          0%, 100% { opacity: 0; }
          50% { opacity: var(--peak, 0.2); }
        }
        /* Seta de "role para ver mais" (mobile) */
        @keyframes scroll-hint-bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes scroll-hint-bounce { 0%, 100% { transform: none; } }
        }
      `}</style>

      {isDark && cfg.showSpotlights && (
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <div className="spotlight-left"/><div className="spotlight-right"/>
          <div className="comet comet-1"/><div className="comet comet-2"/><div className="comet comet-3"/>
        </div>
      )}

      {/* Elegant Biblical Floating Elements Background */}
      {/* Datas comemorativas: com o Natal ligado, a cena do nascimento entra no lugar dos símbolos. */}
      {temas.natal ? <NatalCena isDark={isDark} /> : cfg.showSymbols && <BiblicalFloatingElements isDark={isDark} colors={cfg.symbolColors} />}

      {cfg.watermarkUrl && (
        <img src={cfg.watermarkUrl} alt=""
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[80vw] md:w-[50vw] lg:w-[42rem] aspect-square object-cover rounded-full z-0"
          style={{
            // O tema claro sempre foi um pouco mais discreto que o escuro.
            opacity: isDark ? cfg.watermarkOpacity : cfg.watermarkOpacity * 0.8,
            mixBlendMode: isDark ? 'screen' : 'multiply',
          }} />
      )}

      {/* Header do celular (modo clássico): fixo no topo, saudação + Entrar */}
      {!modoAnimado && (
        <header className={`md:hidden sticky top-0 z-30 flex items-center gap-3 border-b px-5 pb-3 backdrop-blur-xl ${isDark ? 'border-white/10' : 'border-black/5'}`}
          style={{ paddingTop: 'max(14px, env(safe-area-inset-top))', background: isDark ? 'rgba(11,13,18,.82)' : 'rgba(255,255,255,.85)' }}>
          {cfg.logoUrl ? (
            <img src={cfg.logoUrl} alt={cfg.siteTitle || 'Logo da igreja'} className={`h-11 w-11 shrink-0 rounded-full object-cover ring-1 ${isDark ? 'ring-white/10' : 'ring-black/10'}`} />
          ) : (
            <div aria-hidden="true" className={`h-11 w-11 shrink-0 rounded-full ring-1 ${isDark ? 'ring-white/10 bg-white/5' : 'ring-black/10 bg-black/5'}`} />
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <p className={`text-[12px] ${textSub}`}>Bem-vindo à</p>
            <p className={`truncate text-[16px] font-extrabold ${textPrimary}`}>{cfg.siteTitle || '—'}</p>
          </div>
          {/* Mesmo gatilho invisível da contabilidade do cabeçalho do desktop */}
          <button onClick={registrarToqueContabilidade} aria-hidden="true" tabIndex={-1} className="h-10 w-6 opacity-0 cursor-default select-none" />
          <button onClick={() => setIsDark(d => !d)} aria-label={isDark ? 'Tema claro' : 'Tema escuro'}
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${avatarCls}`}>
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>
          <Link to="/auth/login" className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${isDark ? 'bg-[#ffffff] text-[#0b0d12]' : 'bg-[#16181D] text-[#ffffff]'}`}>
            <LogIn className="h-4 w-4" /> Entrar
          </Link>
        </header>
      )}

      {/* Header */}
      <header className={`flex items-center justify-between p-6 md:px-12 z-30 ${modoAnimado ? 'absolute top-0 inset-x-0' : 'relative max-md:hidden'}`}>
        {/* Sem logo cadastrada, um círculo neutro: melhor um espaço vazio do
            que a marca de outra igreja (ou o ícone de imagem quebrada). */}
        {/* Logo e, ao lado, a chamada da igreja ("Nossa missão é / REINAR"). */}
        <div className="flex items-center gap-3 md:gap-4 min-w-0">
          {cfg.logoUrl ? (
            <img
              src={cfg.logoUrl}
              alt={cfg.siteTitle || 'Logo da igreja'}
              className={`w-12 h-12 md:w-14 md:h-14 rounded-full object-cover opacity-95 hover:opacity-100 transition-opacity ring-1 ${isDark ? 'ring-white/10' : 'ring-black/10'}`}
            />
          ) : (
            <div
              aria-hidden="true"
              className={`w-12 h-12 md:w-14 md:h-14 rounded-full ring-1 ${isDark ? 'ring-white/10 bg-white/5' : 'ring-black/10 bg-black/5'}`}
            />
          )}
          {modoAnimado && <div className="min-w-0">
            {cfg.heroEyebrow && (
              <div className="font-mono uppercase flex items-center gap-2 truncate" style={{ fontSize: 10, letterSpacing: '0.14em', color: accent }}>
                <span className="w-[6px] h-[6px] rounded-full animate-pulse shrink-0" style={{ background: accent }} />
                {cfg.heroEyebrow}
              </div>
            )}
            {/* Texto ainda não cadastrado vira um traço — a home nasce em branco
                e espera o cadastro, em vez de exibir o texto de outra igreja. */}
            <h1 className={`font-extrabold truncate ${textPrimary}`} style={{ fontSize: 'clamp(22px,2.6vw,38px)', lineHeight: 1.05, letterSpacing: '-0.035em' }}>
              {cfg.heroTitle || cfg.siteTitle || '—'}
            </h1>
          </div>}
        </div>
        {/* Menu do topo: Eventos · Compras · Peniel (abre o mesmo modal) · CIBE */}
        <div className="hidden md:flex flex-1 justify-center px-4 min-w-0">
          <NavPublica isDark={isDark} accent={accent} onPeniel={() => setShowPenielModal(true)} />
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {/* Contabilidade — gatilho invisivel a esquerda do icone de tema:
              7 toques abrem o modal do contador. Mesmo formato do icone de
              login, porem sem nenhuma pista visual. */}
          <button
            onClick={registrarToqueContabilidade}
            aria-hidden="true"
            tabIndex={-1}
            className="w-10 h-10 rounded-full opacity-0 cursor-default select-none"
          />
          <button onClick={() => setIsDark(d => !d)} title={isDark ? 'Tema claro' : 'Tema escuro'}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${avatarCls}`}>
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>
          <Link to="/auth/login" className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${avatarCls}`}>
            <User className="w-5 h-5" style={{ color: isDark ? '#94a3b8' : '#6b7280' }} />
          </Link>
        </div>
      </header>
      {/* No celular o menu desce para uma linha própria, abaixo do cabeçalho. */}
      {modoAnimado ? (
        <div className="md:hidden flex justify-center px-4 z-30 -mt-2 mb-2 absolute top-[84px] inset-x-0">
          <NavPublica isDark={isDark} accent={accent} onPeniel={() => setShowPenielModal(true)} />
        </div>
      ) : (
        // Modo clássico no celular: Peniel e CIBE ficam no menu de Eventos da
        // tab bar (pedido do dono, para ganhar a linha). Só um respiro aqui.
        <div className="md:hidden mt-3" />
      )}

      {modoAnimado ? (
        <>
      {/* Hero: o ciclo de vida do crente em 3D, com os textos e os cards da
          igreja por cima. Os 3 primeiros cards ficam no hero; os demais vêm
          logo abaixo, no mesmo desenho. A ordem é a de Sistema → Home Pública. */}
      <CicloDaFe3D
        isDark={isDark}
        accent={accent}
        topo={
          <>
            {cfg.heroText && (
              <p style={{ fontSize: 'clamp(15px,1.15vw,17px)', lineHeight: 1.6, maxWidth: 480, color: isDark ? '#B7C7D6' : '#43607A' }}>
                {cfg.heroText}
              </p>
            )}
            {cfg.showVerse && (
              <div className="flex items-center gap-2 mt-4">
                <p className={`text-xs tracking-wide ${textMuted}`}>{cfg.verseRef}</p>
                <button
                  onClick={() => setShowVerseModal(true)}
                  className="text-xs font-semibold tracking-wide underline decoration-dotted underline-offset-4 hover:opacity-70 transition-opacity"
                  style={{ color: accent }}
                >
                  {cfg.verseLabel}
                </button>
              </div>
            )}
          </>
        }
        // Centro do ciclo: horários dos cultos e endereço da sede (mesmos dados
        // do card "Dias de culto" / "Nossa Sede").
        infoCentro={{ endereco: sede.address, horarios: agendaPorDia(sede) }}
        cards={
          // Todas as opções da igreja num ícone só; o painel abre ao lado.
          <div className="flex items-start gap-2">
            {/* Volta para a home de antes. */}
            <button
              type="button"
              onClick={() => setModoAnimado(false)}
              className="h-14 px-3 sm:px-4 rounded-2xl flex items-center gap-2 text-sm font-semibold transition-transform hover:scale-105"
              style={{
                background: isDark ? 'rgba(13,39,64,0.85)' : 'rgba(255,255,255,0.9)',
                border: `1px solid ${isDark ? 'rgba(244,247,250,0.18)' : 'rgba(11,34,57,0.14)'}`,
                color: isDark ? '#F4F7FA' : '#0B2239', backdropFilter: 'blur(12px)',
              }}
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">Modo clássico</span>
              <span className="sm:hidden">Clássico</span>
            </button>
            <MenuDeOpcoes isDark={isDark} accent={accent} total={cardsVisiveis.length}>
              {cardsVisiveis.map(renderCardCiclo)}
            </MenuDeOpcoes>
          </div>
        }
      />
        </>
      ) : (
        <>
      {homeCelular}
      {/* Main content */}
      <main className="flex-1 flex flex-col md:flex-row items-center justify-center px-6 md:px-24 py-12 relative z-10 gap-16 lg:gap-32 max-md:p-0 max-md:flex-none">
        <div className="w-full md:w-1/2 max-w-lg max-md:hidden">
          {/* Texto ainda não cadastrado vira um traço — a home nasce em branco
              e espera o cadastro, em vez de exibir o texto de outra igreja. */}
          {cfg.heroEyebrow && (
            <p className={`font-medium mb-2 text-sm tracking-wide ${textMuted}`}>{cfg.heroEyebrow}</p>
          )}
          <h1 className={`text-6xl md:text-7xl lg:text-[5.5rem] font-medium mb-8 tracking-tight ${textPrimary}`}>
            {cfg.heroTitle || cfg.siteTitle || '—'}
          </h1>
          {cfg.heroText && (
            <p className={`leading-relaxed mb-6 text-sm md:text-base font-light ${textSub}`}>
              {cfg.heroText}
            </p>
          )}
          {cfg.showVerse && (
            <div className="flex items-center gap-2">
              <p className={`text-xs tracking-wide ${textMuted}`}>{cfg.verseRef}</p>
              <button
                onClick={() => setShowVerseModal(true)}
                className="text-xs font-semibold tracking-wide underline decoration-dotted underline-offset-4 hover:opacity-70 transition-opacity"
                style={{ color: accent }}
              >
                {cfg.verseLabel}
              </button>
            </div>
          )}
        </div>

        {/* Os ícones vêm de `home_cards`: a igreja reordena, oculta, renomeia e
            troca o destino de cada um em Sistema → Home Pública. */}
        {/* Espaço entre os cards definido no estilo: com as classes de gap os
            cards ficavam colados uns nos outros. */}
        <div className="w-full md:w-1/2 max-w-xl flex justify-center max-md:hidden">
          {gradeDeApps}
        </div>
        {appExpandido}
      </main>
        </>
      )}

      {/* Indicador de "tem mais abaixo" — mobile, onde a barra de rolagem
          está escondida pelo CSS global desta página */}
      {/* No modo clássico o celular tem a tab bar no rodapé; a dica ficaria por cima dela. */}
      <ScrollHint hidden={!modoAnimado || fabOpen || showFabModal || showMembroLogin || showPenielModal} />

      {/* Botão flutuante de atendimento da secretaria. A igreja pode desligá-lo
          inteiro em Sistema → Home Pública. */}
      {!modoAnimado && tabBarCelular}
      <AnimatePresence>
        {showPix && pixChave && (
          <motion.div key="pix" role="dialog" aria-label="Ofertas e Dízimos" className="fixed inset-0 z-[70] flex items-center justify-center p-5"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={() => setShowPix(false)} />
            <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
              className={`relative w-full max-w-sm rounded-[28px] p-6 ${isDark ? 'bg-[#141414] ring-1 ring-white/10' : 'bg-white ring-1 ring-black/5'}`}>
              <button type="button" onClick={() => setShowPix(false)} aria-label="Fechar"
                className={`absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center ${isDark ? 'bg-white/10 text-white' : 'bg-black/5 text-slate-700'}`}><X className="w-4 h-4" /></button>
              <span className="mb-4 grid h-14 w-14 place-items-center rounded-[18px]" style={{ background: 'linear-gradient(145deg, #f59e0b40, #f59e0b14)', boxShadow: 'inset 0 0 0 1px #f59e0b66' }}>
                <HandCoins className="h-7 w-7" style={{ color: '#f59e0b' }} />
              </span>
              <h3 className={`text-2xl font-extrabold tracking-tight ${textPrimary}`}>Ofertas e Dízimos</h3>
              <p className={`mt-1 text-sm ${textSub}`}>Copie a chave abaixo e faça o PIX pelo app do seu banco.</p>
              <div className={`mt-5 rounded-2xl px-4 py-3 ${isDark ? 'bg-white/[0.06] ring-1 ring-white/10' : 'bg-black/[0.04] ring-1 ring-black/5'}`}>
                <p className={`text-[11px] font-bold uppercase tracking-[.12em] ${textMuted}`}>Chave PIX</p>
                <p className={`mt-1 break-all select-all text-[15px] font-bold ${textPrimary}`}>{pixChave}</p>
              </div>
              <button type="button" onClick={copiarPix}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold text-black transition hover:brightness-110"
                style={{ background: pixCopiado ? '#22c55e' : '#f59e0b' }}>
                {pixCopiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {pixCopiado ? 'Chave copiada' : 'Copiar chave PIX'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Atendimento no celular: tela cheia acima da tab bar */}
      <AnimatePresence>
        {!modoAnimado && fabOpen && cfg.services.enabled && (
          <motion.div
            role="dialog"
            aria-label="Atendimento"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.18 }}
            onKeyDown={(e) => { if (e.key === 'Escape') setFabOpen(false); }}
            className="md:hidden fixed inset-x-0 top-0 z-[35] overflow-y-auto px-5"
            style={{ background: bg, bottom: 'calc(76px + max(10px, env(safe-area-inset-bottom)))', paddingTop: 'max(24px, env(safe-area-inset-top))' }}
          >
            <h2 className={`text-[28px] font-extrabold leading-tight tracking-[-0.8px] ${textPrimary}`}>Como podemos te ajudar?</h2>
            <p className={`mt-1 text-[14px] ${textSub}`}>Escolha o atendimento e fale com a equipe pastoral.</p>

            {(opcaoOnline || opcaoPresencial) && (
              <div className={`mt-5 grid grid-cols-2 gap-1 rounded-[16px] p-1 ${isDark ? 'bg-white/[0.06]' : 'bg-black/[0.05]'}`}>
                {[opcaoOnline, opcaoPresencial].filter((o): o is NonNullable<typeof o> => !!o).map((o) => (
                  <button key={o.id} type="button" onClick={() => escolherServico(o.id)}
                    className={`h-11 rounded-[12px] text-[14px] font-bold ${isDark ? 'bg-white/[0.08] text-white' : 'bg-white text-slate-800 shadow-sm'}`}>
                    {o.id === 'online' ? 'Online' : 'Presencial'}
                  </button>
                ))}
              </div>
            )}

            {opcaoEmergencial && (
              <button type="button" onClick={() => escolherServico(opcaoEmergencial.id)}
                className="mt-4 flex w-full items-center gap-3 rounded-[20px] p-4 text-left"
                style={{ background: isDark ? 'rgba(225,29,72,.14)' : '#fff1f2', border: `1px solid ${isDark ? 'rgba(244,63,94,.35)' : '#fecdd3'}` }}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-rose-600 text-white">
                  <AlertCircle className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] font-extrabold ${isDark ? 'text-rose-200' : 'text-rose-700'}`}>{opcaoEmergencial.label}</span>
                  <span className={`block text-[12.5px] ${isDark ? 'text-rose-200/70' : 'text-rose-600/80'}`}>Precisa de ajuda agora? Fale com um pastor.</span>
                </span>
                <ArrowRight className={`h-5 w-5 ${isDark ? 'text-rose-200' : 'text-rose-600'}`} />
              </button>
            )}

            {gruposAtendimento.map((g) => (
              <section key={g.titulo} className="mt-6">
                <p className={`mb-2.5 text-[12px] font-bold uppercase tracking-[1.2px] ${textMuted}`}>{g.titulo}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {g.opcoes.map((o) => {
                    const Icone = o.icon;
                    return (
                      <button key={o.id} type="button" onClick={() => escolherServico(o.id)}
                        className={`flex min-h-[64px] items-center gap-2.5 rounded-[18px] p-3 text-left transition active:scale-[.98] ${superficie}`}>
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${o.color}`}>
                          <Icone className="h-5 w-5" />
                        </span>
                        <span className={`min-w-0 text-[13px] font-bold leading-tight ${textPrimary}`}>{o.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            <div className="h-6" />
          </motion.div>
        )}
      </AnimatePresence>
      {cfg.services.enabled && (
      <div className={`fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3 ${modoAnimado ? '' : 'max-md:bottom-[104px]'}`}>
        {/* Floating Menu Stack */}
        <AnimatePresence>
          {fabOpen && (
            <>
              {/* Backdrop overlay */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setFabOpen(false)}
                className={`fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 ${modoAnimado ? '' : 'max-md:hidden'}`}
              />
              
              {/* Menu Container */}
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                className={`z-40 grid grid-cols-2 gap-2 w-[min(92vw,560px)] max-h-[70vh] overflow-y-auto pb-2 no-scrollbar ${modoAnimado ? '' : 'max-md:hidden'}`}
                style={{
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none'
                }}
              >
                {fabOptions.map((opt, index) => {
                  const Icon = opt.icon;
                  return (
                    <motion.div
                      key={opt.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{
                        opacity: 1,
                        x: 0,
                        transition: { delay: (fabOptions.length - 1 - index) * 0.02 }
                      }}
                      exit={{ opacity: 0, x: 20 }}
                      className={`flex flex-row-reverse items-center justify-end gap-2.5 rounded-2xl p-2.5 cursor-pointer group shadow-md backdrop-blur-sm transition-transform active:scale-[.98] ${isDark ? 'bg-slate-800/95 border border-slate-700/60' : 'bg-white/95 border border-slate-200/70'}`}
                      onClick={() => escolherServico(opt.id)}
                    >
                      {/* Label badge */}
                      <span className={`min-w-0 text-left text-[12.5px] font-semibold leading-tight ${isDark ? 'text-white' : 'text-slate-800'}`}>
                        {opt.label}
                      </span>
                      
                      {/* Round Icon Button */}
                      <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110 ${opt.color}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Toggle Button */}
        <button
          onClick={() => setFabOpen(!fabOpen)}
          className={`relative w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 hover:scale-105 active:scale-95 z-40 ${modoAnimado ? '' : 'max-md:hidden'}`}
          style={{
            background: 'linear-gradient(135deg,#059669,#10b981)',
            boxShadow: '0 4px 20px rgba(16,185,129,0.4)',
          }}
        >
          {!fabOpen && <span className="absolute inset-0 rounded-full animate-ping bg-emerald-500/20" />}
          <motion.div
            animate={{ rotate: fabOpen ? 90 : 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
          >
            {fabOpen ? <X className="w-6 h-6 text-white" /> : <MessageSquare className="w-6 h-6 text-white" />}
          </motion.div>
        </button>
      </div>
      )}

      {/* FAB Drawer Modal */}
      <AnimatePresence>
        {showFabModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowFabModal(false)}
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              // a ficha completa tem muito mais campo: ganha largura e rolagem
              className={`relative w-full rounded-2xl border p-6 shadow-2xl z-10 transition-all duration-300 ${modalBg} ${
                activeForm === 'membership' && membershipTab === 'ficha'
                  ? 'max-w-xl max-h-[90vh] overflow-y-auto'
                  : 'max-w-md overflow-hidden'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-emerald-500" />
                  <h2 className={`font-bold text-lg ${textPrimary}`}>
                    {/* Sem título cadastrado, o rótulo genérico do módulo —
                        nunca o nome de outra igreja. */}
                    {activeForm === 'options' && (cfg.services.title || 'Atendimento')}
                    {activeForm === 'pastoral' && 'Solicitar Atendimento'}
                    {activeForm === 'membership' && 'Quero ser Membro'}
                    {activeForm === 'otp' && 'Verificação de WhatsApp'}
                    {activeForm === 'scheduler' && 'Agende seu Atendimento'}
                    {activeForm === 'success' && 'Solicitação Enviada!'}
                    {activeForm === 'duplicate' && 'Pedido já em andamento'}
                  </h2>
                </div>
                <button
                  onClick={() => setShowFabModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-500/10 text-slate-400 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Content */}
              {activeForm === 'options' && (
                <div className="space-y-4 py-2">
                  <p className={`text-xs ${textSub} leading-relaxed`}>
                    Olá! Selecione uma das opções abaixo para entrar em contato com a equipe pastoral de nossa igreja.
                  </p>
                  
                  <button
                    onClick={() => {
                      setOtpFlow('pastoral');
                      setActiveForm('pastoral');
                    }}
                    className="flex items-center gap-4 w-full p-4 rounded-xl border text-left hover:scale-[1.01] transition-transform duration-200"
                    style={{ borderColor: isDark ? '#334155' : '#e2e8f0', background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-emerald-500/10 text-emerald-500 flex-shrink-0">
                      <HeartHandshake className="w-5 h-5" />
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${textPrimary}`}>Solicitar Atendimento Pastoral</p>
                      <p className="text-[11px] text-slate-400 leading-tight">Aconselhamento, visita pastoral, oração.</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setOtpFlow('membership');
                      setActiveForm('membership');
                    }}
                    className="flex items-center gap-4 w-full p-4 rounded-xl border text-left hover:scale-[1.01] transition-transform duration-200"
                    style={{ borderColor: isDark ? '#334155' : '#e2e8f0', background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-amber-500/10 text-amber-500 flex-shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${textPrimary}`}>Quero ser Membro</p>
                      <p className="text-[11px] text-slate-400 leading-tight">Faça o seu cadastro para se tornar membro.</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setShowFabModal(false);
                      setShowMembroLogin(true);
                    }}
                    className="flex items-center gap-4 w-full p-4 rounded-xl border text-left hover:scale-[1.01] transition-transform duration-200"
                    style={{ borderColor: isDark ? '#334155' : '#e2e8f0', background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-blue-500/10 text-blue-500 flex-shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${textPrimary}`}>Já sou Membro</p>
                      <p className="text-[11px] text-slate-400 leading-tight">Acesse o portal exclusivo do membro.</p>
                    </div>
                  </button>
                </div>
              )}

              {activeForm === 'pastoral' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Seu Nome *</label>
                    <input
                      type="text"
                      value={visitorName}
                      onChange={(e) => setVisitorName(e.target.value)}
                      placeholder="Nome completo"
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Campo / Região *
                    </label>
                    <select
                      value={campoId}
                      onChange={(e) => setCampoId(e.target.value)}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    >
                      <option value="">Selecione o campo mais próximo</option>
                      {campos.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Seu pedido vai para a igreja sede desse campo.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1.5">
                      WhatsApp *
                      <div className="group relative cursor-pointer text-slate-400 hover:text-emerald-500">
                        <Info size={13} />
                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block w-48 p-2 rounded-lg bg-slate-900 border border-slate-700 text-[10px] text-slate-300 z-50 leading-relaxed shadow-lg">
                          🔐 Seus dados estão seguros e o contato é apenas para comunicação interna.
                        </span>
                      </div>
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(mascaraTelefone(e.target.value))}
                      placeholder="(19) 99999-9999"
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Tipo de Atendimento *</label>
                    <select
                      value={attendanceType}
                      onChange={(e) => setAttendanceType(e.target.value)}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    >
                      <option value="visita_pastoral">Visita Pastoral</option>
                      <option value="aconselhamento">Aconselhamento</option>
                      <option value="pedido_oracao">Pedido de Oração</option>
                      <option value="emergencial">Atendimento Emergencial</option>
                      <option value="reconciliacao">Reconciliação</option>
                      <option value="familiar">Atendimento Familiar</option>
                      <option value="jovem">Atendimento Jovem</option>
                      <option value="infantil">Atendimento Infantil</option>
                      <option value="financeiro">Atendimento Financeiro</option>
                      <option value="ministerial">Atendimento Ministerial</option>
                      <option value="online">Atendimento Online</option>
                      <option value="presencial">Atendimento Presencial</option>
                      <option value="casamento">Casamento</option>
                      <option value="apresentacao_criancas">Apresentação de Crianças</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Sua Mensagem / Observações</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Descreva brevemente seu pedido de atendimento..."
                      rows={3}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  {formError && (
                    <div className="text-red-500 text-xs flex items-center gap-1.5">
                      <AlertCircle size={13} /> {formError}
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-3">
                    <button
                      onClick={() => setActiveForm('options')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}
                    >
                      Voltar
                    </button>
                    <button
                      onClick={handleSendOtp}
                      disabled={loadingOtp}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {loadingOtp ? <Loader2 size={13} className="animate-spin" /> : 'Confirmar e Avançar'}
                    </button>
                  </div>
                </div>
              )}

              {activeForm === 'membership' && (
                <div className="space-y-4">
                  {/* Duas portas para o mesmo pedido: só o básico (a ficha vem
                      depois pelo WhatsApp) ou a ficha inteira agora. */}
                  <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                    {([
                      { id: 'basico', titulo: 'Dados básicos', sub: 'rápido, ficha depois' },
                      { id: 'ficha', titulo: 'Ficha completa', sub: 'já envio tudo agora' },
                    ] as const).map(t => (
                      <button
                        key={t.id}
                        onClick={() => { setMembershipTab(t.id); setFormError(''); }}
                        className={`rounded-lg py-2 px-2 text-center transition-colors ${
                          membershipTab === t.id
                            ? 'bg-emerald-600 text-white shadow'
                            : isDark ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        <span className="block text-xs font-bold">{t.titulo}</span>
                        <span className={`block text-[10px] ${membershipTab === t.id ? 'text-emerald-50' : 'text-slate-400'}`}>
                          {t.sub}
                        </span>
                      </button>
                    ))}
                  </div>

                  {membershipTab === 'ficha' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1.5">
                          WhatsApp *
                          <div className="group relative cursor-pointer text-slate-400 hover:text-emerald-500">
                            <Info size={13} />
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block w-48 p-2 rounded-lg bg-slate-900 border border-slate-700 text-[10px] text-slate-300 z-50 leading-relaxed shadow-lg">
                              🔐 Enviamos um código para confirmar que o número é seu.
                            </span>
                          </div>
                        </label>
                        <input
                          type="tel"
                          inputMode="tel"
                          value={phone}
                          onChange={(e) => setPhone(mascaraTelefone(e.target.value))}
                          placeholder="(19) 99999-9999"
                          className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                        />
                      </div>

                      <MembershipFullFormFields
                        form={ficha}
                        set={setFichaCampo}
                        patch={patchFicha}
                        isDark={isDark}
                        igrejas={igrejas}
                        carregandoIgrejas={carregandoIgrejas}
                        churchId={churchId}
                        onChurchId={setChurchId}
                        fotoPreview={fotoPreview}
                        onFoto={escolherFoto}
                        onRemoverFoto={removerFoto}
                      />

                      {formError && (
                        <div className="text-red-500 text-xs flex items-start gap-1.5">
                          <AlertCircle size={13} className="mt-0.5 flex-shrink-0" /> {formError}
                        </div>
                      )}

                      <div className="flex gap-2.5 pt-1">
                        <button
                          onClick={() => setActiveForm('options')}
                          className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}
                        >
                          Voltar
                        </button>
                        <button
                          onClick={handleSendOtp}
                          disabled={loadingOtp}
                          className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md"
                        >
                          {loadingOtp ? <Loader2 size={13} className="animate-spin" /> : 'Confirmar e Avançar'}
                        </button>
                      </div>
                    </>
                  ) : (
                  <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Nome Completo *</label>
                    <input
                      type="text"
                      value={visitorName}
                      onChange={(e) => setVisitorName(e.target.value)}
                      placeholder="Ex: João da Silva"
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1.5">
                      WhatsApp *
                      <div className="group relative cursor-pointer text-slate-400 hover:text-emerald-500">
                        <Info size={13} />
                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block w-48 p-2 rounded-lg bg-slate-900 border border-slate-700 text-[10px] text-slate-300 z-50 leading-relaxed shadow-lg">
                          🔐 Seus dados estão seguros e o contato é apenas para comunicação interna.
                        </span>
                      </div>
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(mascaraTelefone(e.target.value))}
                      placeholder="(19) 99999-9999"
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  {/* Campo obrigatório: sem ele handleSendOtp bloqueia o envio e
                      a pessoa fica sem saber onde escolher. */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Campo / Região *
                    </label>
                    <select
                      value={campoId}
                      onChange={(e) => setCampoId(e.target.value)}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    >
                      <option value="">Selecione o campo mais próximo</option>
                      {campos.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Sua adesão vai para a igreja sede desse campo.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-2">Estado Civil *</label>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 cursor-pointer text-sm">
                        <input
                          type="radio" checked={isMarried} onChange={() => setIsMarried(true)}
                          className="accent-emerald-600"
                        />
                        <span className={isDark ? 'text-white' : 'text-slate-700'}>Casado(a)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-sm">
                        <input
                          type="radio" checked={!isMarried} onChange={() => setIsMarried(false)}
                          className="accent-emerald-600"
                        />
                        <span className={isDark ? 'text-white' : 'text-slate-700'}>Solteiro(a)</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">De qual igreja evangélica você já participou?</label>
                    <select
                      value={selectedPastChurches[0] || ''}
                      onChange={(e) => setSelectedPastChurches(e.target.value ? [e.target.value] : [])}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    >
                      <option value="">Nenhuma / Nunca participei</option>
                      {COMMON_CHURCHES.map((ch) => (
                        <option key={ch} value={ch}>{ch}</option>
                      ))}
                      <option value="Outra">Outra (especificar na observação)</option>
                    </select>
                  </div>



                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Observações adicionais</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Alguma informação adicional que deseja compartilhar..."
                      rows={2}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  {formError && (
                    <div className="text-red-500 text-xs flex items-center gap-1.5">
                      <AlertCircle size={13} /> {formError}
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-3">
                    <button
                      onClick={() => setActiveForm('options')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}
                    >
                      Voltar
                    </button>
                    <button
                      onClick={handleSendOtp}
                      disabled={loadingOtp}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {loadingOtp ? <Loader2 size={13} className="animate-spin" /> : 'Confirmar e Avançar'}
                    </button>
                  </div>
                  </>
                  )}
                </div>
              )}

              {activeForm === 'otp' && (
                <div className="space-y-4 py-2">
                  <p className={`text-xs text-center leading-relaxed ${textSub}`}>
                    Enviamos um código de 6 dígitos via WhatsApp para:<br />
                    <strong className={textPrimary}>{phone}</strong>
                  </p>
                  
                  <div>
                    <input
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      maxLength={6}
                      className={`w-full tracking-[1.5em] text-center font-bold px-4 py-3 rounded-xl border text-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    />
                  </div>

                  {otpError && (
                    <div className="text-red-500 text-xs text-center flex items-center justify-center gap-1.5">
                      <AlertCircle size={13} /> {otpError}
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-3">
                    <button
                      onClick={() => setActiveForm(otpFlow)}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}
                    >
                      Voltar
                    </button>
                    <button
                      onClick={handleVerifyOtp}
                      disabled={loadingOtp || otpCode.length < 6}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {loadingOtp ? <Loader2 size={13} className="animate-spin" /> : 'Verificar código'}
                    </button>
                  </div>
                </div>
              )}

              {activeForm === 'scheduler' && (
                <div className="space-y-4">
                  <p className={`text-xs ${textSub} leading-relaxed`}>
                    Selecione uma data para a sua entrevista e atendimento na igreja.
                  </p>

                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1 text-xs">
                    {getAvailableDates().map((d) => {
                      const dateStr = d.toISOString().slice(0, 10);
                      const displayStr = d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
                      const active = scheduledDate === dateStr;
                      return (
                        <button
                          key={dateStr}
                          onClick={() => setScheduledDate(dateStr)}
                          className="flex items-center gap-2 p-2.5 rounded-xl border font-semibold text-left transition-colors"
                          style={active
                            ? { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: '#10b981', color: '#10b981' }
                            : { backgroundColor: 'transparent', borderColor: isDark ? '#334155' : '#e2e8f0', color: isDark ? '#cbd5e1' : '#475569' }
                          }
                        >
                          <Calendar size={14} className={active ? 'text-emerald-500' : 'text-slate-400'} />
                          {displayStr.toUpperCase()}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2.5 pt-3">
                    <button
                      onClick={() => setActiveForm('otp')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-600'}`}
                    >
                      Voltar
                    </button>
                    <button
                      onClick={() => handleConfirmSchedule(scheduledDate)}
                      disabled={loadingOtp || !scheduledDate}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {loadingOtp ? <Loader2 size={13} className="animate-spin" /> : 'Agendar Entrevista'}
                    </button>
                  </div>
                </div>
              )}

              {activeForm === 'success' && (
                <div className="flex flex-col items-center text-center py-6 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                    <Check size={28} />
                  </div>
                  <div>
                    <h3 className={`font-bold text-base mb-1.5 ${textPrimary}`}>Solicitação Confirmada!</h3>
                    <p className={`text-xs leading-relaxed max-w-sm ${textSub}`}>
                      {otpFlow === 'pastoral' ? (
                        'Recebemos sua solicitação de atendimento pastoral com sucesso. Em breve um pastor entrará em contato.'
                      ) : (
                        `Sua entrevista está agendada para: ${successInfo.date}.\n\nVocê está atualmente na posição #${successInfo.position} da fila de agendamentos.`
                      )}
                    </p>
                  </div>

                  <button
                    onClick={() => setShowFabModal(false)}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md"
                  >
                    Fechar
                  </button>
                </div>
              )}

              {activeForm === 'duplicate' && duplicateInfo && (
                <div className="flex flex-col items-center text-center py-6 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500">
                    <Clock size={28} />
                  </div>
                  <div>
                    <h3 className={`font-bold text-base mb-1.5 ${textPrimary}`}>
                      Seu pedido já está conosco
                    </h3>
                    <p className={`text-xs leading-relaxed max-w-sm ${textSub}`}>
                      {duplicateInfo.message}
                    </p>
                    <p className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-500 text-xs font-semibold">
                      Fase atual: {duplicateInfo.stage}
                    </p>
                  </div>

                  <button
                    onClick={() => setShowFabModal(false)}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md"
                  >
                    Entendi, fechar
                  </button>
                </div>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showMembroLogin && (
          <MembroProvider>
            <MembroLogin
              isDark={isDark}
              onClose={() => setShowMembroLogin(false)}
              onSuccess={() => { setShowMembroLogin(false); navigate('/membro/perfil'); }}
            />
          </MembroProvider>
        )}
      </AnimatePresence>

      {showPenielModal && (
        <PenielRegistrationModal
          isOpen={showPenielModal}
          onClose={() => setShowPenielModal(false)}
        />
      )}

      <ContabilidadeModal open={showContabilidade} onClose={() => setShowContabilidade(false)} />

      {/* Transição para /gf — um círculo nasce no ponto clicado e se expande
          até cobrir a tela ("bola abrindo"). A página de Grupos Familiares
          também é branca, então a navegação no fim da animação não gera
          nenhum "salto" de cor. Raio final em px (não %) para garantir que
          cobre até o canto mais distante do clique, em qualquer tamanho de tela. */}
      <AnimatePresence>
        {gfSliding && (() => {
          const raioFinal = Math.hypot(
            Math.max(gfOrigin.x, window.innerWidth - gfOrigin.x),
            Math.max(gfOrigin.y, window.innerHeight - gfOrigin.y),
          );
          return (
            <motion.div
              key="gf-slide"
              initial={{ clipPath: `circle(0px at ${gfOrigin.x}px ${gfOrigin.y}px)` }}
              animate={{ clipPath: `circle(${raioFinal}px at ${gfOrigin.x}px ${gfOrigin.y}px)` }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => navigate('/gf')}
              className="fixed inset-0 z-[100] bg-white flex items-center justify-center"
            >
              <div className="w-14 h-14 rounded-full border-2 flex items-center justify-center animate-pulse"
                style={{ borderColor: '#f59e0b', background: 'rgba(245,158,11,0.1)' }}>
                <HomeIcon className="w-6 h-6" style={{ color: '#f59e0b' }} />
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Modal do versículo — abre ao clicar em "Leia" ao lado de João 3:16 */}
      <AnimatePresence>
        {showVerseModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowVerseModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`relative w-full max-w-md rounded-2xl border p-7 shadow-2xl z-10 ${modalBg}`}
            >
              <button
                onClick={() => setShowVerseModal(false)}
                className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:bg-slate-500/10 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 mb-5">
                <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: `${accent}1f` }}>
                  <BookOpen className="w-5 h-5" style={{ color: accent }} />
                </div>
                <span className={`text-sm font-bold tracking-wide ${textPrimary}`}>{cfg.verseRef}</span>
              </div>

              <p className={`text-lg md:text-xl leading-relaxed font-light italic ${textPrimary}`}>
                &ldquo;{cfg.verseText}&rdquo;
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

