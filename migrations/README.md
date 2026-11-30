# Migrations

## SQLite

Com Node.js 22 ou superior, instale as dependências com `npm ci`.
`npm start` cria o arquivo indicado por `DB_PATH` (padrão `./data/raizes.db`)
e aplica as migrations numeradas. `npm run seed` usa a mesma inicialização
e carrega os dados de exemplo. As migrations pendentes são aplicadas em uma
transação e registradas na tabela `migracoes`. Bancos do Bloco 1 são
atualizados preservando seus registros.

## PostgreSQL

O PostgreSQL é o alvo para implantação. Os scripts equivalentes estão em
`migrations/postgresql/`. Com um servidor disponível, configure as variáveis
`PGHOST`, `PGPORT`, `PGUSER` e `PGDATABASE` conforme `.env.example`.
Exporte essas variáveis no terminal para os utilitários PostgreSQL. Use a
senha solicitada pelo cliente ou configure `PGPASSWORD` no ambiente local.

Em um banco novo, execute a partir da raiz do projeto:

```sh
createdb "$PGDATABASE"
for arquivo in migrations/postgresql/*.sql; do
  psql -X -v ON_ERROR_STOP=1 --single-transaction -f "$arquivo" || exit 1
done
```

Em banco existente, aplique os arquivos pendentes em ordem. Os scripts
preparam o esquema PostgreSQL. O servidor Node e o seed deste bloco executam
com SQLite.
