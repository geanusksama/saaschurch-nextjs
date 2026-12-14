/**
 * Estado de uma tela guardado enquanto o sistema está aberto, para a pessoa
 * sair (abrir um membro, por exemplo) e voltar sem refazer a busca. Vive só na
 * memória da aba: recarregar a página começa do zero. A chave leva usuário e
 * campo, para o estado de um nunca aparecer para outro.
 */
const telas = new Map<string, unknown>();

export function lerMemoriaTela<T>(chave: string): T | null {
  return (telas.get(chave) as T | undefined) ?? null;
}

export function guardarMemoriaTela<T>(chave: string, estado: T): void {
  telas.set(chave, estado);
}
