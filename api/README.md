# API do Caderninho (FastAPI)

API REST com o CRUD das **vendas** do Caderninho. O app grava tudo primeiro no celular (funciona offline)
e sincroniza com esta API quando tem conexão.

## Rodando

Precisa do Python 3.10 ou mais novo. Dentro da pasta `api/`:

```powershell
python -m venv .venv                       # só na primeira vez
.venv\Scripts\pip install -r requirements.txt   # só na primeira vez
.venv\Scripts\fastapi dev main.py --host 0.0.0.0
```

- API: http://localhost:8000
- **Documentação interativa (Swagger): http://localhost:8000/docs**. Dá para testar todas as rotas pelo navegador.
- O `--host 0.0.0.0` deixa o celular (Expo Go) acessar a API pela rede. Na primeira vez, o Firewall do Windows
  pode perguntar: clique em **Permitir**.
- Os dados ficam no arquivo `caderninho.db` (SQLite), criado sozinho nesta pasta.

## Rotas (CRUD de vendas)

| CRUD | Método e rota | O que faz |
|---|---|---|
| Create | `POST /vendas` | Cria uma venda (201) |
| Read | `GET /vendas?busca=ana` | Lista, com busca por cliente ou produto; pendentes primeiro |
| Read | `GET /vendas/{id}` | Uma venda (404 se não existe) |
| Read | `GET /vendas/total-a-receber` | Soma das vendas não pagas, em centavos |
| Update | `PUT /vendas/{id}` | Substitui a venda (ou cria, se ainda não existe) |
| Update | `PATCH /vendas/{id}/pagamento` | Marca como paga (`{"dataPagamento": "2026-12-07T14:30:00Z"}`) ou desfaz (`null`) |
| Delete | `DELETE /vendas/{id}` | Exclui (204) |
| Sincronização | `GET /vendas/alteracoes?desde=0` | O que mudou desde uma versão, inclusive exclusões |

Exemplo de venda (JSON):

```json
{
  "cliente": "Ana Souza",
  "produto": "Perfume Kaiak 100 ml",
  "valorCentavos": 4590,
  "dataVenda": "2026-12-07",
  "dataVencimento": "2026-12-20",
  "formaPagamento": "pix",
  "telefone": "(41) 99999-8888"
}
```

A API valida tudo antes de gravar (campos obrigatórios, valor maior que zero, vencimento depois da venda,
forma de pagamento `pix`, `dinheiro` ou `cartao`, telefone com DDD) e responde **422** com
`{ "erro": "Dados inválidos.", "campos": { ... } }` quando algo está errado.

## Como funciona a sincronização offline

1. No app, toda venda é gravada primeiro no SQLite do celular, com um id **UUID** (o mesmo no celular e na API)
   e a marca "aguardando envio".
2. Quando há conexão, o app manda cada venda pendente com `PUT /vendas/{uuid}` (ou `DELETE` se foi excluída)
   e marca como enviada.
3. Depois baixa o que mudou na API desde a última vez (`GET /vendas/alteracoes?desde=N`), por exemplo
   vendas criadas em outro celular.
4. **Conflito:** se a mesma venda foi alterada em dois lugares, vence a alteração mais recente (`atualizadoEm`).
5. A sincronização roda ao abrir o app, logo depois de cada alteração, quando a internet volta e a cada
   20 segundos. A faixa colorida no topo da lista mostra a situação; tocar nela sincroniza na hora.

Exclusões não apagam a linha na hora: ela fica marcada como `excluida` para os outros aparelhos ficarem sabendo.

## Arquivos

- `main.py`: as rotas
- `modelos.py`: formato e validação dos dados (Pydantic)
- `banco.py`: acesso ao SQLite
