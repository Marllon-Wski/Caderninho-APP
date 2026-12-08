import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { Venda, VendaServidor } from '../types';

const PORTA_API = 8000;
const TEMPO_LIMITE_MS = 10_000;

/**
 * Endereço da API (pasta api/).
 * 1. Se existir EXPO_PUBLIC_API_URL (arquivo .env ou eas.json), usa ele. É o caso do APK.
 * 2. No navegador, usa o mesmo computador que abriu a página.
 * 3. No Expo Go, usa o mesmo computador que está rodando o `npx expo start`.
 */
function descobrirUrlApi(): string {
  const configurada = process.env.EXPO_PUBLIC_API_URL;
  if (configurada) return configurada.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:${PORTA_API}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:${PORTA_API}`;
}

export const API_URL = descobrirUrlApi();

export class ErroApi extends Error {
  /** Código HTTP da resposta; indefinido quando nem foi possível falar com a API. */
  status?: number;

  constructor(mensagem: string, status?: number) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
  }

  get semConexao(): boolean {
    return this.status === undefined;
  }
}

async function requisicao<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const controle = new AbortController();
  const temporizador = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi(`Sem conexão com a API (${API_URL}).`);
  } finally {
    clearTimeout(temporizador);
  }

  if (resposta.status === 204) return undefined as T;
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const mensagem = dados?.erro ?? dados?.detail ?? `A API respondeu com erro ${resposta.status}.`;
    throw new ErroApi(typeof mensagem === 'string' ? mensagem : JSON.stringify(mensagem), resposta.status);
  }
  return dados as T;
}

/** Cria ou substitui a venda na API (PUT /vendas/:uuid). Devolve como ela ficou no servidor. */
export function salvarVendaNaApi(venda: Venda): Promise<VendaServidor> {
  return requisicao<VendaServidor>('PUT', `/vendas/${encodeURIComponent(venda.uuid)}`, {
    cliente: venda.cliente,
    produto: venda.produto,
    valorCentavos: venda.valorCentavos,
    dataVenda: venda.dataVenda,
    dataVencimento: venda.dataVencimento,
    formaPagamento: venda.formaPagamento,
    telefone: venda.telefone,
    fotoUri: venda.fotoUri,
    dataPagamento: venda.dataPagamento,
    atualizadoEm: venda.atualizadoEm,
  });
}

/** Exclui a venda na API (DELETE /vendas/:uuid). Se ela já não existe lá, está tudo certo também. */
export async function excluirVendaNaApi(uuid: string): Promise<void> {
  try {
    await requisicao<void>('DELETE', `/vendas/${encodeURIComponent(uuid)}`);
  } catch (erro) {
    if (erro instanceof ErroApi && erro.status === 404) return;
    throw erro;
  }
}

/** O que mudou na API desde a versão informada (GET /vendas/alteracoes). */
export function buscarAlteracoes(desde: number): Promise<{ versao: number; vendas: VendaServidor[] }> {
  return requisicao('GET', `/vendas/alteracoes?desde=${desde}`);
}
