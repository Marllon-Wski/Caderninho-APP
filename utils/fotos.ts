import { Directory, File, Paths } from 'expo-file-system';

const pastaFotos = new Directory(Paths.document, 'fotos');

/**
 * A câmera e a galeria devolvem a foto numa pasta temporária, que o sistema pode limpar.
 * Esta função copia a foto para a pasta permanente do app e devolve o novo endereço.
 */
export async function guardarFoto(uriTemporaria: string): Promise<string> {
  if (!pastaFotos.exists) {
    pastaFotos.create({ intermediates: true });
  }
  const extensao = uriTemporaria.split('.').pop()?.toLowerCase() || 'jpg';
  const destino = new File(pastaFotos, `venda-${Date.now()}.${extensao}`);
  await new File(uriTemporaria).copy(destino);
  return destino.uri;
}

/** Apaga uma foto guardada pelo app. Ignora fotos que já não existem. */
export function apagarFoto(uri: string | null): void {
  if (!uri) return;
  try {
    const arquivo = new File(uri);
    if (arquivo.exists) {
      arquivo.delete();
    }
  } catch {
    // A venda continua válida mesmo que a foto antiga não possa ser apagada.
  }
}
