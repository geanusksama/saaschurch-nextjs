import { NextRequest } from 'next/server';
import { acaoDiario, lerDiario } from '@/lib/mobile/ebdDiario';
import { jsonSemCache, rotaMobile } from '@/lib/mobile/rota';
import { exigirPermissao } from '@/lib/permissoes/servidor';

/**
 * Sistema › Mobile › Diário da EBD — diário de classe das turmas do app.
 *
 * GET  ?turma=&trimestre=   → turmas, trimestres, domingos (lições), alunos, presenças e pedidos de matrícula
 * POST { acao: 'marcar', turmaId, perfilId, data, presente: true|false|null }   (null = limpa)
 * POST { acao: 'matricula', matriculaId, status: 'ATIVA'|'CANCELADA' }         (avisa o aluno no app)
 * POST { acao: 'avisar', turmaId, data }                                         (aviso aos ausentes do dia)
 *
 * Lógica em src/lib/mobile/ebdDiario.ts. Tudo restrito ao campo do painel.
 */
export const dynamic = 'force-dynamic';
const P = 'mobile_ebd_diario.diario.';
/** Cada ação exige a mesma sub-permissão que o botão da tela. */
function permissaoDaAcao(corpo: Record<string, unknown>): string | null {
  if (corpo.acao === 'marcar') return `${P}marcar_presenca`;
  if (corpo.acao === 'avisar') return `${P}avisar_ausentes`;
  if (corpo.acao === 'matricula') return corpo.status === 'ATIVA' ? `${P}aprovar_matricula` : `${P}recusar_matricula`;
  return null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  return rotaMobile(req, 'mobile_ebd_diario', 'view', async (ctx) => jsonSemCache(await lerDiario(ctx, new URL(req.url).searchParams)));
}

export async function POST(req: NextRequest) {
  return rotaMobile(req, 'mobile_ebd_diario', 'edit', async (ctx, user) => {
    const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const chave = permissaoDaAcao(corpo);
    if (chave) {
      const negado = await exigirPermissao(user, chave);
      if (negado) return negado;
    }
    const quem = UUID.test(String(user.id ?? '')) ? String(user.id) : null;
    return jsonSemCache(await acaoDiario(ctx, corpo, quem));
  });
}
