export type FormaPagamento = 'pix' | 'dinheiro' | 'cartao';

export type StatusVenda = 'a_receber' | 'vence_logo' | 'atrasado' | 'pago';

export type FiltroStatus = StatusVenda | 'todos';

export interface Venda {
  /** Id local, no SQLite do aparelho (usado nas telas). */
  id: number;
  /** Id global: o mesmo no aparelho e na API. */
  uuid: string;
  cliente: string;
  produto: string;
  /** Valor guardado em centavos para evitar erros de arredondamento (R$ 25,90 = 2590). */
  valorCentavos: number;
  /** Data no formato AAAA-MM-DD. */
  dataVenda: string;
  /** Data no formato AAAA-MM-DD. */
  dataVencimento: string;
  formaPagamento: FormaPagamento;
  telefone: string | null;
  fotoUri: string | null;
  /** Momento exato do pagamento (ISO 8601). Nulo enquanto a venda não foi paga. */
  dataPagamento: string | null;
  /** Momento da última alteração (ISO 8601). Em conflito na API, vence a mais recente. */
  atualizadoEm: string;
  /** false = tem alteração feita offline que ainda não foi enviada para a API. */
  sincronizada: boolean;
}

/** Dados de uma venda já validados, prontos para gravar no banco. */
export type DadosVenda = Omit<Venda, 'id' | 'uuid' | 'dataPagamento' | 'atualizadoEm' | 'sincronizada'>;

/** Venda como a API (pasta api/) devolve. Ali o `id` é o uuid. */
export interface VendaServidor extends DadosVenda {
  id: string;
  dataPagamento: string | null;
  atualizadoEm: string;
  excluida: boolean;
  versao: number;
}

/** Estado do formulário como o usuário digitou (o valor ainda é texto). */
export interface FormularioVenda {
  cliente: string;
  produto: string;
  valorTexto: string;
  dataVenda: string;
  dataVencimento: string;
  formaPagamento: FormaPagamento;
  telefone: string;
  fotoUri: string | null;
}

export type ErrosFormulario = Partial<Record<keyof FormularioVenda, string>>;
