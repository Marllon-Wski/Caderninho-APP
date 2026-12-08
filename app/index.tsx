import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cabecalho } from '../components/Cabecalho';
import { SeloStatus } from '../components/SeloStatus';
import { StatusSincronizacao } from '../components/StatusSincronizacao';
import { CORES } from '../constants/cores';
import { listarVendas, ouvirMudancas, totalAReceber } from '../database';
import { sincronizar } from '../servicos/sincronizacao';
import { FiltroStatus, StatusVenda, Venda } from '../types';
import { formatarMoeda } from '../utils/dinheiro';
import { calcularStatus, descreverPrazo, ORDEM_STATUS, STATUS_INFO } from '../utils/status';

export default function ListagemScreen() {
  const insets = useSafeAreaInsets();
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [total, setTotal] = useState(0);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroStatus>('todos');
  const [carregado, setCarregado] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(() => {
    let ativo = true;
    Promise.all([listarVendas(busca), totalAReceber()]).then(([lista, soma]) => {
      if (!ativo) return;
      setVendas(lista);
      setTotal(soma);
      setCarregado(true);
    });
    return () => {
      ativo = false;
    };
  }, [busca]);

  // Recarrega ao voltar para a tela e sempre que o texto da busca muda.
  useFocusEffect(carregar);

  // Recarrega sozinha quando chegam alterações da API (ex.: venda criada em outro aparelho).
  useEffect(
    () =>
      ouvirMudancas((origem) => {
        if (origem === 'servidor') carregar();
      }),
    [carregar],
  );

  function puxarParaAtualizar() {
    setAtualizando(true);
    sincronizar().finally(() => setAtualizando(false));
  }

  // O status é calculado (não fica no banco), então o filtro é aplicado sobre o resultado da busca.
  const vendasComStatus = useMemo(
    () => vendas.map((venda) => ({ venda, status: calcularStatus(venda) })),
    [vendas],
  );

  const contagem = useMemo(() => {
    const porStatus: Record<FiltroStatus, number> = {
      todos: vendasComStatus.length,
      a_receber: 0,
      vence_logo: 0,
      atrasado: 0,
      pago: 0,
    };
    vendasComStatus.forEach(({ status }) => porStatus[status]++);
    return porStatus;
  }, [vendasComStatus]);

  const visiveis =
    filtro === 'todos' ? vendasComStatus : vendasComStatus.filter(({ status }) => status === filtro);

  const filtros: { valor: FiltroStatus; rotulo: string }[] = [
    { valor: 'todos', rotulo: 'Todos' },
    ...ORDEM_STATUS.map((status) => ({ valor: status, rotulo: STATUS_INFO[status].rotulo })),
  ];

  function mensagemVazia(): string {
    if (!carregado) return '';
    if (vendas.length === 0 && busca.trim() === '') {
      return 'Nenhuma venda anotada ainda.\nToque em "+ Nova venda" para começar.';
    }
    return 'Nenhuma venda encontrada com essa busca ou filtro.';
  }

  return (
    <View style={styles.tela}>
      <Cabecalho titulo="Caderninho" subtitulo={`Total a receber: ${formatarMoeda(total)}`} />
      <StatusSincronizacao />

      <View style={styles.ferramentas}>
        <TextInput
          style={styles.busca}
          placeholder="Buscar por cliente ou produto"
          placeholderTextColor={CORES.textoSuave}
          value={busca}
          onChangeText={setBusca}
          clearButtonMode="while-editing"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtros}>
          {filtros.map(({ valor, rotulo }) => {
            const ativo = filtro === valor;
            return (
              <Pressable
                key={valor}
                onPress={() => setFiltro(valor)}
                style={[styles.chip, ativo && styles.chipAtivo]}
              >
                <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>
                  {rotulo} ({contagem[valor]})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={visiveis}
        keyExtractor={({ venda }) => String(venda.id)}
        contentContainerStyle={[styles.lista, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={atualizando} onRefresh={puxarParaAtualizar} colors={[CORES.primaria]} />
        }
        ListEmptyComponent={<Text style={styles.vazio}>{mensagemVazia()}</Text>}
        renderItem={({ item }) => <CartaoVenda venda={item.venda} status={item.status} />}
      />

      <Pressable
        onPress={() => router.push('/cadastro')}
        style={({ pressed }) => [styles.botaoNovo, { bottom: insets.bottom + 20 }, pressed && styles.pressionado]}
      >
        <Text style={styles.botaoNovoTexto}>+ Nova venda</Text>
      </Pressable>
    </View>
  );
}

function CartaoVenda({ venda, status }: { venda: Venda; status: StatusVenda }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/detalhes', params: { id: String(venda.id) } })}
      style={({ pressed }) => [styles.cartao, pressed && styles.pressionado]}
    >
      {venda.fotoUri ? (
        <Image source={{ uri: venda.fotoUri }} style={styles.miniatura} />
      ) : (
        <View style={[styles.miniatura, styles.semFoto]}>
          <Text style={styles.inicial}>{venda.cliente.charAt(0).toUpperCase()}</Text>
        </View>
      )}
      <View style={styles.cartaoInfo}>
        <View style={styles.linha}>
          <Text style={styles.cliente} numberOfLines={1}>
            {venda.cliente}
          </Text>
          <Text style={styles.valor}>{formatarMoeda(venda.valorCentavos)}</Text>
        </View>
        <Text style={styles.produto} numberOfLines={1}>
          {venda.produto}
          {venda.sincronizada ? '' : '  ·  aguardando envio'}
        </Text>
        <View style={styles.linha}>
          <Text style={styles.prazo} numberOfLines={1}>
            {descreverPrazo(venda)}
          </Text>
          <SeloStatus status={status} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: CORES.fundo,
  },
  ferramentas: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  busca: {
    backgroundColor: CORES.cartao,
    borderWidth: 1,
    borderColor: CORES.borda,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: CORES.texto,
  },
  filtros: {
    gap: 8,
    paddingBottom: 4,
  },
  chip: {
    borderWidth: 1,
    borderColor: CORES.borda,
    backgroundColor: CORES.cartao,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipAtivo: {
    backgroundColor: CORES.primaria,
    borderColor: CORES.primaria,
  },
  chipTexto: {
    color: CORES.texto,
    fontSize: 14,
  },
  chipTextoAtivo: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  lista: {
    padding: 16,
    gap: 10,
  },
  vazio: {
    textAlign: 'center',
    color: CORES.textoSuave,
    fontSize: 15,
    marginTop: 48,
    lineHeight: 22,
  },
  cartao: {
    flexDirection: 'row',
    backgroundColor: CORES.cartao,
    borderRadius: 12,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: CORES.borda,
  },
  pressionado: {
    opacity: 0.7,
  },
  miniatura: {
    width: 56,
    height: 56,
    borderRadius: 8,
  },
  semFoto: {
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: {
    fontSize: 22,
    fontWeight: '700',
    color: CORES.primaria,
  },
  cartaoInfo: {
    flex: 1,
    gap: 4,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cliente: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: CORES.texto,
  },
  valor: {
    fontSize: 16,
    fontWeight: '700',
    color: CORES.texto,
  },
  produto: {
    fontSize: 14,
    color: CORES.textoSuave,
  },
  prazo: {
    flex: 1,
    fontSize: 12,
    color: CORES.textoSuave,
  },
  botaoNovo: {
    position: 'absolute',
    right: 20,
    backgroundColor: CORES.primaria,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 14,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  botaoNovoTexto: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
