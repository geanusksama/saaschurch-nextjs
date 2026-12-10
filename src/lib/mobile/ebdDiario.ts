/**
 * Diário de classe da EBD (sistema › Mobile › Diário da EBD) — lógica do servidor.
 * A rota /api/mobile/ebd-diario só autentica e chama estas funções; o E2E
 * (scripts/e2e-ebd-diario.mts) chama as mesmas funções direto no banco.
 */
import { prisma } from '@/lib/prisma';
import { ErroMobile, type Contexto } from './recursosServidor';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const dia = (d: string) => new Date(`${d}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const br = (d: Date) => d.toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/');
/** Data de hoje (AAAA-MM-DD) no fuso das igrejas. */
export const hojeBrasil = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function whereTurmas(ctx: Contexto) {
  return { campoId: ctx.campoId, ...(ctx.igreja ? { OR: [{ churchId: null }, { churchId: ctx.igreja }] } : {}) };
}

export async function turmaDoCampo(id: string, ctx: Contexto) {
  if (!UUID.test(id)) throw new ErroMobile('Turma inválida.');
  const t = await prisma.appV3EbdTurma.findFirst({ where: { id, ...whereTurmas(ctx) }, select: { id: true, nome: true } });
  if (!t) throw new ErroMobile('Turma não encontrada neste campo.', 404);
  return t;
}


/** GET: turmas, trimestres, domingos (lições), alunos, presenças e pedidos de matrícula. */
export async function lerDiario(ctx: Contexto, sp: URLSearchParams) {
    const turmas = await prisma.appV3EbdTurma.findMany({
      where: { ...whereTurmas(ctx), ativo: true }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      select: { id: true, nome: true, professor: true, sala: true, _count: { select: { matriculas: { where: { status: 'ATIVA' } } } } },
    });
    // Trimestres das lições do campo, do mais recente para o mais antigo.
    const licoes = await prisma.appV3EbdLicao.findMany({
      where: { campoId: ctx.campoId }, orderBy: { data: 'asc' },
      select: { id: true, trimestre: true, numero: true, titulo: true, data: true },
    });
    const ultimaData = new Map<string, number>();
    for (const l of licoes) ultimaData.set(l.trimestre, Math.max(ultimaData.get(l.trimestre) ?? 0, l.data.getTime()));
    const trimestres = [...ultimaData.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
    // Padrão: o trimestre da próxima lição a partir de hoje (ou o mais recente).
    const hoje = Date.now() - 86_400_000;
    const atual = licoes.find((l) => l.data.getTime() >= hoje)?.trimestre ?? trimestres[0] ?? null;
    const trimestre = sp.get('trimestre') || atual;
    const datas = licoes.filter((l) => l.trimestre === trimestre).map((l) => ({ data: iso(l.data), numero: l.numero, titulo: l.titulo, licaoId: l.id }));

    const turmaId = sp.get('turma') || turmas[0]?.id || null;
    let alunos: { perfilId: string; matriculaId: string; nome: string; igreja: string | null; desde: string }[] = [];
    let presencas: { perfilId: string; data: string; presente: boolean; avisado: boolean }[] = [];
    if (turmaId) {
      await turmaDoCampo(turmaId, ctx);
      const mats = await prisma.appV3EbdMatricula.findMany({
        where: { turmaId, status: 'ATIVA' },
        select: { id: true, perfilId: true, criadoEm: true, perfil: { select: { nome: true, church: { select: { name: true } } } } },
      });
      alunos = mats.map((m) => ({ perfilId: m.perfilId, matriculaId: m.id, nome: m.perfil.nome, igreja: m.perfil.church?.name ?? null, desde: iso(m.criadoEm) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const ps = await prisma.appV3EbdPresenca.findMany({
        where: { turmaId, ...(datas.length ? { data: { gte: dia(datas[0].data), lte: dia(datas[datas.length - 1].data) } } : {}) },
        select: { perfilId: true, data: true, presente: true, avisadoEm: true },
      });
      presencas = ps.map((p) => ({ perfilId: p.perfilId, data: iso(p.data), presente: p.presente, avisado: !!p.avisadoEm }));
    }

    const pend = await prisma.appV3EbdMatricula.findMany({
      where: { status: 'SOLICITADA', turma: whereTurmas(ctx) }, orderBy: { criadoEm: 'asc' }, take: 200,
      select: { id: true, criadoEm: true, turma: { select: { nome: true } }, perfil: { select: { nome: true, celular: true, church: { select: { name: true } } } } },
    });
    const pendentes = pend.map((m) => ({ matriculaId: m.id, turma: m.turma.nome, nome: m.perfil.nome, igreja: m.perfil.church?.name ?? null, criadoEm: m.criadoEm }));

    return {
      turmas: turmas.map((t) => ({ id: t.id, nome: t.nome, professor: t.professor, sala: t.sala, alunos: t._count.matriculas })),
      trimestres, trimestre, turmaId, datas, alunos, presencas, pendentes,
    };
}

/** POST: marcar presença, decidir matrícula ou avisar ausentes. `quem` = id do usuário do sistema. */
export async function acaoDiario(ctx: Contexto, corpo: Record<string, unknown>, quem: string | null) {
    const acao = String(corpo.acao ?? '');

    if (acao === 'marcar') {
      const t = await turmaDoCampo(String(corpo.turmaId ?? ''), ctx);
      const perfilId = String(corpo.perfilId ?? '');
      const data = String(corpo.data ?? '');
      if (!UUID.test(perfilId) || !DIA.test(data)) throw new ErroMobile('Aluno ou data inválidos.');
      if (data > hojeBrasil()) throw new ErroMobile('Não dá para marcar presença de uma aula que ainda não aconteceu.');
      const mat = await prisma.appV3EbdMatricula.findFirst({ where: { turmaId: t.id, perfilId, status: 'ATIVA' }, select: { id: true } });
      if (!mat) throw new ErroMobile('Esta pessoa não está matriculada na turma.');
      if (corpo.presente === null || corpo.presente === undefined) {
        // Falta já avisada no app não é apagada (apagar e marcar de novo repetiria o aviso).
        const apagadas = await prisma.appV3EbdPresenca.deleteMany({ where: { turmaId: t.id, perfilId, data: dia(data), avisadoEm: null } });
        if (apagadas.count === 0 && await prisma.appV3EbdPresenca.count({ where: { turmaId: t.id, perfilId, data: dia(data) } }) > 0) {
          throw new ErroMobile('A falta deste aluno já foi avisada no app; se ele compareceu, marque presença.', 409);
        }
        return ({ ok: true, presente: null });
      }
      const presente = corpo.presente === true;
      const licao = await prisma.appV3EbdLicao.findFirst({ where: { campoId: ctx.campoId, data: dia(data) }, select: { id: true } });
      await prisma.appV3EbdPresenca.upsert({
        where: { turmaId_perfilId_data: { turmaId: t.id, perfilId, data: dia(data) } },
        create: { turmaId: t.id, perfilId, data: dia(data), presente, licaoId: licao?.id ?? null, registradoPor: quem },
        update: { presente, registradoPor: quem, atualizadoEm: new Date() },
      });
      return ({ ok: true, presente });
    }

    if (acao === 'matricula') {
      const id = String(corpo.matriculaId ?? '');
      const status = corpo.status === 'ATIVA' ? 'ATIVA' : corpo.status === 'CANCELADA' ? 'CANCELADA' : null;
      if (!UUID.test(id) || !status) throw new ErroMobile('Pedido inválido.');
      const m = await prisma.appV3EbdMatricula.findFirst({
        where: { id, turma: whereTurmas(ctx) },
        select: { id: true, perfilId: true, turmaId: true, status: true, turma: { select: { nome: true } } },
      });
      if (!m) throw new ErroMobile('Pedido de matrícula não encontrado neste campo.', 404);
      if (m.status !== 'SOLICITADA') throw new ErroMobile('Este pedido já foi decidido. Atualize a tela.', 409);
      const aprovado = status === 'ATIVA';
      // Fecha o pedido "Matrícula na EBD" que o app abriu na Secretaria. O banco
      // já avisa o aluno quando a solicitação muda de status ("Solicitação
      // concluída/recusada"); o aviso próprio só vai quando não há solicitação.
      const fechadas = await prisma.$transaction(async (tx) => {
        // Condicional: dois cliques/duas telas ao mesmo tempo decidem uma vez só.
        const decidida = await tx.appV3EbdMatricula.updateMany({ where: { id: m.id, status: 'SOLICITADA' }, data: { status } });
        if (decidida.count === 0) throw new ErroMobile('Este pedido já foi decidido. Atualize a tela.', 409);
        return tx.appV3Solicitacao.updateMany({
          where: { perfilId: m.perfilId, tipo: 'Matrícula na EBD', status: { in: ['EM_ANALISE', 'AGUARDANDO_LINK'] }, dados: { path: ['turma_id'], equals: m.turmaId } },
          data: { status: aprovado ? 'CONCLUIDA' : 'RECUSADA', atualizadoEm: new Date() },
        });
      });
      if (fechadas.count === 0) {
        await prisma.appV3Notificacao.create({
          data: {
            campoId: ctx.campoId, perfilId: m.perfilId, tipo: 'SEC',
            titulo: aprovado ? `Matrícula aprovada: ${m.turma.nome}` : `Matrícula não aprovada: ${m.turma.nome}`,
            corpo: aprovado ? 'Você já faz parte da turma da Escola Bíblica. Esperamos você no domingo!' : 'Procure a secretaria da igreja para saber mais.',
          },
        });
      }
      return ({ ok: true, status });
    }

    if (acao === 'avisar') {
      const t = await turmaDoCampo(String(corpo.turmaId ?? ''), ctx);
      const data = String(corpo.data ?? '');
      if (!DIA.test(data)) throw new ErroMobile('Data inválida.');
      const faltas = await prisma.appV3EbdPresenca.findMany({
        where: { turmaId: t.id, data: dia(data), presente: false, avisadoEm: null },
        select: { id: true, perfilId: true, licao: { select: { numero: true, titulo: true } } },
      });
      if (faltas.length === 0) return ({ ok: true, avisados: 0 });
      const l = faltas[0].licao;
      const corpoAviso = `Você não esteve na aula de ${br(dia(data))} da turma ${t.nome}${l ? ` (lição ${l.numero}: ${l.titulo})` : ''}. Esperamos você no próximo domingo!`;
      const avisados = await prisma.$transaction(async (tx) => {
        // Reserva as faltas antes de avisar: dois cliques/duas telas não repetem o aviso.
        const reservadas = await tx.appV3EbdPresenca.updateManyAndReturn({
          where: { id: { in: faltas.map((f) => f.id) }, presente: false, avisadoEm: null },
          data: { avisadoEm: new Date() }, select: { perfilId: true },
        });
        if (reservadas.length) {
          await tx.appV3Notificacao.createMany({
            data: reservadas.map((f) => ({ campoId: ctx.campoId, perfilId: f.perfilId, tipo: 'SEC', titulo: 'Sentimos sua falta na EBD', corpo: corpoAviso })),
          });
        }
        return reservadas.length;
      });
      return ({ ok: true, avisados });
    }

    throw new ErroMobile('Ação desconhecida.', 404);
}
