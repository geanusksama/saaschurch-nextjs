import { apiBase } from '../../lib/apiBase';

/** Chamada às rotas do Financeiro com o token da sessão; erro vira Error com a mensagem da rota. */
export async function apiFin<T = unknown>(caminho: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('mrm_token');
  const ehForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(`${apiBase}${caminho}`, {
    cache: 'no-store',
    ...init,
    headers: {
      ...(ehForm || !init.body ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error((json && (json.error || json.message)) || `Erro ${res.status}`);
  return json as T;
}

export const brl = (v: number | null | undefined) =>
  (Number(v ?? 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const dataBr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');

export function usuarioSalvo(): { profileType?: string; churchId?: string; churchName?: string } {
  try { return JSON.parse(localStorage.getItem('mrm_user') || '{}'); } catch { return {}; }
}

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export type ContaBanco = { id: string; nome: string; codigo: string | null; tipo_conta: string | null; is_default: boolean };

/** Contas (bancos/caixas) do campo ativo — mesma consulta da tela de Lançamento. */
export async function carregarContas(): Promise<ContaBanco[]> {
  const { supabase } = await import('../../lib/supabaseClient');
  let campo: string | null = localStorage.getItem('mrm_active_field_id');
  if (!campo) { try { campo = JSON.parse(localStorage.getItem('mrm_user') || '{}').campoId || null; } catch { campo = null; } }
  let q = supabase.from('bancos').select('id, nome, codigo, tipo_conta, is_default').eq('ativo', true).order('codigo').order('nome');
  if (campo) q = q.eq('campo_id', campo);
  const { data } = await q;
  return (data || []) as ContaBanco[];
}
