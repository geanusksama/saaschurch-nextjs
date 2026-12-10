/**
 * Conteúdo de fora para o App Igreja v3 (só servidor):
 *
 * - YouTube: lê o feed público do canal (youtube.com/feeds/videos.xml), sem
 *   chave de API. Traz os 15 envios mais recentes; o painel mostra a prévia e
 *   a pessoa escolhe o que importar como Vídeo (culto) ou Short.
 * - Questões dos jogos: a IA das Configurações de IA escreve questões novas e
 *   o servidor descarta as que já existem no banco (comparação sem acento,
 *   caixa nem pontuação), para o banco de questões nunca repetir.
 */
import { prisma } from '@/lib/prisma';
import { getAiConfig } from '@/lib/aiConfig';
import { letras, prepararJogo, resumoJogo } from './jogoDados';
import { ErroMobile, idYoutube } from './recursosServidor';

// ── YouTube ────────────────────────────────────────────────────────────────
export interface VideoCanal {
  videoId: string;
  titulo: string;
  url: string;
  capa: string;
  publicadoEm: string;
  short: boolean;
  /** "Pr. Manoel Ferreira" quando o título termina em " - PR. …". */
  pregador: string | null;
  jaCadastrado: boolean;
}

const UC = /^UC[A-Za-z0-9_-]{22}$/;

/** Aceita o id (UC…), o link do canal (/channel/UC…) ou o @ do canal. */
async function idDoCanal(entrada: string): Promise<string> {
  const t = entrada.trim();
  if (UC.test(t)) return t;
  const m = /youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(t);
  if (m) return m[1];
  const handle = /@([A-Za-z0-9_.-]+)/.exec(t)?.[1];
  if (!handle) throw new ErroMobile('Informe o link do canal (youtube.com/@canal ou youtube.com/channel/UC…).');
  const r = await fetch(`https://www.youtube.com/@${encodeURIComponent(handle)}`, { headers: { 'Accept-Language': 'pt-BR' }, cache: 'no-store' });
  if (!r.ok) throw new ErroMobile('Canal do YouTube não encontrado.');
  const html = await r.text();
  const id = /"(?:channelId|externalId)":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1];
  if (!id) throw new ErroMobile('Não foi possível identificar o canal. Cole o link youtube.com/channel/UC…');
  return id;
}

const desescapar = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function pregadorDoTitulo(titulo: string): string | null {
  const m = /\s[-–]\s*((?:PR|PRA|PASTOR|PASTORA|EV|MISS)\.?\s[^-–|]+)$/i.exec(titulo);
  if (!m) return null;
  return m[1].trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\.$/, '');
}

export async function videosDoCanal(canal: string, campoId: string): Promise<VideoCanal[]> {
  const id = await idDoCanal(canal);
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { cache: 'no-store' });
  if (!r.ok) throw new ErroMobile(`O YouTube não devolveu o feed do canal (${r.status}).`);
  const xml = await r.text();
  const itens = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((e) => {
    const bloco = e[1];
    const videoId = /<yt:videoId>([^<]+)</.exec(bloco)?.[1] ?? '';
    const link = /<link rel="alternate" href="([^"]+)"/.exec(bloco)?.[1] ?? `https://www.youtube.com/watch?v=${videoId}`;
    const titulo = desescapar(/<title>([^<]*)</.exec(bloco)?.[1] ?? '').trim();
    return {
      videoId, titulo, url: link, short: link.includes('/shorts/'),
      capa: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publicadoEm: /<published>([^<]+)</.exec(bloco)?.[1] ?? '',
      pregador: pregadorDoTitulo(titulo),
      jaCadastrado: false,
    };
  }).filter((v) => v.videoId);
  // já cadastrado = algum link do campo com o mesmo id de vídeo
  const existentes = await prisma.appV3Midia.findMany({
    where: { campoId, OR: itens.map((v) => ({ url: { contains: v.videoId } })) },
    select: { url: true },
  });
  const ids = new Set(existentes.map((x) => idYoutube(x.url ?? '')).filter(Boolean));
  return itens.map((v) => ({ ...v, jaCadastrado: ids.has(v.videoId) }));
}

export async function importarVideos(campoId: string, videos: VideoCanal[], tipo: 'VIDEO' | 'SHORT') {
  let criados = 0;
  for (const v of videos) {
    const ja = await prisma.appV3Midia.findFirst({ where: { campoId, url: { contains: v.videoId } }, select: { id: true } });
    if (ja) continue;
    const dia = v.publicadoEm ? new Date(`${v.publicadoEm.slice(0, 10)}T00:00:00.000Z`) : undefined;
    await prisma.appV3Midia.create({
      data: {
        campoId, tipo, titulo: v.titulo.slice(0, 255), pregador: v.pregador, url: v.url,
        imagemUrl: v.capa, publicado: true, ...(dia ? { publicadoEm: dia } : {}),
      },
    });
    criados++;
  }
  return criados;
}

// ── Questões dos jogos ────────────────────────────────────────────────────
type JogoGerado = 'QUIZ' | 'VF' | 'FORCA';
export const JOGOS_GERADOS: JogoGerado[] = ['QUIZ', 'VF', 'FORCA'];

/** Chave de comparação: a mesma questão escrita de outro jeito conta como repetida. */
function chaveQuestao(jogo: string, d: Record<string, unknown>): string {
  const base = jogo === 'FORCA' ? String(d.palavra ?? '') : String(d.pergunta ?? d.afirmacao ?? '');
  return letras(base);
}

const MODELO: Record<JogoGerado, string> = {
  QUIZ: '{"pergunta":"…","opcoes":["…","…","…","…"],"correta":0}  (correta = índice 0 a 3 da opção certa; varie a posição)',
  VF: '{"afirmacao":"…","verdadeiro":true}  (metade verdadeiras, metade falsas)',
  FORCA: '{"palavra":"…","dica":"…"}  (palavra bíblica de 4 a 12 letras, sem espaço; dica curta)',
};

export async function gerarQuestoes(campoId: string, jogo: string, quantidade: number, tema: string) {
  if (!JOGOS_GERADOS.includes(jogo as JogoGerado)) throw new ErroMobile('Escolha Quiz, Verdadeiro ou falso ou Forca.');
  const qtd = Math.min(30, Math.max(1, Math.trunc(quantidade) || 10));
  const config = await getAiConfig(campoId);
  if (!config.aiEnabled) throw new ErroMobile('A IA está desligada nas Configurações de IA.');
  const anthropic = config.aiProvider === 'anthropic';
  const chave = anthropic ? config.anthropicApiKey : config.openaiApiKey;
  if (!chave) throw new ErroMobile('Nenhuma chave de IA cadastrada nas Configurações de IA.');

  const atuais = await prisma.appV3JogoConteudo.findMany({
    where: { jogo, OR: [{ campoId }, { campoId: null }] }, select: { dados: true }, take: 3000,
  });
  const vistas = new Set(atuais.map((a) => chaveQuestao(jogo, a.dados as Record<string, unknown>)));
  // A IA recebe uma amostra do que já existe para não repetir (o filtro final é aqui).
  const amostra = atuais.slice(-150).map((a) => resumoJogo(a.dados as Record<string, unknown>)).filter(Boolean);

  const instrucoes = [
    'Você escreve questões de jogos bíblicos para um app de igreja evangélica (Assembleia de Deus), em português do Brasil.',
    'Use só fatos da Bíblia (Almeida). Nada de doutrina controversa. Linguagem simples, para jovens e adultos.',
    `Responda SOMENTE um JSON: {"itens":[ ... ]} com ${qtd} itens neste formato: ${MODELO[jogo as JogoGerado]}.`,
    'Não repita nenhuma das questões já existentes listadas pelo usuário, nem variações delas.',
  ].join('\n');
  const pedido = JSON.stringify({ tema: tema.trim() || 'Bíblia inteira, variando livros e personagens', jaExistem: amostra });

  const ctrl = new AbortController();
  const tempo = setTimeout(() => ctrl.abort(), 60000);
  let texto = '';
  try {
    if (anthropic) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-api-key': chave, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: config.aiModel.includes('claude') ? config.aiModel : 'claude-haiku-5-5',
          max_tokens: 6000, system: instrucoes, messages: [{ role: 'user', content: pedido }],
        }),
      });
      if (!r.ok) throw new ErroMobile(`A IA respondeu com erro (${r.status}).`, 502);
      const j = (await r.json()) as { content?: Array<{ type: string; text?: string }> };
      texto = (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
    } else {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
        body: JSON.stringify({
          model: config.aiModel.includes('gpt') ? config.aiModel : 'gpt-4o-mini',
          max_tokens: 6000, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: instrucoes }, { role: 'user', content: pedido }],
        }),
      });
      if (!r.ok) throw new ErroMobile(`A IA respondeu com erro (${r.status}).`, 502);
      const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
      texto = j.choices?.[0]?.message?.content ?? '';
    }
  } catch (e) {
    if (e instanceof ErroMobile) throw e;
    throw new ErroMobile(e instanceof Error && e.name === 'AbortError' ? 'A IA demorou demais para responder.' : 'Não foi possível falar com a IA.', 502);
  } finally {
    clearTimeout(tempo);
  }

  let itens: unknown[] = [];
  try {
    const ini = texto.indexOf('{'), fim = texto.lastIndexOf('}');
    const j = JSON.parse(texto.slice(ini, fim + 1)) as { itens?: unknown };
    itens = Array.isArray(j.itens) ? j.itens : [];
  } catch {
    throw new ErroMobile('A IA devolveu uma resposta que não deu para ler. Tente de novo.', 502);
  }

  const novas: Record<string, unknown>[] = [];
  let repetidas = 0;
  for (const bruto of itens) {
    const r = prepararJogo(jogo, (bruto ?? {}) as Record<string, unknown>);
    if (!r.dados) continue; // formato inválido: descarta
    const k = chaveQuestao(jogo, r.dados);
    if (!k || vistas.has(k)) { repetidas++; continue; }
    vistas.add(k);
    novas.push(r.dados);
  }
  return { novas, repetidas };
}
