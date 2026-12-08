import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { CORES } from '../constants/cores';
import { sincronizar, useEstadoSincronizacao } from '../servicos/sincronizacao';
import { formatarDataHora } from '../utils/datas';

/** Faixa que mostra se as vendas já estão salvas na API. Tocar nela sincroniza na hora. */
export function StatusSincronizacao() {
  const { situacao, pendentes, ultimaSincronizacao, mensagem } = useEstadoSincronizacao();
  const aguardando = pendentes === 1 ? '1 alteração aguardando envio' : `${pendentes} alterações aguardando envio`;

  let texto: string;
  let cor = CORES.textoSuave;
  let fundo = '#ECE8DF';
  switch (situacao) {
    case 'iniciando':
    case 'sincronizando':
      texto = 'Sincronizando com a API...';
      break;
    case 'offline':
      texto = pendentes > 0 ? `Offline: ${aguardando}. Toque para tentar de novo.` : 'Offline: sem conexão com a API.';
      cor = '#92400E';
      fundo = '#FEF3C7';
      break;
    case 'erro':
      texto = mensagem ?? 'Erro ao sincronizar.';
      cor = CORES.erro;
      fundo = '#FEE2E2';
      break;
    default:
      texto =
        pendentes > 0
          ? aguardando
          : `Tudo salvo na API${ultimaSincronizacao ? ` · ${formatarDataHora(ultimaSincronizacao)}` : ''}`;
      cor = '#15803D';
      fundo = '#DCFCE7';
  }

  return (
    <Pressable
      onPress={() => sincronizar()}
      style={({ pressed }) => [styles.faixa, { backgroundColor: fundo }, pressed && styles.pressionado]}
      accessibilityRole="button"
      accessibilityHint="Sincroniza as vendas com a API agora"
    >
      {situacao === 'sincronizando' || situacao === 'iniciando' ? <ActivityIndicator size="small" color={cor} /> : null}
      <Text style={[styles.texto, { color: cor }]} numberOfLines={2}>
        {texto}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  texto: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  pressionado: {
    opacity: 0.7,
  },
});
