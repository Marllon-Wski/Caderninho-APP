import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

import { DadosVenda, FormaPagamento, Venda, VendaServidor } from './types';

/**
 * O app funciona offline: tudo é gravado primeiro aqui, no SQLite do aparelho.
 * Cada venda tem um `uuid` (o mesmo id no celular e na API) e uma marcação `sincronizado`:
 * 0 = tem alteração que ainda não foi enviada para a API. Vendas excluídas offline ficam com
 * `excluido = 1` até a exclusão chegar na API; só então são apagadas de vez.
 */

interface VendaRow {
  id: number;
  uuid: string;
  cliente: string;
  produto: string;
  valor_centavos: number;
  data_venda: string;
  data_vencimento: string;
  forma_pagamento: FormaPagamento;
  telefone: string | null;
  foto_uri: string | null;
  data_pagamento: string | null;
  atualizado_em: string;
  sincronizado: number;
  excluido: number;
}

/** Colunas da sincronização, criadas depois da primeira versão do banco. */
const COLUNAS_SINCRONIZACAO: [string, string][] = [
  ['uuid', 'TEXT'],
  ['atualizado_em', 'TEXT'],
  ['sincronizado', 'INTEGER NOT NULL DEFAULT 0'],
  ['excluido', 'INTEGER NOT NULL DEFAULT 0'],
];

/**
 * A conexão fica guardada no globalThis, e não numa variável do módulo, porque o recarregamento
 * automático do Expo executa este arquivo de novo. No navegador, o SQLite só aceita uma conexão
 * aberta por arquivo; uma segunda dá o erro "NoModificationAllowedError: createSyncAccessHandle".
 */
const global = globalThis as { __conexaoCaderninho?: Promise<SQLite.SQLiteDatabase> | null };

function abrirBanco(): Promise<SQLite.SQLiteDatabase> {
  let conexao = global.__conexaoCaderninho;
  if (!conexao) {
    conexao = SQLite.openDatabaseAsync('caderninho.db').then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS vendas (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cliente TEXT NOT NULL,
          produto TEXT NOT NULL,
          valor_centavos INTEGER NOT NULL,
          data_venda TEXT NOT NULL,
          data_vencimento TEXT NOT NULL,
          forma_pagamento TEXT NOT NULL,
          telefone TEXT,
          foto_uri TEXT,
          data_pagamento TEXT
        );
        CREATE TABLE IF NOT EXISTS meta (
          chave TEXT PRIMARY KEY,
          valor TEXT
        );
      `);
      await migrarParaSincronizacao(db);
      return db;
    });
    // Se a abertura falhar (ex.: o app aberto em outra aba), a próxima chamada tenta de novo.
    conexao.catch(() => {
      global.__conexaoCaderninho = null;
    });
    global.__conexaoCaderninho = conexao;
  }
  return conexao;
}

/** Bancos da versão sem API não têm as colunas da sincronização: cria e preenche. */
async function migrarParaSincronizacao(db: SQLite.SQLiteDatabase): Promise<void> {
  const colunas = await db.getAllAsync<{ name: string }>('PRAGMA table_info(vendas)');
  const existentes = new Set(colunas.map((c) => c.name));
  for (const [coluna, tipo] of COLUNAS_SINCRONIZACAO) {
    if (!existentes.has(coluna)) {
      await db.execAsync(`ALTER TABLE vendas ADD COLUMN ${coluna} ${tipo}`);
    }
  }
  // Vendas antigas ganham um uuid e ficam marcadas para envio (sincronizado já é 0 por padrão).
  const semUuid = await db.getAllAsync<{ id: number }>('SELECT id FROM vendas WHERE uuid IS NULL');
  for (const { id } of semUuid) {
    await db.runAsync('UPDATE vendas SET uuid = ? WHERE id = ?', [gerarUuid(), id]);
  }
  await db.runAsync('UPDATE vendas SET atualizado_em = ? WHERE atualizado_em IS NULL', [agora()]);
  await db.execAsync('CREATE UNIQUE INDEX IF NOT EXISTS idx_vendas_uuid ON vendas (uuid);');
}

/** UUID v4. Usa getRandomValues porque o randomUUID do navegador só existe em https/localhost. */
function gerarUuid(): string {
  const bytes = Crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function agora(): string {
  return new Date().toISOString();
}

/** Coloca datas e horas que vêm da API no mesmo formato das gravadas no aparelho. */
function normalizarMomento(texto: string | null): string | null {
  return texto ? new Date(texto).toISOString() : null;
}

// ---------- Avisos de mudança ----------

/** 'local' = o usuário mudou algo no aparelho; 'servidor' = chegou alteração da API. */
export type OrigemMudanca = 'local' | 'servidor';
const ouvintes = new Set<(origem: OrigemMudanca) => void>();

/** Chama `ouvinte` sempre que as vendas mudarem. Devolve a função que cancela. */
export function ouvirMudancas(ouvinte: (origem: OrigemMudanca) => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

function avisarMudanca(origem: OrigemMudanca): void {
  ouvintes.forEach((ouvinte) => ouvinte(origem));
}

// ---------- Leitura (telas) ----------

/** Abre o banco (e cria/atualiza a tabela). O layout chama antes de mostrar qualquer tela. */
export async function prepararBanco(): Promise<void> {
  await abrirBanco();
}

function paraVenda(row: VendaRow): Venda {
  return {
    id: row.id,
    uuid: row.uuid,
    cliente: row.cliente,
    produto: row.produto,
    valorCentavos: row.valor_centavos,
    dataVenda: row.data_venda,
    dataVencimento: row.data_vencimento,
    formaPagamento: row.forma_pagamento,
    telefone: row.telefone,
    fotoUri: row.foto_uri,
    dataPagamento: row.data_pagamento,
    atualizadoEm: row.atualizado_em,
    sincronizada: row.sincronizado === 1,
  };
}

/** Lista as vendas cujo cliente ou produto contém o texto buscado. Pendentes primeiro, por vencimento. */
export async function listarVendas(busca = ''): Promise<Venda[]> {
  const db = await abrirBanco();
  const termo = `%${busca.trim()}%`;
  const rows = await db.getAllAsync<VendaRow>(
    `SELECT * FROM vendas
     WHERE excluido = 0 AND (cliente LIKE ? OR produto LIKE ?)
     ORDER BY data_pagamento IS NOT NULL, data_vencimento ASC, id DESC`,
    [termo, termo],
  );
  return rows.map(paraVenda);
}

export async function buscarVenda(id: number): Promise<Venda | null> {
  const db = await abrirBanco();
  const row = await db.getFirstAsync<VendaRow>('SELECT * FROM vendas WHERE id = ? AND excluido = 0', [id]);
  return row ? paraVenda(row) : null;
}

/** Soma, em centavos, de todas as vendas ainda não pagas. */
export async function totalAReceber(): Promise<number> {
  const db = await abrirBanco();
  const row = await db.getFirstAsync<{ total: number | null }>(
    'SELECT SUM(valor_centavos) AS total FROM vendas WHERE excluido = 0 AND data_pagamento IS NULL',
  );
  return row?.total ?? 0;
}

// ---------- Escrita (telas) ----------
// Toda escrita marca a venda como não sincronizada e avisa a sincronização para enviar.

export async function inserirVenda(dados: DadosVenda): Promise<number> {
  const db = await abrirBanco();
  const resultado = await db.runAsync(
    `INSERT INTO vendas
       (cliente, produto, valor_centavos, data_venda, data_vencimento, forma_pagamento, telefone, foto_uri,
        uuid, atualizado_em, sincronizado, excluido)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
    [
      dados.cliente,
      dados.produto,
      dados.valorCentavos,
      dados.dataVenda,
      dados.dataVencimento,
      dados.formaPagamento,
      dados.telefone,
      dados.fotoUri,
      gerarUuid(),
      agora(),
    ],
  );
  avisarMudanca('local');
  return resultado.lastInsertRowId;
}

export async function atualizarVenda(id: number, dados: DadosVenda): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync(
    `UPDATE vendas SET
       cliente = ?, produto = ?, valor_centavos = ?, data_venda = ?,
       data_vencimento = ?, forma_pagamento = ?, telefone = ?, foto_uri = ?,
       atualizado_em = ?, sincronizado = 0
     WHERE id = ?`,
    [
      dados.cliente,
      dados.produto,
      dados.valorCentavos,
      dados.dataVenda,
      dados.dataVencimento,
      dados.formaPagamento,
      dados.telefone,
      dados.fotoUri,
      agora(),
      id,
    ],
  );
  avisarMudanca('local');
}

/** Registra o pagamento com o horário informado, ou desfaz o pagamento quando `dataPagamento` é nulo. */
export async function registrarPagamento(id: number, dataPagamento: string | null): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('UPDATE vendas SET data_pagamento = ?, atualizado_em = ?, sincronizado = 0 WHERE id = ?', [
    dataPagamento,
    agora(),
    id,
  ]);
  avisarMudanca('local');
}

/** Esconde a venda na hora; ela só é apagada de vez depois que a exclusão chega na API. */
export async function excluirVenda(id: number): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('UPDATE vendas SET excluido = 1, atualizado_em = ?, sincronizado = 0 WHERE id = ?', [agora(), id]);
  avisarMudanca('local');
}

// ---------- Sincronização ----------

export interface VendaPendente {
  id: number;
  uuid: string;
  excluido: boolean;
  atualizadoEm: string;
  venda: Venda;
}

/** Vendas com alterações que ainda não chegaram na API (inclusive exclusões). */
export async function listarPendentes(): Promise<VendaPendente[]> {
  const db = await abrirBanco();
  const rows = await db.getAllAsync<VendaRow>('SELECT * FROM vendas WHERE sincronizado = 0 ORDER BY atualizado_em');
  return rows.map((row) => ({
    id: row.id,
    uuid: row.uuid,
    excluido: row.excluido === 1,
    atualizadoEm: row.atualizado_em,
    venda: paraVenda(row),
  }));
}

export async function contarPendentes(): Promise<number> {
  const db = await abrirBanco();
  const row = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM vendas WHERE sincronizado = 0');
  return row?.total ?? 0;
}

/**
 * Marca como enviada. Só marca se a venda não mudou de novo enquanto era enviada
 * (senão a alteração nova ficaria sem ser enviada).
 */
export async function marcarSincronizada(id: number, atualizadoEmEnviado: string): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('UPDATE vendas SET sincronizado = 1 WHERE id = ? AND atualizado_em = ?', [id, atualizadoEmEnviado]);
}

/** Marca todas as vendas para serem enviadas de novo (usado quando o banco da API foi apagado). */
export async function marcarTodasParaEnvio(): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('UPDATE vendas SET sincronizado = 0');
}

/** Apaga de vez uma venda cuja exclusão já chegou na API. */
export async function apagarExcluida(id: number): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('DELETE FROM vendas WHERE id = ? AND excluido = 1', [id]);
}

/**
 * Grava no aparelho uma venda que veio da API (criada ou alterada em outro aparelho).
 * Se a venda tem alteração local ainda não enviada, a local é mantida: ela será enviada e a API
 * decide pela mais recente. Devolve true se algo mudou no aparelho.
 */
export async function aplicarDoServidor(venda: VendaServidor): Promise<boolean> {
  const db = await abrirBanco();
  const local = await db.getFirstAsync<{ id: number; sincronizado: number; atualizado_em: string }>(
    'SELECT id, sincronizado, atualizado_em FROM vendas WHERE uuid = ?',
    [venda.id],
  );
  if (local && local.sincronizado === 0) return false;

  if (venda.excluida) {
    if (!local) return false;
    await db.runAsync('DELETE FROM vendas WHERE id = ?', [local.id]);
    return true;
  }

  const atualizadoEm = normalizarMomento(venda.atualizadoEm)!;
  if (local && local.atualizado_em === atualizadoEm) return false;

  const valores = [
    venda.cliente,
    venda.produto,
    venda.valorCentavos,
    venda.dataVenda,
    venda.dataVencimento,
    venda.formaPagamento,
    venda.telefone,
    venda.fotoUri,
    normalizarMomento(venda.dataPagamento),
    atualizadoEm,
  ];
  if (local) {
    await db.runAsync(
      `UPDATE vendas SET
         cliente = ?, produto = ?, valor_centavos = ?, data_venda = ?, data_vencimento = ?,
         forma_pagamento = ?, telefone = ?, foto_uri = ?, data_pagamento = ?, atualizado_em = ?,
         sincronizado = 1, excluido = 0
       WHERE id = ?`,
      [...valores, local.id],
    );
  } else {
    await db.runAsync(
      `INSERT INTO vendas
         (cliente, produto, valor_centavos, data_venda, data_vencimento, forma_pagamento, telefone, foto_uri,
          data_pagamento, atualizado_em, uuid, sincronizado, excluido)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
      [...valores, venda.id],
    );
  }
  return true;
}

export function avisarMudancasDoServidor(): void {
  avisarMudanca('servidor');
}

export async function lerMeta(chave: string): Promise<string | null> {
  const db = await abrirBanco();
  const row = await db.getFirstAsync<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return row?.valor ?? null;
}

export async function gravarMeta(chave: string, valor: string): Promise<void> {
  const db = await abrirBanco();
  await db.runAsync('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', [
    chave,
    valor,
  ]);
}
