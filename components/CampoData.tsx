import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { CORES } from '../constants/cores';
import { dataParaIso, formatarData, isoParaData } from '../utils/datas';

interface Props {
  rotulo: string;
  /** Data no formato AAAA-MM-DD. */
  valor: string;
  onChange: (iso: string) => void;
  erro?: string;
}

export function CampoData({ rotulo, valor, onChange, erro }: Props) {
  // No iOS o calendário aparece embutido na tela; no Android abre como diálogo do sistema.
  const [calendarioAberto, setCalendarioAberto] = useState(false);

  function abrir() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: isoParaData(valor),
        mode: 'date',
        onValueChange: (_evento, data) => onChange(dataParaIso(data)),
      });
    } else {
      setCalendarioAberto((aberto) => !aberto);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Pressable onPress={abrir} style={[styles.botao, erro && styles.botaoErro]}>
        <Text style={styles.valor}>{formatarData(valor)}</Text>
        <Text style={styles.icone}>📅</Text>
      </Pressable>
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
      {calendarioAberto && (
        <View style={styles.calendario}>
          <DateTimePicker
            value={isoParaData(valor)}
            mode="date"
            display="inline"
            onValueChange={(_evento, data) => onChange(dataParaIso(data))}
          />
          <Pressable onPress={() => setCalendarioAberto(false)} style={styles.concluir}>
            <Text style={styles.concluirTexto}>Concluir</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  rotulo: {
    fontSize: 14,
    fontWeight: '600',
    color: CORES.texto,
    marginBottom: 6,
  },
  botao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: CORES.cartao,
    borderWidth: 1,
    borderColor: CORES.borda,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  botaoErro: {
    borderColor: CORES.erro,
  },
  valor: {
    fontSize: 16,
    color: CORES.texto,
  },
  icone: {
    fontSize: 16,
  },
  erro: {
    color: CORES.erro,
    fontSize: 13,
    marginTop: 4,
  },
  calendario: {
    backgroundColor: CORES.cartao,
    borderRadius: 10,
    marginTop: 8,
    padding: 8,
  },
  concluir: {
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  concluirTexto: {
    color: CORES.primaria,
    fontSize: 16,
    fontWeight: '600',
  },
});
