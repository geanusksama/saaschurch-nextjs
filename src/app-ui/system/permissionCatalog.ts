export type Action = 'view' | 'create' | 'edit' | 'delete';
export type ProfileKey = 'master' | 'admin' | 'campo' | 'church';

export interface ModulePermission {
  view: Record<ProfileKey, boolean>;
  create: Record<ProfileKey, boolean>;
  edit: Record<ProfileKey, boolean>;
  delete: Record<ProfileKey, boolean>;
}

export interface PermissionModule {
  group: string;
  name: string;
  key: string;
  permissions: ModulePermission;
}

const full = (): Record<ProfileKey, boolean> => ({ master: true, admin: true, campo: true, church: true });
const admin = (): Record<ProfileKey, boolean> => ({ master: true, admin: true, campo: false, church: false });
const mngr = (): Record<ProfileKey, boolean> => ({ master: true, admin: true, campo: true, church: false });
const none = (): Record<ProfileKey, boolean> => ({ master: false, admin: false, campo: false, church: false });
const master = (): Record<ProfileKey, boolean> => ({ master: true, admin: false, campo: false, church: false });

function mkPerms(
  view: Record<ProfileKey, boolean>,
  create: Record<ProfileKey, boolean>,
  edit: Record<ProfileKey, boolean>,
  remove: Record<ProfileKey, boolean>,
): ModulePermission {
  return { view, create, edit, delete: remove };
}

export const DEFAULT_PERMISSION_MODULES: PermissionModule[] = [
  // ── Principal ────────────────────────────────────────────────────────────
  { group: 'Principal', name: 'Dashboard',         key: 'dashboard',    permissions: mkPerms(full(), none(), none(), none()) },
  { group: 'Principal', name: 'Notificações',      key: 'notifications', permissions: mkPerms(full(), none(), none(), none()) },
  { group: 'Principal', name: 'Caixa de Entrada',  key: 'inbox',        permissions: mkPerms(full(), none(), none(), none()) },

  // ── Secretaria ───────────────────────────────────────────────────────────
  { group: 'Secretaria', name: 'Lista de Membros',       key: 'members',           permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Perfil do Membro',       key: 'member_profile',    permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Importação de Membros',  key: 'member_import',     permissions: mkPerms(admin(), admin(), admin(), admin()) },
  // Campanhas: formulários dinâmicos enviados aos membros. `edit` é o que
  // libera aprovar/reprovar uma resposta (a aprovação grava no cadastro).
  { group: 'Secretaria', name: 'Campanhas',              key: 'secretaria_campanhas', permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  // "Quero ser Membro": pedidos de adesão vindos do portal público.
  // Dividia a chave com `members`, então não dava para liberar (ou tirar) a
  // avaliação das fichas sem mexer no acesso à lista de membros inteira.
  //  view   → ver a lista de solicitações
  //  edit   → aprovar/reprovar a ficha (a aprovação cria o membro com ROL)
  //  create → reenviar o link da ficha pelo WhatsApp
  { group: 'Secretaria', name: 'Quero ser Membro',       key: 'membership_requests', permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Serviços e Ocorrências', key: 'services',          permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Requerimentos',          key: 'requirements',      permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Batismo',                key: 'baptism',           permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Consagração',            key: 'consecration',      permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Ler QR Code',            key: 'qr_reader',         permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Transferência',          key: 'transfer',          permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Credenciais',            key: 'credentials',       permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Modelos de Credencial',  key: 'credential_models', permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Relatórios',             key: 'reports',           permissions: mkPerms(full(), mngr(), mngr(), mngr()) },
  { group: 'Secretaria', name: 'Documentos (Word)',      key: 'word_docs',         permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Mala Direta (Word)',     key: 'word_mailmerge',    permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Presença Facial',        key: 'attendance',        permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Gerar Ticket',           key: 'presence_tickets',  permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Secretaria', name: 'Aniversariantes',        key: 'birthdays',         permissions: mkPerms(full(), none(), none(), none()) },
  { group: 'Secretaria', name: 'Igrejas',                key: 'churches',          permissions: mkPerms(admin(), admin(), admin(), admin()) },
  { group: 'Secretaria', name: 'Pipeline (Secretaria)', key: 'crm_pipeline',      permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Secretaria', name: 'Configurar Pipelines',  key: 'pipeline_config',   permissions: mkPerms(admin(), admin(), admin(), admin()) },

  // ── Gestão de Culto ──────────────────────────────────────────────────────
  // Fechamento pós-culto com aprovação em cascata. Ver
  // docs/modules/gestao-culto/SPEC.md.
  //
  // Estas chaves só decidem se a TELA abre. Quem vê qual bloco e quem pode
  // aprovar é a matriz de posições (culto_posicoes), aplicada no servidor por
  // src/lib/cultoScope.ts — permissão de tela não substitui escopo.
  // NASCEM FECHADAS: só o master enxerga até que o administrador libere a chave
  // para a FUNÇÃO (role) ou para o usuário na matriz de permissões. Módulo novo
  // liberado por padrão apareceria de uma vez para os 262 usuários de igreja.
  { group: 'Gestão de Culto', name: 'Gestão de Culto',   key: 'culto_gestao',   permissions: mkPerms(master(), master(), master(), master()) },
  { group: 'Gestão de Culto', name: 'Lançar dados de culto', key: 'culto_lancar', permissions: mkPerms(master(), master(), master(), master()) },
  { group: 'Gestão de Culto', name: 'Posições do Culto', key: 'culto_posicoes', permissions: mkPerms(master(), master(), master(), master()) },

  // ── Gestão Pastoral ──────────────────────────────────────────────────────
  { group: 'Gestão Pastoral', name: 'Gestão',                key: 'pastoral_visits',   permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Gestão Pastoral', name: 'Discipulado',           key: 'discipleship',       permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Gestão Pastoral', name: 'Relatórios Pastorais',  key: 'pastoral_reports',  permissions: mkPerms(full(), mngr(), mngr(), mngr()) },
  { group: 'Gestão Pastoral', name: 'Aconselhamentos',       key: 'counseling',         permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão Pastoral', name: 'Pedidos de Oração',     key: 'prayer_requests',   permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Gestão Pastoral', name: 'Follow-up',             key: 'followup',           permissions: mkPerms(full(), full(), full(), admin()) },

  // ── Engajamento ──────────────────────────────────────────────────────────
  // Presença nas fotos do Instagram da igreja (rostos reconhecidos + marcações),
  // comparada entre períodos. Rosto é dado biométrico (LGPD art. 11).
  // Ver docs/modules/engajamento/SPEC.md. NASCE FECHADO: só o master vê até o
  // administrador liberar para a função, o grupo ou o usuário — a tela junta
  // presença em culto (dado de convicção religiosa) com nome e telefone.
  { group: 'Engajamento', name: 'Relatório de presença',   key: 'engajamento',           permissions: mkPerms(master(), master(), master(), master()) },
  { group: 'Engajamento', name: 'Fotos e marcações',       key: 'engajamento_fotos',     permissions: mkPerms(master(), master(), master(), master()) },
  { group: 'Engajamento', name: 'Pessoas (rostos)',        key: 'engajamento_pessoas',   permissions: mkPerms(master(), master(), master(), master()) },
  { group: 'Engajamento', name: 'Conta do Instagram',      key: 'engajamento_instagram', permissions: mkPerms(master(), master(), master(), master()) },

  // ── Ministérios ──────────────────────────────────────────────────────────
  { group: 'Ministérios', name: 'Todos os Ministérios', key: 'ministries',     permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Ministérios', name: 'Equipes / Escalas',    key: 'ministry_teams', permissions: mkPerms(full(), full(), full(), admin()) },

  // ── GF (Grupos Familiares) ────────────────────────────────────────────────
  { group: 'GF (Grupos Familiares)', name: 'Todos os GF',          key: 'cells',       permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'GF (Grupos Familiares)', name: 'Anexar Pessoas ao GF', key: 'cell_group_members', permissions: mkPerms(full(), full(), full(), admin()) }, // edit = anexar, delete = remover

  // ── Patrimônio ───────────────────────────────────────────────────────────
  { group: 'Patrimônio', name: 'Bens e Patrimônio',      key: 'assets',           permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Patrimônio', name: 'Inventário de Patrimônio', key: 'asset_inventory', permissions: mkPerms(full(), mngr(), mngr(), admin()) },

  // ── Comunicação ──────────────────────────────────────────────────────────
  { group: 'Comunicação', name: 'WhatsApp',                   key: 'whatsapp',              permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Comunicação', name: 'WhatsApp Campanhas/Broadcast', key: 'whatsapp_campaigns',  permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Comunicação', name: 'E-mail Campanhas',           key: 'email_campaigns',       permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Comunicação', name: 'SMS',                        key: 'sms',                   permissions: mkPerms(mngr(), mngr(), none(), none()) },

  // ── Eventos ───────────────────────────────────────────────────────────────
  { group: 'Eventos', name: 'Agenda',     key: 'events',      permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Eventos', name: 'Pão Diário', key: 'daily_bread', permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Eventos', name: 'Ingressos',  key: 'tickets',     permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Eventos', name: 'Check-in',   key: 'checkin',     permissions: mkPerms(full(), full(), full(), admin()) },

  // ── Peniel ────────────────────────────────────────────────────────────────
  { group: 'Peniel', name: 'Gestão Peniel',   key: 'peniel',          permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Peniel', name: 'Check-in (QR)',   key: 'peniel_checkin',  permissions: mkPerms(mngr(), none(), mngr(), none()) },

  // ── App Móvel ─────────────────────────────────────────────────────────────
  { group: 'App Móvel', name: 'Dashboard App',        key: 'app_dashboard',    permissions: mkPerms(full(),  none(),  none(),  none()) },
  { group: 'App Móvel', name: 'Eventos com Ingressos', key: 'app_events',       permissions: mkPerms(full(),  mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Pedidos de Ingressos',  key: 'app_orders',       permissions: mkPerms(full(),  none(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Check-in QR Code',      key: 'app_checkin',      permissions: mkPerms(full(),  none(),  full(),  admin()) },
  { group: 'App Móvel', name: 'Reembolsos',             key: 'app_refunds',      permissions: mkPerms(full(),  none(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Programação da Sede',   key: 'app_hq_schedule',  permissions: mkPerms(full(),  mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Como Chegar (Acesso)',  key: 'app_hq_access',    permissions: mkPerms(full(),  mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Cadastros no App',      key: 'app_registrations', permissions: mkPerms(full(), none(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Mídia / Pregações',     key: 'app_media',          permissions: mkPerms(full(), mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Notificações App',      key: 'app_notifications',  permissions: mkPerms(full(), mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'Feed do App',           key: 'app_feed',           permissions: mkPerms(full(), mngr(),  mngr(),  admin()) },
  { group: 'App Móvel', name: 'CMS Departamentos',     key: 'cms_departments',    permissions: mkPerms(full(), mngr(),  mngr(),  admin()) },

  // ── Mobile (App Igreja v3 — menu "Mobile", src/app-ui/mobile) ─────────────
  // Secretaria e tesouraria abrem para o perfil igreja: a API mostra a ele só
  // o que é da própria igreja. O resto é conteúdo do campo inteiro.
  { group: 'Mobile', name: 'Painel do app',          key: 'mobile_painel',      permissions: mkPerms(full(), none(), none(), none()) },
  { group: 'Mobile', name: 'Secretaria do app',      key: 'mobile_secretaria',  permissions: mkPerms(full(), none(), full(), none()) },
  { group: 'Mobile', name: 'Dízimos e ofertas do app', key: 'mobile_tesouraria', permissions: mkPerms(full(), none(), full(), none()) },
  { group: 'Mobile', name: 'Pedidos e ingressos',    key: 'mobile_pedidos',     permissions: mkPerms(mngr(), none(), mngr(), none()) },
  { group: 'Mobile', name: 'Eventos do app',         key: 'mobile_eventos',     permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Notícias do app',        key: 'mobile_noticias',    permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Cultos (vídeos e áudios)', key: 'mobile_midias',    permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Pão diário do app',      key: 'mobile_pao_diario',  permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Loja do app',            key: 'mobile_loja',        permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'EBD e jogos do app',     key: 'mobile_ebd',         permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Diário da EBD',          key: 'mobile_ebd_diario',  permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Igreja e liderança (app)', key: 'mobile_comunidade', permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Mobile', name: 'Avisos do app',          key: 'mobile_alertas',     permissions: mkPerms(mngr(), mngr(), none(), mngr()) },
  { group: 'Mobile', name: 'Contas do app',          key: 'mobile_membros',     permissions: mkPerms(mngr(), none(), mngr(), none()) },
  { group: 'Mobile', name: 'Configurações do app',   key: 'mobile_config',      permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },

  // ── (Contatos / Leads - futuro CRM) ─────────────────────────────────────
  { group: 'Secretaria', name: 'Contatos / Leads',      key: 'crm_leads',      permissions: mkPerms(full(), mngr(), mngr(), admin()) },

  // ── Finanças ─────────────────────────────────────────────────────────────
  // Tesouraria (geral) fica bloqueada para church também via canViewItem em AppUI.tsx
  { group: 'Finanças', name: 'Livro Caixa',            key: 'cashbook',        permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Finanças', name: 'Lançamentos',             key: 'finance_entries', permissions: mkPerms(full(), full(), full(), admin()) },
  { group: 'Finanças', name: 'Fluxo de Caixa',         key: 'cash_flow',       permissions: mkPerms(full(), mngr(), none(), none()) },
  // Fechamento do Caixa: saldo que passa de um mês para o outro, fechar/estornar
  // o mês e saldo de implantação. A igreja vê o próprio saldo; fechar e
  // estornar são do campo para cima (como abrir/fechar no Fluxo de Caixa).
  { group: 'Finanças', name: 'Fechamento do Caixa',    key: 'fechamento_caixa', permissions: mkPerms(full(), mngr(), mngr(), mngr()) },
  // Extrato Bancário: o tesoureiro da igreja importa o extrato da conta dela
  // e concilia com o livro caixa. `create` importa e lança; `edit` concilia.
  { group: 'Finanças', name: 'Extrato Bancário',       key: 'extrato_bancario', permissions: mkPerms(full(), full(), full(), admin()) },
  // Perfis de papel/impressora (recibo, carteirinha, etiquetas). Valem para o
  // campo inteiro, então alterar é do campo para cima.
  { group: 'Finanças', name: 'Configuração de Impressão', key: 'config_impressao', permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Finanças', name: 'Planilhas',               key: 'spreadsheets',    permissions: mkPerms(full(), mngr(), mngr(), admin()) },
  { group: 'Finanças', name: 'Tesouraria (geral)',      key: 'finance',         permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  // Contas a Pagar. `view` abre a tela e os relatórios; `create` lança conta;
  // `edit` altera dados cadastrais; `delete` cancela a conta.
  { group: 'Finanças', name: 'Contas a Pagar',          key: 'contas_pagar',           permissions: mkPerms(full(), full(), mngr(), mngr()) },
  // Aprovar conta acima da alçada e registrar/estornar pagamento são da
  // tesouraria — separados de quem só lança a conta.
  { group: 'Finanças', name: 'Aprovar Contas a Pagar',  key: 'contas_pagar_aprovar',   permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Finanças', name: 'Pagar Contas a Pagar',    key: 'contas_pagar_pagar',     permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  // Blocos de numeração de dízimo. Fechada para o perfil igreja nas QUATRO
  // ações, inclusive `view`: quem ENTREGA o talão não pode ser quem o recebe.
  // O tesoureiro usa os números na tela de Lançamento — que confere contra o
  // bloco da igreja dele sem depender desta chave —, mas a gestão do talão
  // (cadastrar, exigir, excluir e até consultar a cartela das outras) é do
  // campo para cima. Quem quiser abrir para uma igreja específica marca na
  // matriz de permissão; o padrão é vir desmarcado.
  { group: 'Finanças', name: 'Blocos de Numeração',     key: 'dizimo_blocos',          permissions: mkPerms(mngr(), mngr(), mngr(), mngr()) },
  { group: 'Finanças', name: 'Relatórios Financeiros', key: 'finance_reports', permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Finanças', name: 'Painel Executivo Financeiro', key: 'finance_executive', permissions: mkPerms(mngr(), mngr(), none(), none()) },
  // Assistentes de IA: a tela lê livro caixa e membros de todo o campo, então
  // nasce fechada — só master. Os demais perfis só passam a ver o item no menu
  // se alguém liberar explicitamente na matriz de permissões.
  { group: 'Finanças', name: 'Assistentes de IA',       key: 'ai_assistants',   permissions: mkPerms(master(), master(), master(), master()) },

  // ── Banco / Santander ────────────────────────────────────────────────────
  // Acesso restrito: master, admin e campo — church NÃO tem acesso
  { group: 'Banco Santander', name: 'Visualizar Movimentos',        key: 'santander_view',     permissions: mkPerms(mngr(), none(), none(), none()) },
  { group: 'Banco Santander', name: 'Configurar Credenciais',       key: 'santander_config',   permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Banco Santander', name: 'Consultar / Sincronizar API',  key: 'santander_sync',     permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Banco Santander', name: 'Importar FEBRABAN 240',        key: 'santander_import',   permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Banco Santander', name: 'Conciliar Movimentos',         key: 'santander_conciliar', permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  { group: 'Banco Santander', name: 'Lançar no Livro Caixa',        key: 'santander_lancar',   permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  { group: 'Banco Santander', name: 'Ignorar Movimentos',           key: 'santander_ignorar',  permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Banco Santander', name: 'Exportar Dados',               key: 'santander_export',   permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Banco Santander', name: 'Log de Auditoria Santander',   key: 'santander_audit',    permissions: mkPerms(admin(), admin(), none(), none()) },

  // ── Gestão EBD ───────────────────────────────────────────────────────────
  { group: 'Gestão EBD', name: 'Dashboard EBD',          key: 'ebd_dashboard',    permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão EBD', name: 'Cadastros EBD',           key: 'ebd_cadastros',    permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  { group: 'Gestão EBD', name: 'Estoque EBD',             key: 'ebd_estoque',      permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  { group: 'Gestão EBD', name: 'Separação / Entrega',     key: 'ebd_entrega',      permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão EBD', name: 'Financeiro EBD',          key: 'ebd_financeiro',   permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão EBD', name: 'Negociações / Acordos',   key: 'ebd_negociacoes',  permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão EBD', name: 'Histórico EBD',           key: 'ebd_historico',    permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  { group: 'Gestão EBD', name: 'Relatórios EBD',          key: 'ebd_relatorios',   permissions: mkPerms(mngr(), mngr(), mngr(), admin()) },
  // Bloqueado por padrão (decisão do dono, 09/11/2026): libera-se pela matriz de permissões.
  { group: 'Conamad', name: 'Conamad', key: 'conamad', permissions: mkPerms(master(), none(), none(), none()) },

  // ── Pagamentos / Stripe ───────────────────────────────────────────────────
  { group: 'Pagamentos', name: 'Dashboard Pagamentos',    key: 'stripe_dashboard',      permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Pagamentos', name: 'Transações',               key: 'stripe_transacoes',     permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Pagamentos', name: 'Assinaturas',              key: 'stripe_assinaturas',    permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Pagamentos', name: 'Reembolsos',               key: 'stripe_reembolsos',     permissions: mkPerms(mngr(), mngr(), none(), none()) },
  { group: 'Pagamentos', name: 'Config. Stripe',           key: 'stripe_config',         permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Pagamentos', name: 'Meus Pagamentos (App)',    key: 'stripe_meus_pagamentos', permissions: mkPerms(full(), full(), full(), full()) },
  // Asaas (src/app-ui/asaas) — uma chave por tela; a API confere a mesma chave.
  { group: 'Pagamentos', name: 'Asaas · Visão geral',             key: 'asaas_visao',        permissions: mkPerms(mngr(), none(), none(), none()) },
  // criar = gerar cobrança, marcar recebido em dinheiro e cancelar a cobrança que acabou de gerar
  { group: 'Pagamentos', name: 'Asaas · Cobrança rápida',         key: 'asaas_cobrar',       permissions: mkPerms(mngr(), mngr(), none(), none()) },
  // excluir = estornar e cancelar cobrança
  { group: 'Pagamentos', name: 'Asaas · Contribuições e vendas',  key: 'asaas_vendas',       permissions: mkPerms(mngr(), mngr(), none(), admin()) },
  // editar = pausar/retomar/alterar valor; excluir = cancelar a recorrência
  { group: 'Pagamentos', name: 'Asaas · Recorrências',            key: 'asaas_recorrencias', permissions: mkPerms(mngr(), none(), mngr(), admin()) },
  { group: 'Pagamentos', name: 'Asaas · Links e campanhas',       key: 'asaas_links',        permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  // saldo e extrato da conta inteira
  { group: 'Pagamentos', name: 'Asaas · Financeiro da conta',     key: 'asaas_financeiro',   permissions: mkPerms(admin(), none(), none(), none()) },
  { group: 'Configurações', name: 'Pagamentos Asaas (chave e webhook)', key: 'asaas_config', permissions: mkPerms(admin(), admin(), admin(), admin()) },
  // ElevenLabs (src/components/app-ui/system/ElevenLabsConfig.tsx) — voz do agente de IA no WhatsApp
  { group: 'Configurações', name: 'ElevenLabs (voz do agente)', key: 'elevenlabs_config', permissions: mkPerms(admin(), admin(), admin(), admin()) },
  // Rastreador do site público (src/components/app-ui/system/RastreadorSitePainel.tsx)
  { group: 'Configurações', name: 'Rastreador do site', key: 'site_rastreio', permissions: mkPerms(admin(), none(), none(), none()) },

  { group: 'Comunicação', name: 'WhatsApp Oficial (Meta)', key: 'whatsapp_oficial', permissions: mkPerms(admin(), admin(), admin(), admin()) },
  // Configuração central do app da Meta: só master (tem chave secreta e o interruptor das igrejas).
  { group: 'Sistema', name: 'Meta – App oficial', key: 'meta_app', permissions: mkPerms(master(), master(), master(), master()) },

  // ── Comunicação — WhatsApp (sub-permissões) ──────────────────────────────
  {
    group: 'Comunicação',
    name: 'Instâncias WhatsApp',
    key: 'whatsapp_instances',
    // Só master (pedido do dono, 01/11/2026): a tela mostra token, QR e webhook
    // do número da igreja. Outro perfil só com a permissão liberada no grupo.
    permissions: mkPerms(master(), master(), master(), master()),
  },
  {
    group: 'Comunicação',
    name: 'Caixa de Entrada WhatsApp',
    key: 'whatsapp_inbox',
    // Exclusivo do master: as conversas trazem dados pessoais de quem escreve
    // para a igreja, entao nenhum outro perfil enxerga a tela.
    permissions: mkPerms(master(), master(), master(), master()),
  },
  {
    group: 'Comunicação',
    name: 'Envio Automático WhatsApp',
    key: 'whatsapp_send',
    permissions: mkPerms(
      { master: true, admin: true, campo: true, church: true },
      { master: true, admin: true, campo: true, church: true },
      { master: true, admin: true, campo: true, church: true },
      { master: false, admin: false, campo: false, church: false },
    ),
  },

  // ── Sistema ───────────────────────────────────────────────────────────────
  { group: 'Sistema', name: 'Usuários',          key: 'system_users',    permissions: mkPerms(mngr(), mngr(), mngr(), none()) },
  {
    group: 'Sistema',
    name: 'Senha dos Campos',
    key: 'campo_passwords',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  {
    group: 'Sistema',
    name: 'Funções',
    key: 'system_roles',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  // Grupos de usuários (modelo Active Directory): regras granulares e igrejas
  // por grupo. Nasce só para o master, como Funções e a Matriz.
  // Ver docs/modules/permissoes-granulares/SPEC.md.
  {
    group: 'Sistema',
    name: 'Grupos de Usuários',
    key: 'system_grupos_usuarios',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  {
    group: 'Sistema',
    name: 'Permissões (Matriz)',
    key: 'system_permissions',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  { group: 'Sistema', name: 'Configurações (página)', key: 'system_settings', permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Sistema', name: 'Log de Auditoria',        key: 'audit_log',      permissions: mkPerms(master(), master(), none(), none()) },
  // "Perguntar à IA", dentro da Central de Ajuda. Fica na matriz para poder ser
  // liberado caso a caso, mas nasce só para o master: a IA responde a partir da
  // documentação e o custo da chamada é por pergunta.
  //  view → mostra os botões que abrem o modo IA (e o próprio modo)
  { group: 'Sistema', name: 'Perguntar à IA (Ajuda)',  key: 'help_ai',        permissions: mkPerms(master(), none(), none(), none()) },
  {
    group: 'Sistema',
    name: 'Integrações / API',
    key: 'integrations',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },

  // ── Configurações (cards da página de Configurações do Sistema) ───────────
  // Geral
  { group: 'Configurações', name: 'Informações da Igreja',      key: 'settings_church_info',     permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'Marca e Aparência',           key: 'settings_branding',         permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'Home Pública',                key: 'settings_home_publica',     permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'Datas Comemorativas',         key: 'settings_datas_comemorativas', permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'Localização e Idioma',        key: 'settings_localization',     permissions: mkPerms(admin(), none(), admin(), none()) },
  // Segurança
  { group: 'Configurações', name: 'Configurações de Segurança',  key: 'settings_security',         permissions: mkPerms(admin(), none(), admin(), none()) },
  {
    group: 'Configurações',
    name: 'Chaves de API',
    key: 'settings_api_keys',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  // Notificações
  { group: 'Configurações', name: 'Preferências de Notificação', key: 'settings_notifications',   permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'Templates de Notificação',    key: 'settings_templates',        permissions: mkPerms(admin(), admin(), admin(), admin()) },
  // Comunicação (configs)
  { group: 'Configurações', name: 'Configurações de Email',      key: 'settings_email_config',     permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'WhatsApp Business Config',    key: 'settings_whatsapp_config',  permissions: mkPerms(admin(), none(), admin(), none()) },
  { group: 'Configurações', name: 'SMS Config',                  key: 'settings_sms_config',       permissions: mkPerms(admin(), none(), admin(), none()) },
  // View liberada pra todo profileType na matriz — o filtro real de quem enxerga é a
  // FUNÇÃO (roleName): só "tesouraria" além de master/admin, "secretaria" nunca (ver
  // podeAcessarContabilidadeAgendamento em contabilidadeAgendamentoService.ts e o filtro
  // extra em SystemSettings.tsx).
  { group: 'Configurações', name: 'Contabilidade — Agendamento', key: 'contabilidade_agendamentos', permissions: mkPerms(full(), none(), full(), none()) },
  // Integrações (configs)
  {
    group: 'Configurações',
    name: 'Webhooks',
    key: 'settings_webhooks',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  {
    group: 'Configurações',
    name: 'API (docs e acesso)',
    key: 'settings_api',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  // Dados
  { group: 'Configurações', name: 'Importação de Dados',         key: 'settings_import',           permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Exportação de Dados',         key: 'settings_export',           permissions: mkPerms(admin(), admin(), none(), none()) },
  {
    group: 'Configurações',
    name: 'Backup',
    key: 'settings_backup',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },
  // Listas auxiliares (dropdowns) — CRUD genérico, ver src/lib/lookupRegistry.ts
  { group: 'Configurações', name: 'Plano de Contas',        key: 'settings_chart_of_accounts',      permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Formas de Pagamento',    key: 'settings_payment_methods',        permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Tipos de Documento',     key: 'settings_document_types',         permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Centros de Custo',       key: 'settings_cost_centers',           permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Bancos',                 key: 'settings_bancos',                 permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Departamentos',          key: 'settings_departamentos',          permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Tipos de Credor',        key: 'settings_tipos_credor',           permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Naturezas de Despesa',   key: 'settings_naturezas_despesa',      permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Tipos de Departamento',  key: 'settings_tipos_departamento',     permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Tipos de Conta Bancária', key: 'settings_tipos_conta_bancaria',  permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Funções da Igreja',      key: 'settings_church_functions',       permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Títulos Eclesiásticos',  key: 'settings_ecclesiastical_titles',  permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Zonas',                  key: 'settings_zonas',                  permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Regionais',              key: 'settings_regionais',              permissions: mkPerms(admin(), admin(), none(), none()) },
  { group: 'Configurações', name: 'Campos',                 key: 'settings_campos',                 permissions: mkPerms(admin(), admin(), none(), none()) },
  // Documentação Técnica
  {
    group: 'Configurações',
    name: 'Documentação Técnica',
    key: 'settings_docs',
    permissions: mkPerms(
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
      { master: true, admin: false, campo: false, church: false },
    ),
  },

  // ── Telas sem trava no menu (raízes da árvore de permissões) ──────────────
  // Estas telas abrem hoje para qualquer usuário logado (nenhum item do menu
  // guarda a rota) ou são compartilhadas por dois menus. Cada área vira uma
  // raiz da árvore para os botões dela poderem ser liberados/bloqueados por
  // grupo. LIBERADAS para todos os perfis e em OPT_OUT_PERMISSION_KEYS: fora de
  // grupo nada muda. Não reaproveitam app_* porque 61 usuários da adcampinas
  // têm app_*.view bloqueado explicitamente — os botões sumiriam para eles.
  // Ver docs/modules/permissoes-granulares/SPEC.md (D10).
  { group: 'Principal',       name: 'Moldura do painel (cabeçalho, busca, chat e atalhos)', key: 'tela_moldura',             permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'App Móvel',       name: 'App — gestão (pedidos, eventos, inscrições, feed…)',  key: 'tela_app',                 permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'App Móvel',       name: 'Site / CMS (construtor, produtos, departamentos)',     key: 'tela_cms',                 permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Secretaria',      name: 'CRM (leads, pipeline e prospecção)',                   key: 'tela_crm',                 permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Secretaria',      name: 'Credenciais — modelos e solicitações (fora do menu)',  key: 'tela_credenciais',         permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Gestão de Culto', name: 'Registro do culto (Gestão e Lançar culto)',            key: 'tela_culto_registro',      permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Gestão Pastoral', name: 'Pastoral — visitas, aconselhamento e oração (fora do menu)', key: 'tela_pastoral',      permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Ministérios',     name: 'Ministérios — detalhe (fora do menu)',                 key: 'tela_ministerios',         permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'GF (Grupos Familiares)', name: 'GF — lista e formulário (fora do menu)',         key: 'tela_gf',                  permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Patrimônio',      name: 'Patrimônio — detalhe e formulário (fora do menu)',     key: 'tela_patrimonio',          permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Comunicação',     name: 'Comunicação — WhatsApp e e-mail (fora do menu)',       key: 'tela_comunicacao',         permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Eventos',         name: 'Eventos — detalhe (fora do menu)',                     key: 'tela_eventos',             permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Mobile',          name: 'Mobile — editor de recursos e jogos',                  key: 'tela_mobile_recursos',     permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Finanças',        name: 'Lançamento e recibo (Livro Caixa e Lançamentos)',      key: 'tela_lancamento_recibo',   permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Finanças',        name: 'Finanças — telas antigas (fora do menu)',              key: 'tela_financas',            permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Finanças',        name: 'Assistentes de IA (pela Central de Configurações)',    key: 'tela_assistentes_ia',      permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Pagamentos / Stripe', name: 'Stripe — assinaturas e reembolsos (fora do menu)', key: 'tela_stripe',              permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Sistema',         name: 'Cadastros auxiliares (Central de Configurações)',      key: 'tela_cadastros_auxiliares', permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Sistema',         name: 'Importar e exportar dados',                            key: 'tela_import_export',       permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Sistema',         name: 'Permissões — árvore e busca de membro',                key: 'tela_permissoes',          permissions: mkPerms(full(), full(), full(), full()) },
  { group: 'Sistema',         name: 'Sistema — tela antiga (fora do menu)',                 key: 'tela_sistema_antiga',      permissions: mkPerms(full(), full(), full(), full()) },
];

/**
 * Chaves com semântica "opt-out": permitidas pelo padrão do perfil até que
 * exista uma sobrescrita EXPLÍCITA marcando vermelho.
 *
 * Por que existe: um usuário com FUNÇÃO (role) atribuída tem as permissões
 * tratadas como whitelist em usePermissions — tudo que não está na lista de
 * sobrescritas é negado. Quando uma chave nova entra no catálogo, nenhuma role
 * antiga a contém, então o recurso desaparece para esses usuários sem ninguém
 * ter pedido isso. Para recursos que já estavam visíveis para todos em produção
 * (caso do chat interno) esse desaparecimento é uma regressão, não uma decisão.
 *
 * Só entram aqui chaves de recursos "ambientais" (não são telas/rotas do menu),
 * que eram liberados para todo mundo antes de ganharem controle na matriz.
 * Bloquear continua possível: basta marcar vermelho na tela do usuário.
 */
export const OPT_OUT_PERMISSION_KEYS = new Set<string>([
  // Raízes das telas sem trava no menu: abriam para todos antes de ganharem
  // controle — continuam abrindo para quem não está em grupo.
  ...DEFAULT_PERMISSION_MODULES.filter((m) => m.key.startsWith('tela_')).map((m) => m.key),
]);

/**
 * Mescla uma matriz salva (do banco/localStorage, possivelmente desatualizada)
 * com o catálogo atual: todos os módulos do catálogo ficam presentes (módulos
 * novos como Peniel entram com seus padrões), preservando os valores salvos
 * onde a key existir. Garante que novos módulos sejam exibidos e controláveis
 * sem exigir um re-save manual da matriz.
 */
export function mergeModules(saved?: PermissionModule[] | null): PermissionModule[] {
  if (!saved || !Array.isArray(saved)) return [...DEFAULT_PERMISSION_MODULES];
  const savedByKey = new Map(saved.map((m) => [m.key, m]));
  return DEFAULT_PERMISSION_MODULES.map((def) => savedByKey.get(def.key) ?? def);
}

export const ROLE_PERMISSION_ACTIONS: { key: Action; label: string }[] = [
  { key: 'view', label: 'Ver' },
  { key: 'create', label: 'Criar' },
  { key: 'edit', label: 'Editar' },
  { key: 'delete', label: 'Excluir' },
];

export const ROLE_PERMISSION_CATEGORIES = Array.from(
  DEFAULT_PERMISSION_MODULES.reduce((categories, module) => {
    if (!categories.has(module.group)) {
      categories.set(module.group, []);
    }

    const entries = ROLE_PERMISSION_ACTIONS.map((action) => ({
      id: `${module.key}.${action.key}`,
      name: `${action.label} ${module.name}`,
    }));

    categories.get(module.group)?.push(...entries);
    return categories;
  }, new Map<string, { id: string; name: string }[]>()),
).map(([name, permissions]) => ({ name, permissions }));

export const PERMISSION_GROUPS = Array.from(new Set(DEFAULT_PERMISSION_MODULES.map((module) => module.group)));