/**
 * Kit de modelos iniciais do número oficial (spec 2026-12-05 §3.5). Cada um abre no editor
 * de modelo para a igreja revisar antes de mandar à Meta; nada é enviado sozinho.
 * A Meta decide a categoria final na análise. O nome da igreja vai como texto livre ({{2}}):
 * o nome no cadastro das igrejas traz código ("01-011-003 - INDAIATUBA"), que não cabe num parabéns.
 */
import type { RascunhoModelo } from './modelos'

export type ModeloInicial = { titulo: string; descricao: string; rascunho: RascunhoModelo }

const SAIR = 'Responda SAIR para não receber mais.'

export const MODELOS_INICIAIS: ModeloInicial[] = [
  {
    titulo: 'Feliz aniversário',
    descricao: 'Parabéns aos aniversariantes (manual ou automático).',
    rascunho: {
      nome: 'aniversario',
      categoria: 'MARKETING',
      corpo:
        'Olá, {{1}}! 🎉 A {{2}} deseja a você um feliz aniversário! Que Deus abençoe sua vida com saúde, paz e muitas alegrias. "O Senhor te abençoe e te guarde." (Números 6:24). Um abraço da sua igreja.',
      rodape: SAIR,
      variaveis: [
        { posicao: 1, tipo: 'nome', exemplo: 'Maria' },
        { posicao: 2, tipo: 'livre', exemplo: 'Assembleia de Deus Campinas' },
      ],
    },
  },
  {
    titulo: 'Comunicado geral',
    descricao: 'Aviso para membros ou listas (texto do aviso preenchido no envio).',
    rascunho: {
      nome: 'comunicado_geral',
      categoria: 'MARKETING',
      corpo: 'Olá, {{1}}! A {{2}} tem um aviso para você: {{3}}. Qualquer dúvida, fale com a secretaria da igreja.',
      rodape: SAIR,
      variaveis: [
        { posicao: 1, tipo: 'nome', exemplo: 'João' },
        { posicao: 2, tipo: 'livre', exemplo: 'Assembleia de Deus Campinas' },
        { posicao: 3, tipo: 'livre', exemplo: 'o culto de domingo será às 18h' },
      ],
    },
  },
  {
    titulo: 'Convite para evento',
    descricao: 'Convite para culto especial, congresso, EBOM e outros eventos.',
    rascunho: {
      nome: 'convite_evento',
      categoria: 'MARKETING',
      corpo: 'Olá, {{1}}! Você está convidado(a) para {{2}}, no dia {{3}}. Será uma alegria ter você conosco. Deus abençoe!',
      rodape: SAIR,
      variaveis: [
        { posicao: 1, tipo: 'nome', exemplo: 'Ana' },
        { posicao: 2, tipo: 'livre', exemplo: 'a EBOM – Escola de Obreiros e Membros' },
        { posicao: 3, tipo: 'data', exemplo: '14/12 às 19h' },
      ],
    },
  },
  {
    titulo: 'Boas-vindas (lista importada)',
    descricao: 'Primeira mensagem para contatos de uma lista importada.',
    rascunho: {
      nome: 'boas_vindas_contato',
      categoria: 'MARKETING',
      corpo:
        'Olá, {{1}}! Aqui é da {{2}}. Ficamos felizes em ter seu contato e queremos caminhar com você. Se quiser conhecer nossos cultos ou precisar de oração, é só responder esta mensagem.',
      rodape: SAIR,
      variaveis: [
        { posicao: 1, tipo: 'nome', exemplo: 'Carlos' },
        { posicao: 2, tipo: 'livre', exemplo: 'Assembleia de Deus Campinas' },
      ],
    },
  },
  {
    titulo: 'Lembrete de compromisso',
    descricao: 'Lembrete de algo já combinado com a pessoa (mais barato: utilidade).',
    rascunho: {
      nome: 'lembrete_compromisso',
      categoria: 'UTILITY',
      corpo: 'Olá, {{1}}! Lembrete do seu compromisso: {{2}}, no dia {{3}}. Se não puder comparecer, responda esta mensagem.',
      variaveis: [
        { posicao: 1, tipo: 'nome', exemplo: 'Paulo' },
        { posicao: 2, tipo: 'livre', exemplo: 'reunião com o pastor' },
        { posicao: 3, tipo: 'data', exemplo: '10/12 às 15h' },
      ],
    },
  },
]
