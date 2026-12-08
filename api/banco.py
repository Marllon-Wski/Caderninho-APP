"""Acesso ao banco SQLite da API.

Vendas excluídas não somem na hora: ficam marcadas (excluida = 1) para que os outros aparelhos
fiquem sabendo da exclusão quando sincronizarem. A coluna `versao` cresce a cada alteração e
permite ao app pedir "tudo o que mudou desde a versão X".
"""

import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from modelos import DadosVenda, NovaVenda, Venda

ARQUIVO = os.environ.get("ARQUIVO_BANCO", str(Path(__file__).with_name("caderninho.db")))


def _texto_momento(momento: datetime) -> str:
    """Formato fixo (UTC, milissegundos, Z) para as datas poderem ser comparadas como texto."""
    return momento.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _agora() -> str:
    return _texto_momento(datetime.now(timezone.utc))


@contextmanager
def _conexao(escrita: bool = False):
    con = sqlite3.connect(ARQUIVO, timeout=10)
    con.row_factory = sqlite3.Row
    try:
        if escrita:
            con.execute("BEGIN IMMEDIATE")  # uma escrita por vez: a versão nunca se repete
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def criar_tabelas() -> None:
    with _conexao() as con:
        con.execute("PRAGMA journal_mode = WAL")
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS vendas (
                id TEXT PRIMARY KEY,
                cliente TEXT NOT NULL,
                produto TEXT NOT NULL,
                valor_centavos INTEGER NOT NULL,
                data_venda TEXT NOT NULL,
                data_vencimento TEXT NOT NULL,
                forma_pagamento TEXT NOT NULL,
                telefone TEXT,
                foto_uri TEXT,
                data_pagamento TEXT,
                atualizado_em TEXT NOT NULL,
                excluida INTEGER NOT NULL DEFAULT 0,
                versao INTEGER NOT NULL
            )
            """
        )
        con.execute("CREATE INDEX IF NOT EXISTS idx_vendas_versao ON vendas (versao)")


def _para_venda(row: sqlite3.Row) -> Venda:
    return Venda(
        id=row["id"],
        cliente=row["cliente"],
        produto=row["produto"],
        valor_centavos=row["valor_centavos"],
        data_venda=row["data_venda"],
        data_vencimento=row["data_vencimento"],
        forma_pagamento=row["forma_pagamento"],
        telefone=row["telefone"],
        foto_uri=row["foto_uri"],
        data_pagamento=row["data_pagamento"],
        atualizado_em=row["atualizado_em"],
        excluida=bool(row["excluida"]),
        versao=row["versao"],
    )


def _proxima_versao(con: sqlite3.Connection) -> int:
    return con.execute("SELECT COALESCE(MAX(versao), 0) + 1 FROM vendas").fetchone()[0]


def _buscar(con: sqlite3.Connection, id: str) -> sqlite3.Row | None:
    return con.execute("SELECT * FROM vendas WHERE id = ?", (id,)).fetchone()


def _valores(dados: DadosVenda) -> tuple:
    return (
        dados.cliente,
        dados.produto,
        dados.valor_centavos,
        dados.data_venda.isoformat(),
        dados.data_vencimento.isoformat(),
        dados.forma_pagamento,
        dados.telefone,
        dados.foto_uri,
        _texto_momento(dados.data_pagamento) if dados.data_pagamento else None,
    )


def listar_vendas(busca: str = "") -> list[Venda]:
    termo = f"%{busca.strip()}%"
    with _conexao() as con:
        rows = con.execute(
            """
            SELECT * FROM vendas
            WHERE excluida = 0 AND (cliente LIKE ? OR produto LIKE ?)
            ORDER BY data_pagamento IS NOT NULL, data_vencimento ASC, atualizado_em DESC
            """,
            (termo, termo),
        ).fetchall()
    return [_para_venda(r) for r in rows]


def buscar_venda(id: str) -> Venda | None:
    with _conexao() as con:
        row = _buscar(con, id)
    return _para_venda(row) if row and not row["excluida"] else None


def total_a_receber() -> int:
    with _conexao() as con:
        total = con.execute(
            "SELECT SUM(valor_centavos) FROM vendas WHERE excluida = 0 AND data_pagamento IS NULL"
        ).fetchone()[0]
    return total or 0


def alteracoes_desde(versao: int) -> tuple[int, list[Venda]]:
    """Tudo o que mudou depois da versão informada, inclusive as exclusões."""
    with _conexao() as con:
        rows = con.execute("SELECT * FROM vendas WHERE versao > ? ORDER BY versao", (versao,)).fetchall()
        atual = con.execute("SELECT COALESCE(MAX(versao), 0) FROM vendas").fetchone()[0]
    return atual, [_para_venda(r) for r in rows]


def inserir_venda(dados: NovaVenda) -> Venda | None:
    """Cria a venda. Devolve None se já existe uma venda com o mesmo id."""
    id = dados.id or str(uuid.uuid4())
    atualizado_em = _texto_momento(dados.atualizado_em) if dados.atualizado_em else _agora()
    with _conexao(escrita=True) as con:
        if _buscar(con, id):
            return None
        con.execute(
            """
            INSERT INTO vendas (cliente, produto, valor_centavos, data_venda, data_vencimento,
                                forma_pagamento, telefone, foto_uri, data_pagamento,
                                id, atualizado_em, excluida, versao)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (*_valores(dados), id, atualizado_em, _proxima_versao(con)),
        )
        return _para_venda(_buscar(con, id))


def salvar_venda(id: str, dados: DadosVenda) -> tuple[Venda, bool]:
    """Cria ou substitui a venda com este id (usado pela sincronização).

    Se o servidor já tem uma versão alterada depois (atualizado_em mais recente), a dele vale
    e nada muda. Devolve (venda como ficou no servidor, True se foi criada agora).
    """
    atualizado_em = _texto_momento(dados.atualizado_em) if dados.atualizado_em else _agora()
    with _conexao(escrita=True) as con:
        existente = _buscar(con, id)
        if existente and existente["atualizado_em"] > atualizado_em:
            return _para_venda(existente), False
        versao = _proxima_versao(con)
        if existente:
            con.execute(
                """
                UPDATE vendas SET cliente = ?, produto = ?, valor_centavos = ?, data_venda = ?,
                    data_vencimento = ?, forma_pagamento = ?, telefone = ?, foto_uri = ?,
                    data_pagamento = ?, atualizado_em = ?, excluida = 0, versao = ?
                WHERE id = ?
                """,
                (*_valores(dados), atualizado_em, versao, id),
            )
        else:
            con.execute(
                """
                INSERT INTO vendas (cliente, produto, valor_centavos, data_venda, data_vencimento,
                                    forma_pagamento, telefone, foto_uri, data_pagamento,
                                    id, atualizado_em, excluida, versao)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (*_valores(dados), id, atualizado_em, versao),
            )
        return _para_venda(_buscar(con, id)), existente is None


def registrar_pagamento(id: str, data_pagamento: datetime | None, atualizado_em: datetime | None) -> Venda | None:
    with _conexao(escrita=True) as con:
        existente = _buscar(con, id)
        if not existente or existente["excluida"]:
            return None
        con.execute(
            "UPDATE vendas SET data_pagamento = ?, atualizado_em = ?, versao = ? WHERE id = ?",
            (
                _texto_momento(data_pagamento) if data_pagamento else None,
                _texto_momento(atualizado_em) if atualizado_em else _agora(),
                _proxima_versao(con),
                id,
            ),
        )
        return _para_venda(_buscar(con, id))


def excluir_venda(id: str) -> bool:
    """Marca a venda como excluída. Devolve False se ela não existe (ou já foi excluída)."""
    with _conexao(escrita=True) as con:
        existente = _buscar(con, id)
        if not existente or existente["excluida"]:
            return False
        con.execute(
            "UPDATE vendas SET excluida = 1, foto_uri = NULL, atualizado_em = ?, versao = ? WHERE id = ?",
            (_agora(), _proxima_versao(con), id),
        )
        return True
