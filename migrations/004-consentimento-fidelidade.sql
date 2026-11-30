CREATE TABLE IF NOT EXISTS fidelidade_consentimentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  finalidade TEXT NOT NULL,
  concedido_em TEXT NOT NULL DEFAULT (datetime('now')),
  revogado_em TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS fidelidade_consentimento_ativo
  ON fidelidade_consentimentos(cliente_id) WHERE revogado_em IS NULL;
