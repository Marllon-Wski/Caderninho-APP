import { StyleSheet, Text, View } from 'react-native';

import { CORES } from '../constants/cores';

interface Props {
  rotulo: string;
  /** Data no formato AAAA-MM-DD. */
  valor: string;
  onChange: (iso: string) => void;
  erro?: string;
}

/** Versão para navegador: o calendário nativo não existe na web, então usa o seletor de data do HTML. */
export function CampoData({ rotulo, valor, onChange, erro }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <input
        type="date"
        value={valor}
        onChange={(evento) => evento.target.value && onChange(evento.target.value)}
        style={{
          fontSize: 16,
          padding: 12,
          borderRadius: 10,
          border: `1px solid ${erro ? CORES.erro : CORES.borda}`,
          backgroundColor: CORES.cartao,
          color: CORES.texto,
          fontFamily: 'inherit',
        }}
      />
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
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
  erro: {
    color: CORES.erro,
    fontSize: 13,
    marginTop: 4,
  },
});
