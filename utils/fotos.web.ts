/**
 * Versão para navegador: a galeria da web já devolve a imagem embutida no próprio endereço (data URI),
 * então não há arquivo temporário para copiar nem para apagar.
 */
export async function guardarFoto(uriTemporaria: string): Promise<string> {
  return uriTemporaria;
}

export function apagarFoto(_uri: string | null): void {}
