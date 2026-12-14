import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth";
import { isRestrictedToOwnChurch, serializeBigInts } from "@/lib/helpers";
import { igrejaDoCampoWhere, NENHUM_ID } from "@/lib/campoAtivo";
import { exigirPermissao } from "@/lib/permissoes/servidor";
import type { HistoricoFicha } from "@/lib/impressao/fichaMembro";

/** Mesmo teto de fichas por impressão da tela: limita também as consultas. */
const corpo = z.object({ ids: z.array(z.string().uuid()).min(1).max(300) });
const uuid = z.string().uuid();

/**
 * POST /api/members/historico — histórico de vários membros para a ficha
 * impressa. Só lê; é POST porque 300 ids não cabem numa URL. Responde
 * { [memberId]: histórico }, sem os membros a que a pessoa não tem acesso.
 */
export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const negado = await exigirPermissao(user, "members.members.imprimir_historico");
    if (negado) return negado;
    const dados = corpo.safeParse(await req.json().catch(() => null));
    if (!dados.success) return NextResponse.json({ error: "Lista de membros inválida." }, { status: 400 });

    // Mesma regra do assertChurchAccess: campo ativo para todos e, em perfil
    // de igreja, só a própria igreja.
    const soPropriaIgreja = !["master", "admin"].includes(user.profileType || "") && isRestrictedToOwnChurch(user);
    const membros = await prisma.member.findMany({
      where: {
        id: { in: dados.data.ids },
        deletedAt: null,
        church: igrejaDoCampoWhere(user),
        ...(soPropriaIgreja ? { churchId: user.churchId || NENHUM_ID } : {}),
      },
      select: { id: true },
    });
    const ids = membros.map((m) => m.id);
    const doMembro = { memberId: { in: ids } };
    const nome = { select: { name: true } } as const;

    const [eventos, titulos, funcoes, outrasIgrejas, familia] = await Promise.all([
      prisma.memberEventHistory.findMany({
        where: doMembro,
        select: {
          memberId: true, action: true, serviceName: true, notes: true, createdAt: true, metadata: true,
          church: nome, card: { select: { church: nome } },
        },
      }),
      prisma.memberTitleHistory.findMany({
        where: doMembro,
        select: { memberId: true, previousTitle: true, newTitle: true, serviceName: true, createdAt: true },
      }),
      prisma.churchFunctionHistory.findMany({
        where: { ...doMembro, deletedAt: null },
        select: {
          memberId: true, department: true, startDate: true, endDate: true, isActive: true, isCampoWide: true, notes: true,
          church: nome, function: nome,
        },
      }),
      prisma.memberPreviousChurch.findMany({
        where: { ...doMembro, deletedAt: null },
        orderBy: [{ conversionDate: "asc" }, { createdAt: "asc" }],
        select: {
          memberId: true, churchName: true, ecclesiasticalTitle: true, conversionDate: true, baptismDate: true,
          consecrationDate: true, consecrationTitle: true, pastorName: true, functions: true, notes: true,
        },
      }),
      prisma.memberFamilyRelationship.findMany({
        where: { ...doMembro, deletedAt: null },
        orderBy: [{ relationshipType: "asc" }, { relatedBirthDate: "asc" }],
        select: {
          memberId: true, relationshipType: true, relatedName: true, relatedBirthDate: true,
          relatedMember: { select: { fullName: true, rol: true, birthDate: true } },
        },
      }),
    ]);

    const destinoDe = (e: (typeof eventos)[number]) => {
      const id = uuid.safeParse((e.metadata as Record<string, unknown> | null)?.destinationChurchId);
      return id.success ? id.data : null;
    };
    const destinos = [...new Set(eventos.map(destinoDe).filter((id): id is string => !!id))];
    const igrejas = destinos.length
      ? await prisma.church.findMany({ where: { id: { in: destinos } }, select: { id: true, name: true } })
      : [];
    const igrejaPorId = new Map(igrejas.map((i) => [i.id, { name: i.name }]));

    const resposta: Record<string, Record<keyof HistoricoFicha, unknown[]>> = Object.fromEntries(
      ids.map((id) => [id, { eventos: [], titulos: [], funcoes: [], outrasIgrejas: [], familia: [] }]),
    );
    for (const e of eventos) {
      if (!e.memberId) continue;
      const destinationChurch = igrejaPorId.get(destinoDe(e) ?? "") ?? null;
      resposta[e.memberId].eventos.push({ ...e, metadata: undefined, destinationChurch });
    }
    titulos.forEach((t) => resposta[t.memberId].titulos.push(t));
    funcoes.forEach((f) => resposta[f.memberId].funcoes.push(f));
    outrasIgrejas.forEach((i) => resposta[i.memberId].outrasIgrejas.push(i));
    familia.forEach((f) => resposta[f.memberId].familia.push(f));
    return NextResponse.json(serializeBigInts(resposta));
  });
}
