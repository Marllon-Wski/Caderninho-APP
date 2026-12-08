import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cabecalho } from '../components/Cabecalho';
import { SeloStatus } from '../components/SeloStatus';
import { CORES } from '../constants/cores';
import { buscarVenda, excluirVenda, ouvirMudancas, registrarPagamento } from '../database';
import { Venda } from '../types';
import { formatarData, formatarDataHora } from '../utils/datas';
import { formatarMoeda } from '../utils/dinheiro';
import { apagarFoto } from '../utils/fotos';
import { calcularStatus, descreverPrazo } from '../utils/status';
import { apenasDigitos, rotuloFormaPagamento } from '../utils/validacao';

export default function DetalhesScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const idVenda = Number(id);
  // undefined = carregando; null = não existe mais
  const [venda, setVenda] = useState<Venda | null | undefined>(undefined);

  const carregar = useCallback(() => {
    buscarVenda(idVenda).then(setVenda);
  }, [idVenda]);

  // Recarrega ao voltar da tela de edição.
  useFocusEffect(carregar);
  // Recarrega quando a sincronização envia ou recebe alterações (ex.: editada em outro aparelho).
  useEffect(() => ouvirMudancas(carregar), [carregar]);

  if (venda === undefined) {
    return (
      <View style={styles.tela}>
        <Cabecalho titulo="Detalhes" mostrarVoltar />
        <ActivityIndicator style={styles.aviso} color={CORES.primaria} size="large" />
      </View>
    );
  }

  if (venda === null) {
    return (
      <View style={styles.tela}>
        <Cabecalho titulo="Detalhes" mostrarVoltar />
        <Text style={[styles.aviso, styles.avisoTexto]}>Esta venda não existe mais.</Text>
      </View>
    );
  }

  const vendaAtual = venda;
  const status = calcularStatus(vendaAtual);
  const pago = vendaAtual.dataPagamento !== null;

  function confirmarPagamento() {
    Alert.alert(
      'Marcar como pago',
      `Confirmar que ${vendaAtual.cliente} pagou ${formatarMoeda(vendaAtual.valorCentavos)}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            await registrarPagamento(vendaAtual.id, new Date().toISOString());
            carregar();
          },
        },
      ],
    );
  }

  function desfazerPagamento() {
    Alert.alert('Desfazer pagamento', 'A venda voltará a aparecer como pendente.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desfazer',
        style: 'destructive',
        onPress: async () => {
          await registrarPagamento(vendaAtual.id, null);
          carregar();
        },
      },
    ]);
  }

  function confirmarExclusao() {
    Alert.alert('Excluir venda', `Excluir a venda de ${vendaAtual.produto} para ${vendaAtual.cliente}? Isso não pode ser desfeito.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await excluirVenda(vendaAtual.id);
          apagarFoto(vendaAtual.fotoUri);
          router.back();
        },
      },
    ]);
  }

  async function cobrarNoWhatsApp() {
    if (!vendaAtual.telefone) return;
    const digitos = apenasDigitos(vendaAtual.telefone);
    // Números sem código do país recebem o +55 do Brasil.
    const numero = digitos.length <= 11 ? `55${digitos}` : digitos;
    const mensagem =
      `Olá, ${vendaAtual.cliente}! Passando para lembrar do pagamento de ${vendaAtual.produto} ` +
      `(${formatarMoeda(vendaAtual.valorCentavos)}), com vencimento em ${formatarData(vendaAtual.dataVencimento)}. Obrigado!`;
    try {
      await Linking.openURL(`https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`);
    } catch {
      Alert.alert('Não foi possível abrir o WhatsApp', 'Verifique se o aplicativo está instalado.');
    }
  }

  return (
    <View style={styles.tela}>
      <Cabecalho titulo={vendaAtual.cliente} subtitulo={vendaAtual.produto} mostrarVoltar />
      <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 24 }]}>
        {vendaAtual.fotoUri ? (
          <Image source={{ uri: vendaAtual.fotoUri }} style={styles.foto} resizeMode="cover" />
        ) : (
          <View style={[styles.foto, styles.semFoto]}>
            <Text style={styles.semFotoTexto}>Venda sem foto</Text>
          </View>
        )}

        <View style={styles.resumo}>
          <Text style={styles.valor}>{formatarMoeda(vendaAtual.valorCentavos)}</Text>
          <SeloStatus status={status} grande />
        </View>
        <Text style={styles.prazo}>{descreverPrazo(vendaAtual)}</Text>

        <View style={styles.cartao}>
          <Info rotulo="Cliente" valor={vendaAtual.cliente} />
          <Info rotulo="Produto" valor={vendaAtual.produto} />
          <Info rotulo="Valor" valor={formatarMoeda(vendaAtual.valorCentavos)} />
          <Info rotulo="Data da venda" valor={formatarData(vendaAtual.dataVenda)} />
          <Info rotulo="Vencimento" valor={formatarData(vendaAtual.dataVencimento)} />
          <Info rotulo="Forma de pagamento" valor={rotuloFormaPagamento(vendaAtual.formaPagamento)} />
          <Info rotulo="Telefone" valor={vendaAtual.telefone ?? 'Não informado'} />
          <Info
            rotulo="Pagamento"
            valor={vendaAtual.dataPagamento ? `Recebido em ${formatarDataHora(vendaAtual.dataPagamento)}` : 'Pendente'}
          />
          <Info
            rotulo="Servidor"
            valor={vendaAtual.sincronizada ? 'Salva na API' : 'Salva só no aparelho (aguardando envio)'}
            ultimo
          />
        </View>

        {pago ? (
          <Botao titulo="Desfazer pagamento" cor={CORES.textoSuave} onPress={desfazerPagamento} />
        ) : (
          <Botao titulo="✓ Marcar como pago" cor="#15803D" onPress={confirmarPagamento} />
        )}
        {!pago && vendaAtual.telefone ? (
          <Botao titulo="Cobrar no WhatsApp" cor={CORES.whatsapp} onPress={cobrarNoWhatsApp} contorno />
        ) : null}
        <View style={styles.acoes}>
          <View style={styles.acao}>
            <Botao
              titulo="Editar"
              cor={CORES.primaria}
              contorno
              onPress={() => router.push({ pathname: '/cadastro', params: { id: String(vendaAtual.id) } })}
            />
          </View>
          <View style={styles.acao}>
            <Botao titulo="Excluir" cor={CORES.erro} contorno onPress={confirmarExclusao} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Info({ rotulo, valor, ultimo = false }: { rotulo: string; valor: string; ultimo?: boolean }) {
  return (
    <View style={[styles.info, !ultimo && styles.infoDivisor]}>
      <Text style={styles.infoRotulo}>{rotulo}</Text>
      <Text style={styles.infoValor}>{valor}</Text>
    </View>
  );
}

interface BotaoProps {
  titulo: string;
  cor: string;
  onPress: () => void;
  contorno?: boolean;
}

function Botao({ titulo, cor, onPress, contorno = false }: BotaoProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.botao,
        contorno ? { borderColor: cor, borderWidth: 1.5 } : { backgroundColor: cor },
        pressed && styles.pressionado,
      ]}
    >
      <Text style={[styles.botaoTexto, { color: contorno ? cor : '#FFFFFF' }]}>{titulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: CORES.fundo,
  },
  aviso: {
    marginTop: 48,
  },
  avisoTexto: {
    textAlign: 'center',
    color: CORES.textoSuave,
    fontSize: 16,
  },
  conteudo: {
    padding: 16,
  },
  foto: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 14,
  },
  semFoto: {
    backgroundColor: '#ECE8DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  semFotoTexto: {
    color: CORES.textoSuave,
    fontSize: 16,
  },
  resumo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  valor: {
    fontSize: 28,
    fontWeight: '800',
    color: CORES.texto,
  },
  prazo: {
    color: CORES.textoSuave,
    fontSize: 14,
    marginTop: 4,
    marginBottom: 16,
  },
  cartao: {
    backgroundColor: CORES.cartao,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CORES.borda,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  info: {
    paddingVertical: 11,
  },
  infoDivisor: {
    borderBottomWidth: 1,
    borderBottomColor: CORES.borda,
  },
  infoRotulo: {
    fontSize: 12,
    color: CORES.textoSuave,
    marginBottom: 2,
  },
  infoValor: {
    fontSize: 16,
    color: CORES.texto,
  },
  botao: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  botaoTexto: {
    fontSize: 16,
    fontWeight: '700',
  },
  acoes: {
    flexDirection: 'row',
    gap: 10,
  },
  acao: {
    flex: 1,
  },
  pressionado: {
    opacity: 0.7,
  },
});
