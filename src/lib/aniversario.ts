/**
 * Dias de aniversário (dia/mês, sem ano) para os filtros de aniversariantes.
 * Datas em UTC representando o dia civil de São Paulo (use hojeEmSaoPaulo).
 * Quem nasceu em 29/02 faz aniversário em 28/02 nos anos não bissextos.
 */
export type PeriodoAniversario = 'hoje' | 'semana' | 'mes'
export type DiaMes = { mes: number; dia: number }

export function periodoAniversarioValido(v: unknown): v is PeriodoAniversario {
  return v === 'hoje' || v === 'semana' || v === 'mes'
}

/** Meia-noite UTC do dia civil atual em America/Sao_Paulo. */
export function hojeEmSaoPaulo(agora: Date = new Date()): Date {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(agora)
    .split('-')
    .map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}

const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0

export function diasDeAniversario(periodo: PeriodoAniversario, hoje: Date): DiaMes[] {
  const dias: Date[] = []
  if (periodo === 'mes') {
    const ultimo = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 0)).getUTCDate()
    for (let d = 1; d <= ultimo; d++) dias.push(new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), d)))
  } else {
    const n = periodo === 'hoje' ? 1 : 7
    for (let i = 0; i < n; i++) dias.push(new Date(hoje.getTime() + i * 86_400_000))
  }
  const lista: DiaMes[] = []
  for (const d of dias) {
    lista.push({ mes: d.getUTCMonth() + 1, dia: d.getUTCDate() })
    if (d.getUTCMonth() === 1 && d.getUTCDate() === 28 && !bissexto(d.getUTCFullYear())) lista.push({ mes: 2, dia: 29 })
  }
  return lista
}
