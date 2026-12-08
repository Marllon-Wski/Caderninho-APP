"""API REST do Caderninho: CRUD das vendas fiado.

Rodar:  fastapi dev main.py --host 0.0.0.0
Documentação interativa (dá para testar todas as rotas pelo navegador): http://localhost:8000/docs
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import banco
from modelos import Alteracoes, DadosVenda, NovaVenda, Pagamento, Total, Venda


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    banco.criar_tabelas()
    yield


app = FastAPI(
    title="API do Caderninho",
    description="CRUD das vendas fiado do app Caderninho.",
    version="1.0.0",
    lifespan=ciclo_de_vida,
)

# Libera o acesso a partir da versão web do app, que roda em outra porta.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

ERRO_NAO_ENCONTRADA = {404: {"description": "Venda não encontrada"}}


@app.exception_handler(RequestValidationError)
async def dados_invalidos(_request: Request, erro: RequestValidationError):
    """Devolve os erros de validação num formato simples: { erro, campos: { campo: mensagem } }."""
    campos: dict[str, str] = {}
    for item in erro.errors():
        caminho = [str(parte) for parte in item["loc"] if parte not in ("body", "query", "path")]
        mensagem = str(item["msg"]).removeprefix("Value error, ")
        campos[".".join(caminho) or "geral"] = mensagem
    return JSONResponse(status_code=422, content={"erro": "Dados inválidos.", "campos": campos})


def _nao_encontrada() -> HTTPException:
    return HTTPException(status_code=404, detail="Venda não encontrada.")


@app.get("/", include_in_schema=False)
def inicio():
    return {"nome": "API do Caderninho", "documentacao": "/docs"}


# ---------- READ ----------


@app.get("/vendas", response_model=list[Venda], tags=["vendas"], summary="Listar vendas")
def listar(busca: str = Query("", max_length=100, description="Filtra por cliente ou produto")):
    """Vendas não excluídas. Pendentes primeiro, ordenadas pelo vencimento."""
    return banco.listar_vendas(busca)


@app.get("/vendas/total-a-receber", response_model=Total, tags=["vendas"], summary="Total a receber")
def total():
    return Total(total_centavos=banco.total_a_receber())


@app.get("/vendas/alteracoes", response_model=Alteracoes, tags=["sincronização"], summary="O que mudou desde uma versão")
def alteracoes(desde: int = Query(0, ge=0, description="Versão recebida na consulta anterior (0 = tudo)")):
    """Usado pelo app para baixar o que mudou no servidor. Inclui as vendas excluídas (excluida = true)."""
    versao, vendas = banco.alteracoes_desde(desde)
    return Alteracoes(versao=versao, vendas=vendas)


@app.get("/vendas/{id}", response_model=Venda, tags=["vendas"], summary="Buscar uma venda", responses=ERRO_NAO_ENCONTRADA)
def buscar(id: str):
    venda = banco.buscar_venda(id)
    if not venda:
        raise _nao_encontrada()
    return venda


# ---------- CREATE ----------


@app.post(
    "/vendas",
    response_model=Venda,
    status_code=status.HTTP_201_CREATED,
    tags=["vendas"],
    summary="Criar venda",
    responses={409: {"description": "Já existe uma venda com esse id"}},
)
def criar(dados: NovaVenda, response: Response):
    venda = banco.inserir_venda(dados)
    if not venda:
        raise HTTPException(status_code=409, detail="Já existe uma venda com esse id.")
    response.headers["Location"] = f"/vendas/{venda.id}"
    return venda


# ---------- UPDATE ----------


@app.put("/vendas/{id}", response_model=Venda, tags=["vendas"], summary="Salvar venda (cria ou substitui)")
def salvar(id: str, dados: DadosVenda, response: Response):
    """Substitui a venda inteira, ou cria se ainda não existe (é assim que o app envia o que foi feito offline).

    Se o servidor já tiver uma alteração mais recente (atualizadoEm maior), ela é mantida e devolvida.
    """
    venda, criada = banco.salvar_venda(id, dados)
    if criada:
        response.status_code = status.HTTP_201_CREATED
    return venda


@app.patch("/vendas/{id}/pagamento", response_model=Venda, tags=["vendas"], summary="Marcar como paga ou desfazer", responses=ERRO_NAO_ENCONTRADA)
def pagamento(id: str, dados: Pagamento):
    venda = banco.registrar_pagamento(id, dados.data_pagamento, dados.atualizado_em)
    if not venda:
        raise _nao_encontrada()
    return venda


# ---------- DELETE ----------


@app.delete("/vendas/{id}", status_code=status.HTTP_204_NO_CONTENT, tags=["vendas"], summary="Excluir venda", responses=ERRO_NAO_ENCONTRADA)
def excluir(id: str):
    if not banco.excluir_venda(id):
        raise _nao_encontrada()
