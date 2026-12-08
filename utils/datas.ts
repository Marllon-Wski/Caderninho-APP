const MS_POR_DIA = 24 * 60 * 60 * 1000;

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Converte um Date para AAAA-MM-DD usando o fuso do aparelho. */
export function dataParaIso(data: Date): string {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

/** Converte AAAA-MM-DD para um Date à meia-noite local (sem deslocamento de fuso). */
export function isoParaData(iso: string): Date {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

export function hojeIso(): string {
  return dataParaIso(new Date());
}

export function somarDias(iso: string, dias: number): string {
  const data = isoParaData(iso);
  data.setDate(data.getDate() + dias);
  return dataParaIso(data);
}

/** Diferença em dias de calendário entre duas datas AAAA-MM-DD (positivo quando `ate` é depois de `de`). */
export function diferencaEmDias(de: string, ate: string): number {
  // Math.round absorve a hora a mais/a menos de mudanças de horário de verão.
  return Math.round((isoParaData(ate).getTime() - isoParaData(de).getTime()) / MS_POR_DIA);
}

/** AAAA-MM-DD → DD/MM/AAAA */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Data e hora completas (ISO 8601) → "DD/MM/AAAA às HH:MM" */
export function formatarDataHora(isoCompleto: string): string {
  const data = new Date(isoCompleto);
  return `${formatarData(dataParaIso(data))} às ${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
}
