import { prisma } from './prisma';
import { CHAVE_DATAS_COMEMORATIVAS, lerEstadoTemas, type EstadoTemas } from './datasComemorativas';

/** Linha geral (sem campo e sem igreja) da tabela `settings`. */
function linhaGeral() {
  return prisma.setting.findFirst({
    where: { settingKey: CHAVE_DATAS_COMEMORATIVAS, campoId: null, churchId: null },
    orderBy: { updatedAt: 'desc' },
  });
}

export async function lerTemasComemorativos(): Promise<EstadoTemas> {
  return lerEstadoTemas((await linhaGeral())?.settingValue ?? null);
}

export async function salvarTemasComemorativos(estado: EstadoTemas, userId: string | null): Promise<EstadoTemas> {
  const valor = JSON.stringify(estado);
  const atual = await linhaGeral();
  if (atual) {
    await prisma.setting.update({ where: { id: atual.id }, data: { settingValue: valor, settingType: 'json', updatedAt: new Date(), updatedBy: userId } });
  } else {
    await prisma.setting.create({
      data: { settingKey: CHAVE_DATAS_COMEMORATIVAS, settingValue: valor, settingType: 'json', description: 'Temas de datas comemorativas ligados (geral do servidor)', updatedBy: userId },
    });
  }
  return estado;
}
