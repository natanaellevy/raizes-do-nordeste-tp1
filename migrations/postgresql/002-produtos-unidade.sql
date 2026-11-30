ALTER TABLE produtos ADD COLUMN IF NOT EXISTS unidade_id INTEGER REFERENCES unidades(id);
CREATE INDEX IF NOT EXISTS produtos_unidade_id ON produtos(unidade_id);
