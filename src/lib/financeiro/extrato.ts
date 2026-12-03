import { createHash } from 'crypto';

/**
 * Leitura de extrato bancário: OFX (o arquivo "Money/OFX" que todo banco
 * brasileiro exporta, versões 1.x SGML e 2.x XML) e CSV/TXT exportado do
 * internet banking. Saída única: uma linha por movimento, com valor positivo e
 * tipo C (crédito) ou D (débito).
 */

export type ItemExtrato = { data: string; valor: number; tipo: 'C' | 'D'; documento: string | null; historico: string; identificador: string | null };
/** Linha do arquivo que não virou movimento, com o motivo (a prévia mostra para a pessoa conferir). */
export type LinhaIgnorada = { linha: number; texto: string; motivo: string };
export type ExtratoLido = { formato: 'OFX' | 'CSV'; itens: ItemExtrato[]; dataInicial: string | null; dataFinal: string | null; saldoFinal: number | null; avisos: string[]; ignoradas: LinhaIgnorada[] };

/** Bytes → texto: UTF-8 quando válido, senão Windows-1252 (padrão dos OFX de banco). */
export function decodificar(buf: Buffer): string {
  const utf8 = buf.toString('utf8');
  if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
  return new TextDecoder('windows-1252').decode(buf);
}

const limpa = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/** Número em formato brasileiro ou internacional: "1.234,56", "-1234.56", "1,234.56". */
export function numero(txt: string): number | null {
  let s = String(txt ?? '').trim().replace(/[R$\s]/g, '');
  if (!s) return null;
  let sinal = 1;
  if (/^\(.*\)$/.test(s)) { sinal = -1; s = s.slice(1, -1); }
  if (/[DdCc]$/.test(s)) { if (/[Dd]$/.test(s)) sinal = -sinal; s = s.slice(0, -1); }
  if (s.endsWith('-')) { sinal = -sinal; s = s.slice(0, -1); }
  const ultVirg = s.lastIndexOf(','), ultPonto = s.lastIndexOf('.');
  if (ultVirg > ultPonto) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * sinal * 100) / 100 : null;
}

/** Data: OFX (AAAAMMDD...), ISO (AAAA-MM-DD) ou brasileira (DD/MM/AAAA, DD/MM/AA). */
export function data(txt: string): string | null {
  const s = String(txt ?? '').trim();
  let a: number, m: number, d: number;
  let r = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (r) { a = +r[1]; m = +r[2]; d = +r[3]; }
  else if ((r = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { a = +r[1]; m = +r[2]; d = +r[3]; }
  else if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) { d = +r[1]; m = +r[2]; a = +r[3]; if (a < 100) a += 2000; }
  else return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Valor de uma tag OFX dentro de um bloco (aceita SGML sem fechamento e XML). */
function tag(bloco: string, nome: string): string | null {
  const r = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'));
  return r ? limpa(r[1]) : null;
}

export function lerOfx(texto: string): ExtratoLido {
  const avisos: string[] = [];
  const itens: ItemExtrato[] = [];
  const ignoradas: LinhaIgnorada[] = [];
  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  blocos.forEach((b, n) => {
    const dt = data(tag(b, 'DTPOSTED') ?? '');
    const v = numero(tag(b, 'TRNAMT') ?? '');
    if (!dt || v === null) {
      avisos.push('Um movimento sem data ou valor foi ignorado.');
      ignoradas.push({ linha: n + 1, texto: limpa(b).slice(0, 200), motivo: !dt ? 'Data (DTPOSTED) ausente ou inválida' : 'Valor (TRNAMT) ausente ou inválido' });
      return;
    }
    if (v === 0) { ignoradas.push({ linha: n + 1, texto: limpa(b).slice(0, 200), motivo: 'Valor zero' }); return; }
    const memo = tag(b, 'MEMO'), nome = tag(b, 'NAME');
    const historico = [nome, memo].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' — ') || tag(b, 'TRNTYPE') || 'Movimento';
    itens.push({
      data: dt, valor: Math.abs(v), tipo: v < 0 ? 'D' : 'C',
      documento: tag(b, 'CHECKNUM') || tag(b, 'REFNUM') || null,
      historico: historico.slice(0, 500),
      identificador: tag(b, 'FITID'),
    });
  });
  const lista = texto.match(/<BANKTRANLIST>([\s\S]*?)(<STMTTRN>|<\/BANKTRANLIST>)/i)?.[1] ?? '';
  const ledger = texto.match(/<LEDGERBAL>([\s\S]*?)(<\/LEDGERBAL>|<AVAILBAL>|$)/i)?.[1] ?? '';
  const saldo = ledger ? numero(tag(ledger, 'BALAMT') ?? '') : null;
  return { formato: 'OFX', itens, dataInicial: data(tag(lista, 'DTSTART') ?? ''), dataFinal: data(tag(lista, 'DTEND') ?? ''), saldoFinal: saldo, avisos, ignoradas };
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Divide uma linha CSV respeitando aspas. */
function colunas(linha: string, sep: string): string[] {
  const out: string[] = []; let atual = ''; let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') { if (aspas && linha[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas; }
    else if (c === sep && !aspas) { out.push(atual.trim()); atual = ''; }
    else atual += c;
  }
  out.push(atual.trim());
  return out;
}

/**
 * CSV de internet banking. Procura a linha de cabeçalho (Data + Valor, ou
 * Data + Crédito/Débito) e lê o que vem abaixo. Linhas de saldo são puladas.
 */
export function lerCsv(texto: string): ExtratoLido {
  const avisos: string[] = [];
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
  const sep = [';', '\t', ','].map((s) => ({ s, n: (linhas.slice(0, 15).join('\n').match(new RegExp(s === '\t' ? '\\t' : `\\${s}`, 'g')) ?? []).length })).sort((a, b) => b.n - a.n)[0].s;
  let idx = -1; let cab: string[] = [];
  for (let i = 0; i < Math.min(linhas.length, 40); i++) {
    const cs = colunas(linhas[i], sep).map(sem);
    if (cs.some((c) => c.startsWith('data')) && cs.some((c) => /valor|credito|debito|entrada|saida/.test(c))) { idx = i; cab = cs; break; }
  }
  if (idx < 0) throw new Error('Não achei o cabeçalho do CSV. A primeira linha precisa ter as colunas Data e Valor (ou Crédito e Débito).');
  // Cada coluna serve a um papel só, e os padrões valem em ordem de preferência
  // (o 1º padrão em todas as colunas antes do 2º): "Data Lançamento" é a data,
  // não o histórico.
  const usadas = new Set<number>();
  const acha = (...re: RegExp[]) => {
    for (const r of re) {
      const i = cab.findIndex((c, k) => !usadas.has(k) && r.test(c));
      if (i >= 0) { usadas.add(i); return i; }
    }
    return -1;
  };
  const cData = acha(/^data( (do )?(lancamento|movimento|mov))?$/, /^data/);
  const cValor = acha(/^valor( \(r\$\))?$/, /^valor/);
  const cTipo = acha(/^(tipo|d\/c|c\/d|natureza)$/, /deb.?cred|cred.?deb|^d\/c|^c\/d/, /^tipo/, /natureza/);
  const cCred = acha(/credito/, /entrada/);
  const cDeb = acha(/debito/, /saida/);
  const cHist = acha(/historico/, /descricao/, /lancamento/, /memo/, /detalhe/);
  const cDoc = acha(/documento/, /^doc/, /^n[ºo°r]?[ ._]?doc/, /referencia/);
  const itens: ItemExtrato[] = [];
  const ignoradas: LinhaIgnorada[] = [];
  linhas.slice(idx + 1).forEach((l, k) => {
    const n = idx + 2 + k; // número da linha no arquivo (sem contar as vazias)
    const cs = colunas(l, sep);
    const hist = (cHist >= 0 ? cs[cHist] : '') || '';
    if (/^saldo/i.test(sem(hist))) return;
    const dt = data(cs[cData] ?? '');
    if (!dt) {
      // Rodapé/total sem data não é erro; com data escrita errada é (31/02, 2026-13-01...).
      if ((cs[cData] ?? '').trim()) ignoradas.push({ linha: n, texto: l.slice(0, 200), motivo: `Data inválida: "${(cs[cData] ?? '').trim().slice(0, 30)}"` });
      return;
    }
    let v: number | null = null;
    if (cValor >= 0 && cs[cValor]) {
      v = numero(cs[cValor]);
      // D / Débito / S / Saída / "-" na coluna de tipo = saída.
      if (v !== null && cTipo >= 0 && /^(d|s|-)/i.test(sem(cs[cTipo] ?? '').trim())) v = -Math.abs(v);
    } else {
      const c = cCred >= 0 ? numero(cs[cCred] ?? '') : null;
      const d = cDeb >= 0 ? numero(cs[cDeb] ?? '') : null;
      if (c) v = Math.abs(c); else if (d) v = -Math.abs(d);
    }
    if (v === null || v === 0) {
      ignoradas.push({ linha: n, texto: l.slice(0, 200), motivo: v === 0 ? 'Valor zero' : 'Valor ausente ou ilegível' });
      return;
    }
    itens.push({ data: dt, valor: Math.abs(v), tipo: v < 0 ? 'D' : 'C', documento: cDoc >= 0 ? cs[cDoc] || null : null, historico: limpa(hist).slice(0, 500) || 'Movimento', identificador: null });
  });
  if (!itens.length) avisos.push('Nenhum movimento encontrado abaixo do cabeçalho.');
  const datas = itens.map((i) => i.data).sort();
  return { formato: 'CSV', itens, dataInicial: datas[0] ?? null, dataFinal: datas[datas.length - 1] ?? null, saldoFinal: null, avisos, ignoradas };
}

export function lerExtrato(nomeArquivo: string, buf: Buffer): ExtratoLido {
  const texto = decodificar(buf);
  if (/<OFX>|OFXHEADER/i.test(texto.slice(0, 2000)) || /\.ofx$/i.test(nomeArquivo)) return lerOfx(texto);
  return lerCsv(texto);
}

/**
 * Chave de duplicidade: a mesma linha do mesmo extrato não entra duas vezes.
 * Com FITID (OFX) ele identifica o movimento; sem ele, data+valor+tipo+
 * documento+histórico e a ordem da repetição dentro do arquivo (dois PIX
 * iguais no mesmo dia continuam sendo dois).
 */
export function chavesDosItens(bancoId: string | null, itens: ItemExtrato[], basesOriginais?: Array<string | null>): string[] {
  const bases = basesDasChaves(itens);
  return bases.map((b, n) => chaveDaBase(bancoId, basesOriginais?.[n] || b));
}

/**
 * Parte da chave que vem do próprio arquivo (sem a conta). A prévia devolve
 * a de cada linha como veio no arquivo; se a pessoa edita a linha antes de
 * confirmar, a chave continua a do arquivo — senão o mesmo extrato
 * importado de novo não seria reconhecido como já importado.
 */
export function basesDasChaves(itens: ItemExtrato[]): string[] {
  const vistos = new Map<string, number>();
  return itens.map((i) => {
    const base = i.identificador
      ? `fitid|${i.identificador}|${i.data}|${i.valor.toFixed(2)}`
      : `${i.data}|${i.valor.toFixed(2)}|${i.tipo}|${i.documento ?? ''}|${sem(i.historico)}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return `${base}|${n}`;
  });
}

export function chaveDaBase(bancoId: string | null, base: string): string {
  return createHash('sha256').update(`${bancoId ?? '-'}|${base}`).digest('hex');
}
