/** 259000 → "R$ 2.590,00" */
export function formatarMoeda(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const resto = doisDigitos(centavos % 100);
  const milhares = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${milhares},${resto}`;
}

/** 2590 → "25,90" (texto usado para preencher o campo na edição) */
export function centavosParaTexto(centavos: number): string {
  return `${Math.floor(centavos / 100)},${doisDigitos(centavos % 100)}`;
}

/**
 * Lê o valor digitado ("25,90", "25.90", "1.234,56", "R$ 10") e devolve em centavos.
 * Retorna null quando o texto não é um valor válido.
 */
export function textoParaCentavos(texto: string): number | null {
  let limpo = texto.replace(/R\$|\s/g, '');
  if (limpo.includes(',')) {
    limpo = limpo.replace(/\./g, '').replace(',', '.');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) {
    return null;
  }
  return Math.round(Number(limpo) * 100);
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}
