// Banco de dados: SQLite em arquivo (node:sqlite, já vem com o Node 22+).
// Não precisa instalar servidor de banco. O arquivo fica em data/raizes.db.
// O Roteiro pede PostgreSQL como alvo; o SQLite é o fallback autorizado
// no plano quando não há tempo/servidor, e o DER é o mesmo nos dois.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function criarBanco(caminho) {
  const dir = path.dirname(caminho);
  if (dir && dir !== '.') fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(caminho);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      perfil TEXT NOT NULL CHECK (perfil IN ('ADMIN','GERENTE','CLIENTE'))
    );
    CREATE TABLE IF NOT EXISTS sessoes_refresh (
      token_hash TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira_em INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessoes_refresh_expira_em ON sessoes_refresh(expira_em);
    CREATE TABLE IF NOT EXISTS produtos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      descricao TEXT,
      preco REAL NOT NULL CHECK (preco >= 0),
      unidade TEXT,
      unidade_id INTEGER REFERENCES unidades(id),
      artesao TEXT,
      estoque INTEGER NOT NULL DEFAULT 0 CHECK (estoque >= 0),
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT,
      telefone TEXT,
      cpf TEXT,
      pontos INTEGER NOT NULL DEFAULT 0 CHECK (pontos >= 0),
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS pedidos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id),
      canalPedido TEXT NOT NULL CHECK (canalPedido IN ('APP','TOTEM','BALCAO','PICKUP','WEB')),
      status TEXT NOT NULL DEFAULT 'CRIADO'
        CHECK (status IN ('CRIADO','PREPARANDO','PRONTO','ENTREGUE','CANCELADO')),
      total REAL NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS pedido_itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id),
      produto_id INTEGER NOT NULL REFERENCES produtos(id),
      quantidade INTEGER NOT NULL CHECK (quantidade > 0),
      preco_unitario REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS estoque_movimentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      produto_id INTEGER NOT NULL REFERENCES produtos(id),
      tipo TEXT NOT NULL CHECK (tipo IN ('ENTRADA','SAIDA')),
      quantidade INTEGER NOT NULL CHECK (quantidade > 0),
      saldo INTEGER NOT NULL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS pagamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id),
      metodo TEXT NOT NULL,
      valor_pago REAL NOT NULL,
      total REAL NOT NULL,
      troco REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('APROVADO','NEGADO')),
      mock_resposta TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS artesaos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT,
      telefone TEXT,
      cpf TEXT,
      funcao TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS unidades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      localizacao TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS feiras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data TEXT NOT NULL,
      local TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS feira_artesaos (
      feira_id INTEGER NOT NULL REFERENCES feiras(id),
      artesao_id INTEGER NOT NULL REFERENCES artesaos(id),
      PRIMARY KEY (feira_id, artesao_id)
    );
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feira_id INTEGER NOT NULL REFERENCES feiras(id),
      produto_ids TEXT NOT NULL DEFAULT '[]',
      texto TEXT NOT NULL,
      imagem TEXT,
      video TEXT,
      audio TEXT,
      gif TEXT,
      hashtags TEXT,
      collab TEXT,
      mencoes TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Movimentos de fidelidade: um GANHAR por pedido, no máximo.
    -- pedido_id UNIQUE impede contar a mesma compra duas vezes.
    CREATE TABLE IF NOT EXISTS fidelidade_movimentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id),
      pedido_id INTEGER UNIQUE,
      tipo TEXT NOT NULL CHECK (tipo IN ('GANHAR','RESGATAR')),
      pontos INTEGER NOT NULL CHECK (pontos > 0),
      saldo_apos INTEGER NOT NULL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  db.exec('BEGIN IMMEDIATE');
  try {
    const colunas = db.prepare('PRAGMA table_info(produtos)').all();
    if (!colunas.some(({ name }) => name === 'unidade_id')) {
      db.exec('ALTER TABLE produtos ADD COLUMN unidade_id INTEGER REFERENCES unidades(id)');
    }
    db.exec('CREATE INDEX IF NOT EXISTS produtos_unidade_id ON produtos(unidade_id)');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    db.close();
    throw e;
  }
  return db;
}

module.exports = { criarBanco };
