# Caderninho

**O caderno de vendas fiado, no celular.** App para revendedores autônomos (Natura, Avon, roupas, doces...) anotarem
quem comprou, o que levou, quanto deve e quando prometeu pagar. O app mostra sozinho o que está atrasado ou vence logo,
soma o total a receber e manda a cobrança pronta pelo WhatsApp.

Projeto da disciplina **Programação de Sistemas Mobile**. Dupla: Marllon Wendrechowski e Carlos Hagamenon.

## Funcionalidades

- **Cadastro de vendas:** cliente, produto, valor, data da venda, vencimento, forma de pagamento (Pix, dinheiro ou
  cartão), telefone e foto (câmera ou galeria).
- **Listagem** com o total a receber, uma busca por cliente ou produto e um filtro por status.
- **Status automático:**

  | Status | Quando |
  |---|---|
  | Pago | a venda foi marcada como paga |
  | A receber | faltam mais de 3 dias para o vencimento |
  | Vence logo | vence hoje ou em até 3 dias |
  | Atrasado | o vencimento já passou |

- **Detalhes:** marcar como pago ou desfazer, editar, excluir e cobrar no WhatsApp com a mensagem pronta.
- **Funciona offline:** tudo é salvo primeiro no celular (SQLite) e enviado para a API quando há conexão.

## Tecnologias

| Parte | Tecnologias |
|---|---|
| App | Expo SDK 57, React Native, TypeScript, Expo Router, expo-sqlite, expo-image-picker, expo-network |
| API | Python, FastAPI, Pydantic, SQLite |

## Como rodar

São precisos o **Node.js 20+** e o **Python 3.10+**. Use dois terminais.

**1. API** (terminal 1). Os dois primeiros comandos só são necessários na primeira vez:

```powershell
cd api
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\fastapi dev main.py --host 0.0.0.0
```

A API sobe em http://localhost:8000. A documentação interativa (Swagger), onde dá para testar todas as rotas, fica em
**http://localhost:8000/docs**.

**2. App** (terminal 2, na pasta raiz):

```powershell
npm install
npx expo start
```

- Tecle **`w`** para abrir no navegador.
- No celular, leia o QR code com o app **Expo Go**. O celular precisa estar no mesmo Wi-Fi que o computador.

O app descobre o endereço da API sozinho: ele usa a mesma máquina que está rodando o Expo, na porta 8000. Para apontar
para outro endereço, crie um arquivo `.env` com `EXPO_PUBLIC_API_URL=http://SEU-IP:8000`.

## API

A API em [`api/`](api/) expõe o CRUD das vendas:

| CRUD | Rota |
|---|---|
| Create | `POST /vendas` |
| Read | `GET /vendas?busca=`, `GET /vendas/{id}`, `GET /vendas/total-a-receber` |
| Update | `PUT /vendas/{id}`, `PATCH /vendas/{id}/pagamento` |
| Delete | `DELETE /vendas/{id}` |
| Sincronização | `GET /vendas/alteracoes?desde=N` |

Os detalhes, os exemplos de JSON e as regras de validação estão em [api/README.md](api/README.md).

### Como funciona a sincronização

1. Cada venda é gravada no SQLite do celular, com um **UUID** que é o mesmo no celular e na API. Ela fica marcada como
   "aguardando envio".
2. Quando há conexão, o app envia as vendas pendentes (`PUT` ou `DELETE`).
3. Depois, o app baixa o que mudou na API desde a última sincronização, por exemplo as vendas feitas em outro aparelho.
4. Se a mesma venda mudou em dois lugares, vale a alteração mais recente.

A sincronização roda ao abrir o app, depois de cada alteração, quando a internet volta e a cada 20 segundos. A faixa
no topo da lista mostra a situação:
- "Tudo salvo na API"
- "Offline: N alterações aguardando envio"
- uma mensagem de erro

Tocar na faixa, ou puxar a lista para baixo, sincroniza na hora.

## Estrutura

```
app/            telas (Expo Router): index (lista), cadastro, detalhes, _layout
components/     componentes visuais (cabeçalho, campo de data, selo de status, faixa de sincronização)
servicos/       comunicação com a API e sincronização
utils/          regras e formatação (status, datas, dinheiro, validação, fotos)
database.ts     banco local (SQLite)
types.ts        tipos TypeScript
api/            API em FastAPI
```

## Gerar o APK

```powershell
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

No fim do build aparece um link para baixar o `.apk`. O APK sincroniza só depois de configurar o endereço da API
(`EXPO_PUBLIC_API_URL`) no `eas.json`. Ele precisa ser um endereço que o celular alcance, de preferência uma API
hospedada com `https`.

## Limitações conhecidas

- As fotos ficam só no aparelho que as tirou; a API guarda apenas o caminho local.
- A API não tem login: qualquer pessoa com acesso a ela vê e altera as vendas.
