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
  try {
    aplicarMigracoes(db);
  } catch (erro) {
    db.close();
    throw erro;
  }
  return db;
}

function aplicarMigracoes(db) {
  const pasta = path.resolve(__dirname, '../../migrations');
  const arquivos = fs.readdirSync(pasta).filter((nome) => /^\d+-.*\.sql$/.test(nome)).sort();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('CREATE TABLE IF NOT EXISTS migracoes (arquivo TEXT PRIMARY KEY)');
    const aplicada = db.prepare('SELECT 1 FROM migracoes WHERE arquivo = ?');
    const registrar = db.prepare('INSERT INTO migracoes (arquivo) VALUES (?)');
    for (const arquivo of arquivos) {
      if (aplicada.get(arquivo)) continue;
      let sql = fs.readFileSync(path.join(pasta, arquivo), 'utf8');
      // Bancos do Bloco 1 já podem ter recebido essa coluna na inicialização.
      if (arquivo === '002-produtos-unidade.sql' &&
          db.prepare('PRAGMA table_info(produtos)').all().some(({ name }) => name === 'unidade_id')) {
        sql = sql.slice(sql.indexOf('\n') + 1);
      }
      db.exec(sql);
      registrar.run(arquivo);
    }
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

module.exports = { criarBanco };
