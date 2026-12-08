import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  apagarExcluida,
  aplicarDoServidor,
  avisarMudancasDoServidor,
  contarPendentes,
  gravarMeta,
  lerMeta,
  listarPendentes,
  marcarSincronizada,
  marcarTodasParaEnvio,
  ouvirMudancas,
} from '../database';
import { buscarAlteracoes, ErroApi, excluirVendaNaApi, salvarVendaNaApi } from './api';

/**
 * Sincronização entre o SQLite do aparelho e a API:
 *   1. ENVIAR: manda para a API cada venda criada, editada, paga ou excluída offline.
 *   2. RECEBER: baixa o que mudou na API (feito em outro aparelho) desde a última vez.
 * Roda ao abrir o app, depois de cada alteração, quando a internet volta e a cada 20 segundos.
 */

const INTERVALO_MS = 20_000;
const CHAVE_VERSAO = 'versao_servidor';

export type SituacaoSincronizacao = 'iniciando' | 'sincronizando' | 'ok' | 'offline' | 'erro';

export interface EstadoSincronizacao {
  situacao: SituacaoSincronizacao;
  /** Quantas vendas têm alteração ainda não enviada. */
  pendentes: number;
  ultimaSincronizacao: string | null;
  mensagem: string | null;
}

let estado: EstadoSincronizacao = { situacao: 'iniciando', pendentes: 0, ultimaSincronizacao: null, mensagem: null };
const ouvintesEstado = new Set<() => void>();

function atualizarEstado(parcial: Partial<EstadoSincronizacao>): void {
  estado = { ...estado, ...parcial };
  ouvintesEstado.forEach((ouvinte) => ouvinte());
}

function assinarEstado(ouvinte: () => void): () => void {
  ouvintesEstado.add(ouvinte);
  return () => {
    ouvintesEstado.delete(ouvinte);
  };
}

/** Hook para as telas mostrarem a situação da sincronização. */
export function useEstadoSincronizacao(): EstadoSincronizacao {
  return useSyncExternalStore(assinarEstado, () => estado, () => estado);
}

let emAndamento: Promise<void> | null = null;
let repetir = false;

/** Sincroniza agora. Se já estiver sincronizando, faz mais uma rodada no final. */
export function sincronizar(): Promise<void> {
  if (emAndamento) {
    repetir = true;
    return emAndamento;
  }
  emAndamento = (async () => {
    try {
      do {
        repetir = false;
        await rodada();
      } while (repetir);
    } finally {
      emAndamento = null;
    }
  })();
  return emAndamento;
}

async function rodada(): Promise<void> {
  atualizarEstado({ situacao: 'sincronizando' });
  try {
    const mudouEnviando = await enviarPendentes();
    const mudouRecebendo = await receberAlteracoes();
    if (mudouEnviando || mudouRecebendo) avisarMudancasDoServidor();
    // Se alguma venda foi recusada, enviarPendentes deixou a mensagem em estado.mensagem.
    atualizarEstado({
      situacao: estado.mensagem ? 'erro' : 'ok',
      pendentes: await contarPendentes(),
      ultimaSincronizacao: new Date().toISOString(),
    });
  } catch (erro) {
    const semConexao = erro instanceof ErroApi && erro.semConexao;
    atualizarEstado({
      situacao: semConexao ? 'offline' : 'erro',
      pendentes: await contarPendentes().catch(() => estado.pendentes),
      mensagem: erro instanceof Error ? erro.message : String(erro),
    });
  }
}

/** Envia as alterações feitas no aparelho. Devolve true se a API devolveu algo que mudou o aparelho. */
async function enviarPendentes(): Promise<boolean> {
  let mudou = false;
  atualizarEstado({ mensagem: null });
  for (const pendente of await listarPendentes()) {
    try {
      if (pendente.excluido) {
        await excluirVendaNaApi(pendente.uuid);
        await apagarExcluida(pendente.id);
        continue;
      }
      const noServidor = await salvarVendaNaApi(pendente.venda);
      await marcarSincronizada(pendente.id, pendente.atualizadoEm);
      // A API mantém a alteração mais recente. Se a dela ganhou, traz a dela para o aparelho.
      const servidorGanhou =
        noServidor.excluida || new Date(noServidor.atualizadoEm).toISOString() !== pendente.atualizadoEm;
      if (servidorGanhou && (await aplicarDoServidor(noServidor))) mudou = true;
    } catch (erro) {
      // Sem conexão: para tudo e tenta depois. Venda recusada (ex.: dado inválido): pula e segue com as outras.
      if (erro instanceof ErroApi && erro.status !== undefined && erro.status >= 400 && erro.status < 500) {
        atualizarEstado({ mensagem: `Venda de ${pendente.venda.cliente} recusada pela API: ${erro.message}` });
        continue;
      }
      throw erro;
    }
  }
  return mudou;
}

/** Baixa o que mudou na API desde a última vez. Devolve true se algo mudou no aparelho. */
async function receberAlteracoes(): Promise<boolean> {
  const desde = Number(await lerMeta(CHAVE_VERSAO)) || 0;
  const { versao, vendas } = await buscarAlteracoes(desde);

  if (versao < desde) {
    // A API voltou para uma versão anterior (o banco dela foi apagado): reenvia tudo o que o aparelho tem.
    await marcarTodasParaEnvio();
    await gravarMeta(CHAVE_VERSAO, '0');
    repetir = true;
    return false;
  }

  let mudou = false;
  for (const venda of vendas) {
    if (await aplicarDoServidor(venda)) mudou = true;
  }
  await gravarMeta(CHAVE_VERSAO, String(versao));
  return mudou;
}

/** Liga a sincronização automática. Devolve a função que desliga. */
export function iniciarSincronizacaoAutomatica(): () => void {
  sincronizar();

  const pararDeOuvirMudancas = ouvirMudancas((origem) => {
    if (origem === 'local') sincronizar();
  });
  const assinaturaRede = Network.addNetworkStateListener(({ isConnected }) => {
    if (isConnected) sincronizar();
  });
  const assinaturaApp = AppState.addEventListener('change', (situacao) => {
    if (situacao === 'active') sincronizar();
  });
  const temporizador = setInterval(sincronizar, INTERVALO_MS);

  return () => {
    pararDeOuvirMudancas();
    assinaturaRede.remove();
    assinaturaApp.remove();
    clearInterval(temporizador);
  };
}
