import { StyleSheet, Text, View } from 'react-native';

import { StatusVenda } from '../types';
import { STATUS_INFO } from '../utils/status';

interface Props {
  status: StatusVenda;
  grande?: boolean;
}

export function SeloStatus({ status, grande = false }: Props) {
  const info = STATUS_INFO[status];
  return (
    <View style={[styles.selo, { backgroundColor: info.fundo }, grande && styles.seloGrande]}>
      <View style={[styles.bolinha, { backgroundColor: info.cor }]} />
      <Text style={[styles.texto, { color: info.cor }, grande && styles.textoGrande]}>{info.rotulo}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  selo: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 6,
  },
  seloGrande: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  bolinha: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  texto: {
    fontSize: 12,
    fontWeight: '700',
  },
  textoGrande: {
    fontSize: 15,
  },
});
