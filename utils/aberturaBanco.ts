/**
 * No celular o banco SQLite não tem os problemas do navegador: abre direto, sem espera nem novas tentativas.
 * A versão para navegador fica em aberturaBanco.web.ts.
 */
export async function aguardarBancoLivre(_aoEsperar: () => void): Promise<void> {}

export function tentarDeNovoAposFalha(_erro: unknown): boolean {
  return false;
}

export function marcarAberturaComSucesso(): void {}
