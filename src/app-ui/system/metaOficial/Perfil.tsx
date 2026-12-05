/**
 * Meta Oficial → Perfil. Perfil do WhatsApp do número oficial (o que aparece para quem
 * recebe a mensagem): foto, "sobre", descrição, endereço, e-mail, sites e categoria.
 * Lido e gravado na Meta por /api/meta/whatsapp/perfil (limites em src/lib/meta/perfilComercial.ts).
 */
import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { ImageUp, Loader2, Save, UserRound } from 'lucide-react';
import { apiBase } from '../../../lib/apiBase';
import { cabecalhos, lerErro } from '../../../lib/meta/clienteHttp';
import { Permissao, usePode } from '../../../lib/permissoes/Permissao';
import { LIMITES_PERFIL, TIPOS_FOTO, VERTICAIS, validarFoto, validarPerfil, type EdicaoPerfil, type PerfilComercial } from '../../../lib/meta/perfilComercial';

const BASE = `${apiBase}/meta/whatsapp/perfil`;
const PERM_EDITAR = 'whatsapp_oficial.perfil.editar';

type Estado =
  | { estado: 'carregando' }
  | { estado: 'erro'; msg: string }
  | { estado: 'sem-conexao' }
  | { estado: 'ok'; perfil: PerfilComercial };

type Form = { about: string; description: string; address: string; email: string; site1: string; site2: string; vertical: string };

const cartao = 'rounded-[18px] border border-[#e8ecf1] bg-white p-5 md:rounded-[22px] dark:border-slate-700 dark:bg-slate-800 space-y-4';
const titulo = 'flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100';
const rotulo = 'block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1';
const dica = 'text-xs text-slate-500 dark:text-slate-400';
const campo = 'w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-900';
const PRIM = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-blue-600 px-3.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50';
const SEC = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

function paraForm(p: PerfilComercial): Form {
  return {
    about: p.about,
    description: p.description,
    address: p.address,
    email: p.email,
    site1: p.websites[0] ?? '',
    site2: p.websites[1] ?? '',
    vertical: p.vertical,
  };
}

/** Só o que mudou em relação ao que a Meta devolveu. */
function diferencas(f: Form, p: PerfilComercial): EdicaoPerfil {
  const e: EdicaoPerfil = {};
  for (const k of ['about', 'description', 'address', 'email', 'vertical'] as const) {
    if (f[k].trim() !== p[k]) e[k] = f[k].trim();
  }
  const sites = [f.site1, f.site2].map((s) => s.trim()).filter(Boolean);
  if (sites.join('\n') !== p.websites.join('\n')) e.websites = sites;
  return e;
}

async function buscarPerfil(): Promise<Estado> {
  try {
    const r = await fetch(BASE, { headers: cabecalhos(), cache: 'no-store' });
    if (!r.ok) return { estado: 'erro', msg: await lerErro(r) };
    const j = (await r.json()) as { conectado: boolean; perfil?: PerfilComercial };
    if (!j.conectado || !j.perfil) return { estado: 'sem-conexao' };
    return { estado: 'ok', perfil: j.perfil };
  } catch {
    return { estado: 'erro', msg: 'Não foi possível falar com o servidor.' };
  }
}

function Contador({ atual, max }: { atual: number; max: number }) {
  return <span className={`text-xs ${atual > max ? 'text-red-600' : 'text-slate-400'}`}>{atual}/{max}</span>;
}

export default function Perfil({ irPara }: { irPara: (aba: string) => void }) {
  const pode = usePode();
  const podeEditar = pode(PERM_EDITAR);
  const [dados, setDados] = useState<Estado>({ estado: 'carregando' });
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  const aplicar = (p: PerfilComercial) => {
    setDados({ estado: 'ok', perfil: p });
    setForm(paraForm(p));
  };

  const receber = useCallback((e: Estado) => {
    setDados(e);
    if (e.estado === 'ok') setForm(paraForm(e.perfil));
  }, []);

  useEffect(() => {
    let vivo = true;
    void buscarPerfil().then((e) => vivo && receber(e));
    return () => {
      vivo = false;
    };
  }, [receber]);

  const recarregar = () => {
    setDados({ estado: 'carregando' });
    void buscarPerfil().then(receber);
  };

  if (dados.estado === 'carregando') {
    return (
      <div className={cartao}>
        <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> Carregando o perfil na Meta…</div>
      </div>
    );
  }
  if (dados.estado === 'erro') {
    return (
      <div className={cartao}>
        <p className="text-sm text-red-700 dark:text-red-300">{dados.msg}</p>
        <button type="button" className={SEC} onClick={recarregar} data-sem-permissao="só relê o perfil; a leitura já exige whatsapp_oficial.perfil.view">Tentar de novo</button>
      </div>
    );
  }
  if (dados.estado === 'sem-conexao' || !form) {
    return (
      <div className={cartao}>
        <h2 className={titulo}><UserRound className="size-4" /> Perfil do WhatsApp</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Conecte o número oficial para editar o perfil que as pessoas veem no WhatsApp.</p>
        <button type="button" className={SEC} onClick={() => irPara('conexao')}>Abrir Conexão</button>
      </div>
    );
  }

  const perfil = dados.perfil;
  const edicao = diferencas(form, perfil);
  const mudou = Object.keys(edicao).length > 0;
  const erros = validarPerfil(edicao);
  const muda = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const salvar = async () => {
    if (!mudou || erros.length) return;
    setSalvando(true);
    setMsg(null);
    try {
      const r = await fetch(BASE, { method: 'POST', headers: cabecalhos(true), body: JSON.stringify(edicao) });
      if (!r.ok) {
        setMsg({ tipo: 'erro', texto: await lerErro(r) });
        return;
      }
      const j = (await r.json()) as { perfil: PerfilComercial };
      aplicar(j.perfil);
      setMsg({ tipo: 'ok', texto: 'A Meta confirmou as alterações do perfil.' });
    } catch {
      setMsg({ tipo: 'erro', texto: 'Não foi possível falar com o servidor.' });
    } finally {
      setSalvando(false);
    }
  };

  const enviarFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    const erro = validarFoto({ tipo: arquivo.type, tamanho: arquivo.size });
    if (erro) {
      setMsg({ tipo: 'erro', texto: erro });
      return;
    }
    setEnviandoFoto(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('foto', arquivo);
      const r = await fetch(`${BASE}/foto`, { method: 'POST', headers: cabecalhos(), body: fd });
      if (!r.ok) {
        setMsg({ tipo: 'erro', texto: await lerErro(r) });
        return;
      }
      const j = (await r.json()) as { perfil: PerfilComercial };
      aplicar(j.perfil);
      setMsg({ tipo: 'ok', texto: 'A Meta confirmou a nova foto do perfil.' });
    } catch {
      setMsg({ tipo: 'erro', texto: 'Não foi possível falar com o servidor.' });
    } finally {
      setEnviandoFoto(false);
    }
  };

  const bloqueado = !podeEditar || salvando;

  return (
    <div className="space-y-3">
      <section className={cartao}>
        <h2 className={titulo}><UserRound className="size-4" /> Foto do perfil</h2>
        <div className="flex flex-wrap items-center gap-4">
          {perfil.fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL externa da Meta, sem otimização do Next
            <img src={perfil.fotoUrl} alt="Foto atual do perfil do WhatsApp" className="size-20 rounded-full border border-slate-200 object-cover dark:border-slate-600" />
          ) : (
            <div className="grid size-20 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-700"><UserRound className="size-8" /></div>
          )}
          <div className="space-y-1">
            {/* Mesma chave do "Salvar na Meta" (marcada abaixo); a rota /perfil/foto exige a mesma. */}
            {podeEditar && (
              <label className={`${SEC} cursor-pointer ${enviandoFoto ? 'pointer-events-none opacity-50' : ''}`}>
                {enviandoFoto ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />} Trocar foto
                <input type="file" accept={TIPOS_FOTO.join(',')} className="sr-only" onChange={(e) => void enviarFoto(e)} disabled={enviandoFoto} />
              </label>
            )}
            <p className={dica}>JPG ou PNG, até 5 MB. A foto vai direto para a Meta.</p>
          </div>
        </div>
      </section>

      <section className={cartao}>
        <h2 className={titulo}>Informações do perfil</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="perfil-about" className={rotulo}>Sobre (recado)</label>
              <Contador atual={form.about.length} max={LIMITES_PERFIL.about} />
            </div>
            <input id="perfil-about" value={form.about} onChange={muda('about')} disabled={bloqueado} className={`${campo} h-10`} />
            <p className={dica}>Frase curta que aparece abaixo do nome. Não pode ficar vazia.</p>
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="perfil-descricao" className={rotulo}>Descrição</label>
              <Contador atual={form.description.length} max={LIMITES_PERFIL.description} />
            </div>
            <textarea id="perfil-descricao" rows={4} value={form.description} onChange={muda('description')} disabled={bloqueado} className={`${campo} py-2`} />
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="perfil-endereco" className={rotulo}>Endereço</label>
              <Contador atual={form.address.length} max={LIMITES_PERFIL.address} />
            </div>
            <input id="perfil-endereco" value={form.address} onChange={muda('address')} disabled={bloqueado} className={`${campo} h-10`} />
          </div>
          <div>
            <label htmlFor="perfil-email" className={rotulo}>E-mail</label>
            <input id="perfil-email" type="email" value={form.email} onChange={muda('email')} disabled={bloqueado} className={`${campo} h-10`} />
          </div>
          <div>
            <label htmlFor="perfil-categoria" className={rotulo}>Categoria</label>
            <select id="perfil-categoria" value={form.vertical} onChange={muda('vertical')} disabled={bloqueado} className={`${campo} h-10`}>
              {VERTICAIS.map((v) => <option key={v.valor} value={v.valor}>{v.rotulo}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="perfil-site1" className={rotulo}>Site 1</label>
            <input id="perfil-site1" type="url" placeholder="https://" value={form.site1} onChange={muda('site1')} disabled={bloqueado} className={`${campo} h-10`} />
          </div>
          <div>
            <label htmlFor="perfil-site2" className={rotulo}>Site 2</label>
            <input id="perfil-site2" type="url" placeholder="https://" value={form.site2} onChange={muda('site2')} disabled={bloqueado} className={`${campo} h-10`} />
          </div>
        </div>

        {mudou && erros.length > 0 && (
          <ul className="list-disc pl-5 text-sm text-red-700 dark:text-red-300">
            {erros.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        {msg && (
          <p role="status" className={`text-sm ${msg.tipo === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{msg.texto}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Permissao chave="whatsapp_oficial.perfil.editar" rotulo="Editar perfil do WhatsApp" herda="whatsapp_oficial.perfil.view">
            <button type="button" className={PRIM} onClick={() => void salvar()} disabled={!mudou || erros.length > 0 || salvando}>
              {salvando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Salvar na Meta
            </button>
          </Permissao>
          {podeEditar && (
            <button type="button" className={SEC} onClick={() => { setForm(paraForm(perfil)); setMsg(null); }} disabled={!mudou || salvando}>
              Desfazer
            </button>
          )}
          {!podeEditar && <span className={dica}>Você pode ver o perfil, mas não editar.</span>}
        </div>
      </section>
    </div>
  );
}
