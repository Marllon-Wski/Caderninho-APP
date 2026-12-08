# Proposta — Etapa 1

**Disciplina:** Programação de Sistemas Mobile
**Dupla:** _Marllon Wendrechowski_ e _Carlos Hagamenon_

## Nome do app

**Caderninho**: o caderno de vendas fiado, no celular.

## Problema que resolve

Quem revende produtos por conta própria (Natura, Avon, Boticário, roupas, doces, marmitas) costuma vender fiado para conhecidos e anotar num caderno de papel quem comprou, o que levou, quanto deve e quando prometeu pagar. Esse caderno se perde ou molha, as anotações ficam bagunçadas e, para saber quem está atrasado, é preciso folhear página por página e fazer contas de cabeça. O resultado é dinheiro esquecido e cobranças feitas tarde demais.

_[Se alguém da dupla ou da família revende, descrevam aqui em uma ou duas frases. Ex.: "A mãe de um de nós revende Natura e controla tudo num caderno; já aconteceu de esquecer de cobrar uma cliente por dois meses."]_

## Público-alvo

Revendedores autônomos e pequenos vendedores informais que vendem a prazo para pessoas próximas.

- **Por que preferem o app ao papel:** o app mostra sozinho o que está atrasado ou vence nos próximos dias, permite achar uma venda pelo nome do cliente em segundos, soma o total a receber e guarda a foto do produto ou do comprovante.
- **Por que preferem o app a uma planilha:** a venda é anotada na hora, pelo celular, em poucos toques, sem montar fórmulas. A cobrança sai direto pelo WhatsApp com uma mensagem pronta.

## Item principal: Venda

| Campo | Tipo | Observação |
|---|---|---|
| Cliente | texto | obrigatório |
| Produto | texto | obrigatório; descrição do que foi vendido |
| Valor | dinheiro (R$) | obrigatório, maior que zero; guardado em centavos para evitar erros de arredondamento |
| Data da venda | data | começa preenchida com a data de hoje |
| Data de vencimento | data | quando o cliente prometeu pagar; não pode ser antes da data da venda |
| Forma de pagamento | Pix / Dinheiro / Cartão | escolha única |
| Telefone do cliente | texto | opcional; habilita o botão "Cobrar no WhatsApp" |
| **Foto** | imagem (câmera ou galeria) | opcional; foto do produto vendido ou do comprovante |
| Data do pagamento | data e hora | vazia enquanto a venda não foi paga; preenchida pelo botão "Marcar como pago" |

O "pago (sim/não)" não é um campo separado: a venda está paga quando tem data de pagamento. Assim nunca existe uma venda "paga sem data" ou "não paga com data".

## Como o status é calculado

O status combina **uma ação do usuário** (o botão "Marcar como pago") com **uma data futura** (o vencimento). A comparação é feita por dia do calendário, sem considerar o horário:

| Situação | Status | Cor |
|---|---|---|
| Venda marcada como paga | **Pago** | verde |
| Não paga, faltam mais de 3 dias para o vencimento | **A receber** | azul |
| Não paga, vence hoje ou em até 3 dias | **Vence logo** | amarelo |
| Não paga, o vencimento já passou (a partir do dia seguinte) | **Atrasado** | vermelho |

A regra fica isolada no arquivo `utils/status.ts`, separada das telas.

## Telas

**Listagem (`app/index.tsx`)**
- No topo, o total a receber (soma de todas as vendas não pagas).
- Campo de busca por nome do cliente ou produto.
- Filtro por status: Todos / A receber / Vence logo / Atrasado / Pago, com a quantidade de vendas em cada um. A busca e o filtro funcionam juntos.
- Cards com miniatura da foto, cliente, produto, valor, prazo ("Vence em 5 dias", "Atrasado há 2 dias") e o selo de status. As vendas pendentes aparecem primeiro, ordenadas pelo vencimento.
- Botão "+ Nova venda".

**Cadastro (`app/cadastro.tsx`)**
- Formulário com todos os campos, calendário para as datas e foto pela câmera ou pela galeria (com aviso caso a permissão seja negada).
- A mesma tela serve para criar e para editar.
- Mostra os erros de validação embaixo de cada campo e exibe um alerta de confirmação depois de salvar.

**Detalhes (`app/detalhes.tsx`)**
- Foto ampliada, valor, selo de status e todos os campos.
- Botão "Marcar como pago", que grava a data e a hora do momento, e a opção "Desfazer pagamento" caso tenha sido marcado por engano.
- Botão "Cobrar no WhatsApp", que aparece quando a venda tem telefone e ainda não foi paga.
- Botões "Editar" e "Excluir" (com confirmação antes de excluir).
