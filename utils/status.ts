import { StatusVenda, Venda } from '../types';
import { diferencaEmDias, formatarDataHora, hojeIso } from './datas';

/** Quantos dias antes do vencimento a venda passa a ser "Vence logo". */
export const DIAS_PARA_ALERTA = 3;

export const STATUS_INFO: Record<StatusVenda, { rotulo: string; cor: string; fundo: string }> = {
  a_receber: { rotulo: 'A receber', cor: '#1D4ED8', fundo: '#DBEAFE' },
  vence_logo: { rotulo: 'Vence logo', cor: '#A16207', fundo: '#FEF3C7' },
  atrasado: { rotulo: 'Atrasado', cor: '#B91C1C', fundo: '#FEE2E2' },
  pago: { rotulo: 'Pago', cor: '#15803D', fundo: '#DCFCE7' },
};

/** Ordem usada nos filtros da listagem. */
export const ORDEM_STATUS: StatusVenda[] = ['a_receber', 'vence_logo', 'atrasado', 'pago'];

/** Dias que faltam até o vencimento (negativo quando já passou). */
export function diasAteVencimento(venda: Venda, hoje = hojeIso()): number {
  return diferencaEmDias(hoje, venda.dataVencimento);
}

/**
 * Regra do status:
 * - marcada como paga → Pago
 * - vencimento já passou → Atrasado
 * - vence hoje ou em até 3 dias → Vence logo
 * - faltam mais de 3 dias → A receber
 */
export function calcularStatus(venda: Venda, hoje = hojeIso()): StatusVenda {
  if (venda.dataPagamento) {
    return 'pago';
  }
  const dias = diasAteVencimento(venda, hoje);
  if (dias < 0) {
    return 'atrasado';
  }
  if (dias <= DIAS_PARA_ALERTA) {
    return 'vence_logo';
  }
  return 'a_receber';
}

/** Frase curta sobre o prazo, ex.: "Vence em 5 dias", "Vence hoje", "Atrasado há 2 dias". */
export function descreverPrazo(venda: Venda, hoje = hojeIso()): string {
  if (venda.dataPagamento) {
    return `Pago em ${formatarDataHora(venda.dataPagamento)}`;
  }
  const dias = diasAteVencimento(venda, hoje);
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  if (dias > 1) return `Vence em ${dias} dias`;
  if (dias === -1) return 'Atrasado há 1 dia';
  return `Atrasado há ${-dias} dias`;
}
