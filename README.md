# Raízes do Nordeste - API TP1 (MVP)

API REST do Trabalho Prático 1, Projeto Desenvolvimento Back-End.
Caso: Raízes do Nordeste. Aluno: Natanael Levy Silva Monteiro, RU 4708845.

## O que este MVP cobre

Fluxo principal completo: login com JWT, produtos, clientes, pedidos,
pagamento simulado (mock), status do pedido, estoque, fidelidade,
artesãos, feiras, posts e unidades. Todos os 19 endpoints da tabela
do rascunho estão implementados.

Endpoints implementados (19):

| Verbo | Rota | O que faz |
| --- | --- | --- |
| POST | /auth/login | Login, devolve token JWT e usuário (200) |
| GET | /produtos | Lista produtos, com ?page=1&limit=10 |
| POST | /produtos | Cria produto (ADMIN ou GERENTE, 201) |
| POST | /produtos/{id}/estoque | Movimenta estoque ENTRADA/SAIDA (201) |
| GET | /clientes | Lista clientes, com paginação |
| POST | /clientes | Cria cliente, CPF opcional (201) |
| GET | /clientes/{id}/fidelidade | Consulta saldo de pontos |
| PUT | /clientes/{id}/fidelidade/ganhar | Ganha pontos: 1 por item, uma só vez por pedido (200) |
| PUT | /clientes/{id}/fidelidade/resgatar | Resgata pontos, sem deixar o saldo negativo (200) |
| POST | /pedidos | Cria pedido, canalPedido APP/TOTEM/BALCAO/PICKUP/WEB (201) |
| GET | /pedidos | Lista pedidos, filtros ?canalPedido=&status= |
| PUT | /pedidos/{id}/status | Muda status: CRIADO, PREPARANDO, PRONTO, ENTREGUE, CANCELADO |
| GET | /pagamentos | Lista pagamentos, com paginação |
| POST | /pagamentos | Pagamento SIMULADO (mock). Troco só em DINHEIRO |
| POST | /artesãos | Cria artesão (ADMIN ou GERENTE, CPF opcional, 201) |
| GET | /artesãos | Lista artesãos, com paginação |
| POST | /feiras | Cria feira, com artesãos participantes (201) |
| POST | /posts | Cria post da feira, texto obrigatório (201) |
| POST | /unidades | Cria unidade (ADMIN ou GERENTE, 201) |

Atenção: a rota da tabela é `/artesãos`, mas o Express 4 não casa o
caminho acentuado (o cliente HTTP manda `%C3%A3`). O mesmo controlador
também responde em `/artesaos`, sem acento, que é o endereço que
funciona de verdade.

Regras que valem lembrar: o total do pedido é calculado pelo sistema,
nunca vem na entrada. Sem estoque, o pedido volta 409. Os pontos são
dados pelo endpoint ganhar, 1 por item, uma só vez por pedido: tentar
ganhar de novo com o mesmo pedido volta 409. Resgatar mais pontos que
o saldo também volta 409. Pagamento negado no mock: mandar
`simularRecusa: true`, volta 402.

## Como rodar

```bash
npm install
cp .env.example .env
npm run seed
npm start
```

A API sobe em http://localhost:3000.
Documentação Swagger em http://localhost:3000/docs.
OpenAPI em http://localhost:3000/openapi.json.

Login de exemplo (criado pelo seed): `admin@raizes.com.br` / `admin123`.
Outros usuários do seed: `gerente@raizes.com.br` e `cliente@raizes.com.br`,
com a mesma senha. Troque a senha e o JWT_SECRET antes de usar de verdade.

## Testes

```bash
npm test
```

18 cenários, 10 positivos e 8 negativos: login ok e errado, rota sem
token (401), produto válido e sem nome (400), pedido sem estoque (409),
pedido válido com total calculado, pagamento mock negado (402),
pagamento em dinheiro com troco, atualização de status, artesão válido
e sem nome (400), listar artesãos, ganhar e resgatar pontos, ganhar do
mesmo pedido duas vezes (409), resgatar acima do saldo (409), unidade,
feira e post, e listar pagamentos.

## Banco de dados

SQLite em arquivo (`data/raizes.db`), usando o `node:sqlite` que já vem
com o Node 22+. Não precisa instalar servidor de banco. O Roteiro pede
PostgreSQL como alvo; o SQLite é o fallback do plano, com o mesmo DER.

DER (tabelas): usuarios, produtos, clientes, pedidos, pedido_itens,
estoque_movimentos, pagamentos, artesaos, unidades, feiras,
feira_artesaos, posts, fidelidade_movimentos.

## Pastas

- `src/server.js`: sobe o servidor.
- `src/app.js`: monta a aplicação Express.
- `src/routes/`: só verbo + endereço.
- `src/controllers/`: traduz HTTP para serviço.
- `src/services/`: regras de negócio.
- `src/db/`: banco SQLite e seed.
- `src/middleware/`: autenticação JWT.
- `src/utils/`: erro padrão e paginação.
- `tests/`: testes com o runner do Node.
- `postman/`: coleção com o fluxo principal e um cenário de erro.

## Postman

Importe `postman/raizes-do-nordeste-tp1.postman_collection.json`,
rode "1. Login", copie o token para a variável `token` e rode o resto
em ordem. O item 11 é o cenário de erro (pagamento negado). Os itens
12 a 19 cobrem unidade, artesão, feira, post, listar pagamentos,
ganhar e resgatar pontos.

## Declaração de uso de IA

Ver `AI-USE-DECLARATION.md`. Este MVP foi montado com ajuda de IA
em 30/11/2026 e deve ser declarado no PDF final, conforme o Roteiro.
