CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER REFERENCES usuarios(id),
  acao TEXT NOT NULL,
  dados TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
