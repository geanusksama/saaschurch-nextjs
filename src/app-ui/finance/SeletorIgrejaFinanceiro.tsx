import { useState } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { ChurchPickerModal, type ChurchOption } from './ChurchPickerModal';
import { usuarioSalvo } from './financeiroApi';

/**
 * Botão de igreja das telas de caixa. Perfil igreja fica preso à própria
 * igreja; os demais escolhem pelo seletor padrão de Finanças.
 */
export function SeletorIgrejaFinanceiro({ igreja, onChange }: { igreja: ChurchOption | null; onChange: (c: ChurchOption | null) => void }) {
  const [aberto, setAberto] = useState(false);
  const fixo = usuarioSalvo().profileType === 'church';
  return (
    <>
      <button
        type="button"
        disabled={fixo}
        onClick={() => setAberto(true)}
        className="flex h-10 min-w-[240px] max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-sm text-slate-800 hover:border-slate-300 disabled:cursor-default disabled:bg-slate-50 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
      >
        <Building2 className="h-4 w-4 flex-shrink-0 text-emerald-600" />
        <span className="flex-1 truncate">{igreja?.name || 'Escolha a igreja'}</span>
        {!fixo && <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {aberto && (
        <ChurchPickerModal
          onClose={() => setAberto(false)}
          onSelect={(c) => { setAberto(false); if (c) onChange(c); }}
        />
      )}
    </>
  );
}

/** Igreja inicial: a do usuário quando ele é perfil igreja. */
export function igrejaInicial(): ChurchOption | null {
  const u = usuarioSalvo();
  return u.profileType === 'church' && u.churchId ? { id: u.churchId, name: u.churchName || 'Minha igreja' } : null;
}
