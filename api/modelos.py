"""Formato dos dados que entram e saem da API (validados pelo Pydantic).

No Python os campos usam snake_case; no JSON viram camelCase (valor_centavos -> valorCentavos),
igual ao tipo `Venda` do app.
"""

import re
from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel

FormaPagamento = Literal["pix", "dinheiro", "cartao"]


class ModeloBase(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


def para_utc(momento: datetime | None) -> datetime | None:
    """Datas sem fuso são tratadas como UTC; todas são guardadas em UTC."""
    if momento is None:
        return None
    if momento.tzinfo is None:
        return momento.replace(tzinfo=timezone.utc)
    return momento.astimezone(timezone.utc)


class DadosVenda(ModeloBase):
    """Campos de uma venda enviados pelo app (criar e editar)."""

    cliente: str = Field(min_length=1, max_length=100, examples=["Ana Souza"])
    produto: str = Field(min_length=1, max_length=200, examples=["Perfume Kaiak 100 ml"])
    valor_centavos: int = Field(gt=0, le=100_000_000, description="R$ 25,90 = 2590", examples=[2590])
    data_venda: date = Field(examples=["2026-12-07"])
    data_vencimento: date = Field(examples=["2026-12-20"])
    forma_pagamento: FormaPagamento
    telefone: str | None = Field(default=None, max_length=20, examples=["(41) 99999-8888"])
    foto_uri: str | None = Field(default=None, description="Endereço da foto no aparelho que a criou")
    data_pagamento: datetime | None = Field(default=None, description="Nulo enquanto a venda não foi paga")
    atualizado_em: datetime | None = Field(
        default=None,
        description="Quando a venda foi alterada no app. Em conflito, vence a alteração mais recente.",
    )

    @field_validator("telefone")
    @classmethod
    def validar_telefone(cls, telefone: str | None) -> str | None:
        if not telefone:
            return None
        digitos = len(re.sub(r"\D", "", telefone))
        if digitos < 10 or digitos > 13:
            raise ValueError("Telefone inválido. Inclua o DDD, ex.: (41) 99999-8888.")
        return telefone

    @field_validator("foto_uri")
    @classmethod
    def vazio_vira_nulo(cls, valor: str | None) -> str | None:
        return valor or None

    @field_validator("data_pagamento", "atualizado_em")
    @classmethod
    def normalizar_fuso(cls, valor: datetime | None) -> datetime | None:
        return para_utc(valor)

    @model_validator(mode="after")
    def vencimento_depois_da_venda(self) -> "DadosVenda":
        if self.data_vencimento < self.data_venda:
            raise ValueError("O vencimento não pode ser antes da data da venda.")
        return self


class NovaVenda(DadosVenda):
    """Corpo do POST. O app manda o próprio id (UUID) para a venda ter o mesmo id no celular e no servidor."""

    id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9-]{8,64}$", description="Se omitido, o servidor gera um")


class Venda(DadosVenda):
    """Venda como a API devolve."""

    id: str
    atualizado_em: datetime
    excluida: bool = Field(default=False, description="Só aparece como true em /vendas/alteracoes")
    versao: int = Field(description="Número que cresce a cada alteração no servidor")


class Pagamento(ModeloBase):
    data_pagamento: datetime | None = Field(description="Data e hora do pagamento, ou null para desfazer")
    atualizado_em: datetime | None = None

    @field_validator("data_pagamento", "atualizado_em")
    @classmethod
    def normalizar_fuso(cls, valor: datetime | None) -> datetime | None:
        return para_utc(valor)


class Total(ModeloBase):
    total_centavos: int


class Alteracoes(ModeloBase):
    versao: int = Field(description="Guarde e mande de volta em ?desde= na próxima consulta")
    vendas: list[Venda]
