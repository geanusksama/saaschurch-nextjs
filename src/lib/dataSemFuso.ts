/**
 * Datas gravadas sem hora (nascimento, membresia, batismo e o histórico
 * legado) chegam como meia-noite UTC. Formatadas no fuso do Brasil caem no dia
 * anterior, então a data é lida direto do texto.
 */

type Texto = string | null | undefined;

/** Campo que é só data: "2025-10-21T00:00:00.000Z" → "21/10/2025". */
export function formatarDataPura(valor: Texto): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor || '');
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : '';
}

/** Campo que pode ter hora: meia-noite UTC é data pura; o resto usa o fuso local. */
export function formatarDataRegistro(valor: Texto): string {
  if (!valor) return '';
  if (/^\d{4}-\d{2}-\d{2}($|T00:00:00(\.0+)?(Z|\+00:00)?$)/.test(valor)) return formatarDataPura(valor);
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '' : data.toLocaleDateString('pt-BR');
}
