import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cabecalho } from '../components/Cabecalho';
import { CampoData } from '../components/CampoData';
import { CORES } from '../constants/cores';
import { atualizarVenda, buscarVenda, inserirVenda } from '../database';
import { ErrosFormulario, FormularioVenda } from '../types';
import { hojeIso, somarDias } from '../utils/datas';
import { centavosParaTexto } from '../utils/dinheiro';
import { apagarFoto, guardarFoto } from '../utils/fotos';
import { FORMAS_PAGAMENTO, validarFormulario } from '../utils/validacao';

/** Prazo sugerido para uma venda nova; o usuário pode mudar no calendário. */
const PRAZO_PADRAO_DIAS = 30;

function formularioVazio(): FormularioVenda {
  const hoje = hojeIso();
  return {
    cliente: '',
    produto: '',
    valorTexto: '',
    dataVenda: hoje,
    dataVencimento: somarDias(hoje, PRAZO_PADRAO_DIAS),
    formaPagamento: 'pix',
    telefone: '',
    fotoUri: null,
  };
}

export default function CadastroScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const idVenda = id ? Number(id) : null;
  const editando = idVenda !== null;

  const [form, setForm] = useState<FormularioVenda>(formularioVazio);
  const [erros, setErros] = useState<ErrosFormulario>({});
  // Foto que já estava salva no banco (usada para apagar o arquivo antigo se for trocada).
  const [fotoOriginal, setFotoOriginal] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(editando);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (idVenda === null) return;
    buscarVenda(idVenda).then((venda) => {
      if (!venda) {
        Alert.alert('Venda não encontrada', 'Ela pode ter sido excluída.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
        return;
      }
      setForm({
        cliente: venda.cliente,
        produto: venda.produto,
        valorTexto: centavosParaTexto(venda.valorCentavos),
        dataVenda: venda.dataVenda,
        dataVencimento: venda.dataVencimento,
        formaPagamento: venda.formaPagamento,
        telefone: venda.telefone ?? '',
        fotoUri: venda.fotoUri,
      });
      setFotoOriginal(venda.fotoUri);
      setCarregando(false);
    });
  }, [idVenda]);

  function alterar<K extends keyof FormularioVenda>(campo: K, valor: FormularioVenda[K]) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
    setErros((atuais) => ({ ...atuais, [campo]: undefined }));
  }

  function avisarPermissaoNegada(recurso: string) {
    Alert.alert(
      'Permissão negada',
      `Para anexar a foto, permita o acesso à ${recurso} nas configurações do aparelho. Você também pode salvar a venda sem foto.`,
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Abrir configurações', onPress: () => Linking.openSettings() },
      ],
    );
  }

  async function tirarFoto() {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) {
      avisarPermissaoNegada('câmera');
      return;
    }
    const resultado = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.7 });
    if (!resultado.canceled) {
      alterar('fotoUri', resultado.assets[0].uri);
    }
  }

  async function escolherDaGaleria() {
    const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissao.granted) {
      avisarPermissaoNegada('galeria');
      return;
    }
    const resultado = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    });
    if (!resultado.canceled) {
      alterar('fotoUri', resultado.assets[0].uri);
    }
  }

  async function salvar() {
    const { erros: novosErros, dados } = validarFormulario(form);
    setErros(novosErros);
    if (!dados) {
      Alert.alert('Confira os campos', 'Alguns campos precisam ser corrigidos antes de salvar.');
      return;
    }

    setSalvando(true);
    try {
      const fotoMudou = dados.fotoUri !== fotoOriginal;
      if (dados.fotoUri && fotoMudou) {
        dados.fotoUri = await guardarFoto(dados.fotoUri);
      }

      if (idVenda !== null) {
        await atualizarVenda(idVenda, dados);
      } else {
        await inserirVenda(dados);
      }

      if (fotoMudou) {
        apagarFoto(fotoOriginal);
      }

      Alert.alert(
        editando ? 'Venda atualizada' : 'Venda anotada',
        `${dados.cliente} — ${dados.produto} foi salva com sucesso.`,
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch {
      Alert.alert('Erro ao salvar', 'Não foi possível salvar a venda. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return (
      <View style={styles.tela}>
        <Cabecalho titulo="Editar venda" mostrarVoltar />
        <ActivityIndicator style={styles.carregando} color={CORES.primaria} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.tela}>
      <Cabecalho titulo={editando ? 'Editar venda' : 'Nova venda'} mostrarVoltar />
      <KeyboardAvoidingView style={styles.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <CampoTexto
            rotulo="Cliente *"
            placeholder="Nome de quem comprou"
            value={form.cliente}
            onChangeText={(texto) => alterar('cliente', texto)}
            erro={erros.cliente}
            autoCapitalize="words"
          />
          <CampoTexto
            rotulo="Produto *"
            placeholder="Ex.: Perfume Kaiak 100ml"
            value={form.produto}
            onChangeText={(texto) => alterar('produto', texto)}
            erro={erros.produto}
          />
          <CampoTexto
            rotulo="Valor (R$) *"
            placeholder="0,00"
            value={form.valorTexto}
            onChangeText={(texto) => alterar('valorTexto', texto)}
            erro={erros.valorTexto}
            keyboardType="decimal-pad"
          />

          <CampoData rotulo="Data da venda" valor={form.dataVenda} onChange={(data) => alterar('dataVenda', data)} />
          <CampoData
            rotulo="Vencimento (quando o cliente vai pagar)"
            valor={form.dataVencimento}
            onChange={(data) => alterar('dataVencimento', data)}
            erro={erros.dataVencimento}
          />

          <Text style={styles.rotulo}>Forma de pagamento</Text>
          <View style={styles.opcoes}>
            {FORMAS_PAGAMENTO.map(({ valor, rotulo }) => {
              const ativa = form.formaPagamento === valor;
              return (
                <Pressable
                  key={valor}
                  onPress={() => alterar('formaPagamento', valor)}
                  style={[styles.opcao, ativa && styles.opcaoAtiva]}
                >
                  <Text style={[styles.opcaoTexto, ativa && styles.opcaoTextoAtiva]}>{rotulo}</Text>
                </Pressable>
              );
            })}
          </View>

          <CampoTexto
            rotulo="Telefone do cliente (opcional)"
            placeholder="(41) 99999-8888"
            value={form.telefone}
            onChangeText={(texto) => alterar('telefone', texto)}
            erro={erros.telefone}
            keyboardType="phone-pad"
          />

          <Text style={styles.rotulo}>Foto do produto ou comprovante (opcional)</Text>
          {form.fotoUri ? (
            <Image source={{ uri: form.fotoUri }} style={styles.foto} />
          ) : (
            <View style={[styles.foto, styles.semFoto]}>
              <Text style={styles.semFotoTexto}>Nenhuma foto</Text>
            </View>
          )}
          <View style={styles.opcoes}>
            <BotaoSecundario titulo="📷 Câmera" onPress={tirarFoto} />
            <BotaoSecundario titulo="🖼️ Galeria" onPress={escolherDaGaleria} />
            {form.fotoUri ? <BotaoSecundario titulo="Remover" onPress={() => alterar('fotoUri', null)} /> : null}
          </View>

          <Pressable
            onPress={salvar}
            disabled={salvando}
            style={({ pressed }) => [styles.salvar, (pressed || salvando) && styles.pressionado]}
          >
            <Text style={styles.salvarTexto}>
              {salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar venda'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function CampoTexto({ rotulo, erro, ...props }: TextInputProps & { rotulo: string; erro?: string }) {
  return (
    <View style={styles.campo}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <TextInput
        style={[styles.input, erro && styles.inputErro]}
        placeholderTextColor={CORES.textoSuave}
        {...props}
      />
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
    </View>
  );
}

function BotaoSecundario({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.opcao, pressed && styles.pressionado]}>
      <Text style={styles.opcaoTexto}>{titulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: CORES.fundo,
  },
  carregando: {
    marginTop: 48,
  },
  conteudo: {
    padding: 16,
  },
  campo: {
    marginBottom: 16,
  },
  rotulo: {
    fontSize: 14,
    fontWeight: '600',
    color: CORES.texto,
    marginBottom: 6,
  },
  input: {
    backgroundColor: CORES.cartao,
    borderWidth: 1,
    borderColor: CORES.borda,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: CORES.texto,
  },
  inputErro: {
    borderColor: CORES.erro,
  },
  erro: {
    color: CORES.erro,
    fontSize: 13,
    marginTop: 4,
  },
  opcoes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  opcao: {
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: CORES.cartao,
    borderWidth: 1,
    borderColor: CORES.borda,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  opcaoAtiva: {
    backgroundColor: CORES.primaria,
    borderColor: CORES.primaria,
  },
  opcaoTexto: {
    fontSize: 15,
    color: CORES.texto,
  },
  opcaoTextoAtiva: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  foto: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 12,
    marginBottom: 10,
  },
  semFoto: {
    backgroundColor: '#ECE8DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  semFotoTexto: {
    color: CORES.textoSuave,
    fontSize: 15,
  },
  salvar: {
    backgroundColor: CORES.primaria,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  salvarTexto: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  pressionado: {
    opacity: 0.7,
  },
});
