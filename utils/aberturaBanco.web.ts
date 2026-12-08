/**
 * No navegador, o expo-sqlite guarda o banco no armazenamento privado do site (OPFS) e prende o arquivo
 * para uso exclusivo. Isso falha com "NoModificationAllowedError: createSyncAccessHandle" quando:
 *   1. o app está aberto em outra aba; ou
 *   2. a página acabou de recarregar e a página anterior ainda não soltou o arquivo.
 * E depois de falhar uma vez, o expo-sqlite não tenta de novo até a página recarregar.
 * Por isso o banco só é aberto depois de garantir que ninguém mais está com ele.
 */

const NOME_TRAVA = 'caderninho-banco';
const CHAVE_TENTATIVAS = 'caderninho-tentativas-banco';
const MAXIMO_TENTATIVAS = 5;

type Locks = {
  request(
    nome: string,
    opcoes: { ifAvailable?: boolean },
    acao: (trava: object | null) => Promise<void> | void,
  ): Promise<void>;
};

function locksDoNavegador(): Locks | null {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: Locks }) : null;
  return nav?.locks ?? null;
}

/**
 * Resolve quando esta aba for a única com o banco. Se outra aba estiver aberta, chama `aoEsperar`
 * e continua esperando: assim que a outra aba fechar, o app desta aba abre sozinho.
 * A trava fica presa enquanto esta aba existir e é solta pelo navegador quando ela fecha ou recarrega.
 */
export function aguardarBancoLivre(aoEsperar: () => void): Promise<void> {
  const locks = locksDoNavegador();
  if (!locks) return Promise.resolve();

  return new Promise((resolve) => {
    const segurarParaSempre = () => {
      resolve();
      return new Promise<void>(() => {});
    };
    locks.request(NOME_TRAVA, { ifAvailable: true }, (trava) => {
      if (trava) return segurarParaSempre();
      aoEsperar();
      locks.request(NOME_TRAVA, {}, segurarParaSempre);
    });
  });
}

function eConflitoDeArquivo(erro: unknown): boolean {
  const texto = erro instanceof Error ? `${erro.name} ${erro.message}` : String(erro);
  return /NoModificationAllowed|createSyncAccessHandle|Access Handle|AccessHandlePoolVFS|Invalid VFS state/i.test(texto);
}

function lerTentativas(): number {
  try {
    return Number(sessionStorage.getItem(CHAVE_TENTATIVAS)) || 0;
  } catch {
    return MAXIMO_TENTATIVAS;
  }
}

/**
 * Se a abertura falhou porque a página anterior ainda prendia o arquivo, recarrega a página depois de
 * uma pequena espera (que aumenta a cada tentativa). Devolve true se vai recarregar.
 */
export function tentarDeNovoAposFalha(erro: unknown): boolean {
  if (!eConflitoDeArquivo(erro)) return false;
  const tentativas = lerTentativas();
  if (tentativas >= MAXIMO_TENTATIVAS) return false;
  try {
    sessionStorage.setItem(CHAVE_TENTATIVAS, String(tentativas + 1));
  } catch {
    return false;
  }
  setTimeout(() => window.location.reload(), 300 * (tentativas + 1));
  return true;
}

export function marcarAberturaComSucesso(): void {
  try {
    sessionStorage.removeItem(CHAVE_TENTATIVAS);
  } catch {
    // Sem sessionStorage não há contador para zerar.
  }
}
