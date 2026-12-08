import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CORES } from '../constants/cores';

interface Props {
  titulo: string;
  subtitulo?: string;
  mostrarVoltar?: boolean;
}

export function Cabecalho({ titulo, subtitulo, mostrarVoltar = false }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
      {mostrarVoltar && (
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.voltar}>
          <Text style={styles.voltarTexto}>‹ Voltar</Text>
        </Pressable>
      )}
      <Text style={styles.titulo}>{titulo}</Text>
      {subtitulo ? <Text style={styles.subtitulo}>{subtitulo}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: CORES.primaria,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  voltar: {
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  voltarTexto: {
    color: '#CCFBF1',
    fontSize: 16,
  },
  titulo: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  subtitulo: {
    color: '#CCFBF1',
    fontSize: 15,
    marginTop: 4,
  },
});
