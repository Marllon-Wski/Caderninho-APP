import { DadosVenda, ErrosFormulario, FormaPagamento, FormularioVenda } from '../types';
import { textoParaCentavos } from './dinheiro';

export const FORMAS_PAGAMENTO: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'cartao', rotulo: 'Cartão' },
];

export function rotuloFormaPagamento(forma: FormaPagamento): string {
  return FORMAS_PAGAMENTO.find((f) => f.valor === forma)?.rotulo ?? forma;
}

export function apenasDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

/** Confere o formulário e, se estiver tudo certo, devolve os dados prontos para o banco. */
export function validarFormulario(form: FormularioVenda): { erros: ErrosFormulario; dados: DadosVenda | null } {
  const erros: ErrosFormulario = {};
  const cliente = form.cliente.trim();
  const produto = form.produto.trim();
  const telefone = form.telefone.trim();
  const valorCentavos = textoParaCentavos(form.valorTexto);

  if (!cliente) {
    erros.cliente = 'Informe o nome do cliente.';
  }
  if (!produto) {
    erros.produto = 'Informe o que foi vendido.';
  }
  if (!form.valorTexto.trim()) {
    erros.valorTexto = 'Informe o valor da venda.';
  } else if (valorCentavos === null) {
    erros.valorTexto = 'Valor inválido. Use o formato 25,90.';
  } else if (valorCentavos <= 0) {
    erros.valorTexto = 'O valor precisa ser maior que zero.';
  }
  if (form.dataVencimento < form.dataVenda) {
    erros.dataVencimento = 'O vencimento não pode ser antes da data da venda.';
  }
  const digitos = apenasDigitos(telefone);
  if (telefone && (digitos.length < 10 || digitos.length > 13)) {
    erros.telefone = 'Telefone inválido. Inclua o DDD, ex.: (41) 99999-8888.';
  }

  if (Object.keys(erros).length > 0 || valorCentavos === null) {
    return { erros, dados: null };
  }

  return {
    erros,
    dados: {
      cliente,
      produto,
      valorCentavos,
      dataVenda: form.dataVenda,
      dataVencimento: form.dataVencimento,
      formaPagamento: form.formaPagamento,
      telefone: telefone || null,
      fotoUri: form.fotoUri,
    },
  };
}
