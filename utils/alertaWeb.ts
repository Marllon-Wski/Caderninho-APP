import { Alert } from 'react-native';

/**
 * No navegador o Alert.alert do React Native não mostra nada.
 * Esta função faz o Alert.alert usar as caixas de diálogo do navegador, para dar para testar o app na web.
 * Só é chamada quando o app roda na web; no celular o Alert nativo continua sendo usado.
 */
export function instalarAlertaWeb() {
  Alert.alert = (titulo, mensagem, botoes) => {
    const texto = [titulo, mensagem].filter(Boolean).join('\n\n');
    if (!botoes || botoes.length <= 1) {
      window.alert(texto);
      botoes?.[0]?.onPress?.();
      return;
    }
    const cancelar = botoes.find((botao) => botao.style === 'cancel');
    const confirmar = botoes.find((botao) => botao !== cancelar);
    if (window.confirm(texto)) {
      confirmar?.onPress?.();
    } else {
      cancelar?.onPress?.();
    }
  };
}
