import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CORES } from '../constants/cores';
import { prepararBanco } from '../database';
import { iniciarSincronizacaoAutomatica } from '../servicos/sincronizacao';
import { aguardarBancoLivre, marcarAberturaComSucesso, tentarDeNovoAposFalha } from '../utils/aberturaBanco';
import { instalarAlertaWeb } from '../utils/alertaWeb';

if (Platform.OS === 'web') {
  instalarAlertaWeb();
}

type EstadoBanco = 'abrindo' | 'outra_aba' | 'pronto' | 'erro';

export default function RootLayout() {
  const [estado, setEstado] = useState<EstadoBanco>('abrindo');

  // Com o banco aberto, liga a sincronização com a API (envia o que foi feito offline e baixa as novidades).
  useEffect(() => {
    if (estado !== 'pronto') return;
    return iniciarSincronizacaoAutomatica();
  }, [estado]);

  useEffect(() => {
    let ativo = true;
    aguardarBancoLivre(() => ativo && setEstado('outra_aba'))
      .then(() => {
        if (ativo) setEstado('abrindo');
        return prepararBanco();
      })
      .then(() => {
        marcarAberturaComSucesso();
        if (ativo) setEstado('pronto');
      })
      .catch((erro) => {
        console.error('Falha ao abrir o banco', erro);
        // Se for o conflito de quando a página recarrega, a página recarrega sozinha e tenta de novo.
        if (!tentarDeNovoAposFalha(erro) && ativo) setEstado('erro');
      });
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={estado === 'pronto' ? 'light' : 'dark'} />
      {estado === 'pronto' ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: CORES.fundo } }} />
      ) : (
        <AvisoBanco estado={estado} />
      )}
    </SafeAreaProvider>
  );
}

function AvisoBanco({ estado }: { estado: Exclude<EstadoBanco, 'pronto'> }) {
  if (estado === 'abrindo') {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={CORES.primaria} />
      </View>
    );
  }

  const outraAba = estado === 'outra_aba';
  return (
    <View style={styles.centro}>
      <Text style={styles.titulo}>{outraAba ? 'O Caderninho já está aberto em outra aba' : 'Não foi possível abrir as suas vendas'}</Text>
      <Text style={styles.texto}>
        {outraAba
          ? 'Feche a outra aba e o app abre aqui sozinho.'
          : 'Feche as outras abas do Caderninho e tente de novo.'}
      </Text>
      {outraAba ? (
        <ActivityIndicator color={CORES.primaria} />
      ) : (
        <Pressable
          onPress={() => (Platform.OS === 'web' ? window.location.reload() : undefined)}
          style={({ pressed }) => [styles.botao, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.botaoTexto}>Tentar de novo</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
    backgroundColor: CORES.fundo,
  },
  titulo: {
    fontSize: 20,
    fontWeight: '700',
    color: CORES.texto,
    textAlign: 'center',
  },
  texto: {
    fontSize: 16,
    color: CORES.textoSuave,
    textAlign: 'center',
  },
  botao: {
    backgroundColor: CORES.primaria,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 28,
  },
  botaoTexto: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
