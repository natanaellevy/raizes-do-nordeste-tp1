# Raízes do Nordeste - API TP1 (MVP)

API REST do Trabalho Prático 1, Projeto Desenvolvimento Back-End.
Caso: Raízes do Nordeste. Aluno: Natanael Levy Silva Monteiro, RU 4708845.

## O que este MVP cobre

Fluxo principal completo: login com JWT, produtos, clientes, pedidos,
pagamento simulado (mock), status do pedido, estoque, fidelidade,
artesãos, feiras, posts e unidades. Todos os 19 endpoints da tabela
do rascunho estão implementados.

A API tem 32 endpoints. Os 25 da base estão na tabela abaixo. O Bloco 2 acrescenta três operações de consentimento e três relatórios. O Bloco 4 acrescenta a anonimização do cliente.

| Verbo | Rota | O que faz |
| --- | --- | --- |
| POST | /auth/login | Devolve JWT, refresh token e usuário (200) |
| POST | /auth/refresh | Renova o JWT e substitui o refresh token (200) |
| POST | /auth/logout | Revoga o refresh token da sessão (204) |
| POST | /usuarios | Cadastra usuário com perfil CLIENTE por padrão (201) |
| GET | /usuarios/{id} | Consulta a própria conta ou qualquer conta com perfil ADMIN (200) |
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
| POST | /artesaos | Cria artesão (ADMIN ou GERENTE, CPF opcional, 201) |
| GET | /artesaos | Lista artesãos, com paginação |
| POST | /feiras | Cria feira, com artesãos participantes (201, ADMIN ou GERENTE) |
| POST | /posts | Cria post da feira, texto obrigatório (201, ADMIN ou GERENTE) |
| POST | /unidades | Cria unidade (ADMIN ou GERENTE, 201) |
| GET | /unidades | Lista unidades, com paginação |
| GET | /unidades/{id}/cardapio | Lista produtos da unidade e o estoque atual, com paginação |

O login devolve `token`, `refreshToken` e `usuario`. Use `Authorization: Bearer <token>`
nas rotas protegidas. O JWT expira em 8 horas. Envie `{"refreshToken":"..."}`
para renovar a sessão ou fazer logout. Cada refresh token dura 7 dias, e a
renovação revoga o anterior. O logout revoga o refresh enviado. O JWT de
acesso continua válido até expirar.

`POST /usuarios` exige autenticação e recebe `nome`, `email` e `senha`.
Somente ADMIN pode informar `perfil: "ADMIN"` ou `perfil: "GERENTE"`.
O cadastro e a consulta retornam `id`, `nome`, `email` e `perfil`.
A senha é armazenada como hash bcrypt e fica fora das respostas.

Ao criar um produto, envie `unidade_id` com o ID da loja para incluir o
produto e seu saldo de `estoque` no cardápio dessa unidade. O campo de
texto `unidade` continua aceitando a medida de venda, como `"porção"`.
Produtos sem vínculo continuam disponíveis em `GET /produtos`.
Use `?page=1&limit=10` nas duas listagens de unidades e cardápio.

Use `/artesaos` para listar ou cadastrar artesãos.

O sistema calcula o total do pedido. A criação do pedido, dos itens e a baixa
de estoque ocorrem na mesma transação. Estoque insuficiente retorna 409.
Um pagamento aprovado é obrigatório para passar a `PREPARANDO`, `PRONTO`
ou `ENTREGUE`. Um segundo pagamento aprovado para o mesmo pedido retorna
409. O mock retorna 402 quando recebe `simularRecusa: true`.
Cancelar dispensa pagamento, devolve o estoque uma única vez e encerra o pedido.
Pedidos cancelados recusam pagamento e movimentações de pontos vinculadas (409).
CLIENTE só pode criar pedidos e atualizar o status para o próprio cadastro.
As quantidades devem ser números inteiros positivos.

As listagens de clientes, pedidos e pagamentos exigem ADMIN ou GERENTE.
Somente o titular do cadastro ou esses perfis podem consultar o saldo,
ganhar ou resgatar pontos. O ganho recebe `pedido_id` e concede um ponto por
linha de item comprada, independentemente da quantidade nessa linha. O resgate
continua disponível pelo saldo e aceita `pedido_id` quando vinculado a um
pedido. Ganho repetido e resgate acima do saldo retornam 409.

## Relatórios

Os três relatórios exigem JWT de ADMIN ou GERENTE. Aceitam `page` e `limit`
(padrões 1 e 10, limite máximo 100). A resposta usa `dados`, `pagina`,
`limite`, `total` e `totalPaginas`. Token ausente ou inválido retorna 401.
Perfil sem acesso retorna 403.

| Rota GET | Resultado |
| --- | --- |
| `/relatorios/vendas-por-unidade` | Pedidos distintos, quantidade e valor por unidade atual do produto |
| `/relatorios/vendas-por-regiao` | As mesmas métricas por texto de localização da unidade |
| `/relatorios/produtos-mais-consumidos` | Produtos ordenados pela quantidade entregue |

Os relatórios consideram pedidos com status `ENTREGUE`. O valor usa a
quantidade e o preço registrados em cada item do pedido. Um pedido com itens
de duas unidades aparece na contagem de ambas. Vendas são ordenadas por valor.
O cadastro usa localização em texto livre para agrupar por região. A localização
e a unidade são as do cadastro atual. Itens sem unidade ou região ficam no
grupo correspondente com chave nula.

## Consentimento de fidelidade (LGPD)

A finalidade é acumular e resgatar pontos no programa. O consentimento fica
associado ao cadastro do cliente com as datas de concessão e revogação, em UTC.
O cliente autenticado pode gerenciar o próprio cadastro quando o e-mail da
conta identifica um único cliente. ADMIN e GERENTE podem registrar a decisão
expressa do titular em atendimento.

- `GET /clientes/{id}/fidelidade/consentimento` consulta a finalidade e o estado atual (200).
- `POST /clientes/{id}/fidelidade/consentimento` com `{"aceito":true}` registra a concessão (201). Uma concessão já ativa retorna 409.
- `DELETE /clientes/{id}/fidelidade/consentimento` revoga a concessão (204), inclusive em chamadas repetidas.

Ganhar ou resgatar pontos sem consentimento ativo retorna 403. A revogação
preserva o saldo e o histórico de concessões e movimentos.

## Anonimização do cadastro

`POST /clientes/{id}/anonimizar` retorna 204 e substitui o nome por
`Cliente anonimizado`, limpando e-mail, telefone e CPF. O titular autenticado,
ADMIN ou GERENTE pode solicitar a operação. O histórico de pedidos é preservado
e a auditoria registra o ator e o ID do cadastro anonimizado.

## Como rodar

```bash
npm install
cp .env.example .env
# Preencha JWT_SECRET no .env com um segredo aleatório antes de iniciar a API.
npm run seed
npm start
```

A API sobe em http://localhost:3000.
Documentação Swagger em http://localhost:3000/docs.
OpenAPI em http://localhost:3000/openapi.json.

Login de exemplo (criado pelo seed): `admin@raizes.com.br` / `admin123`.
Outros usuários do seed: `gerente@raizes.com.br` e `cliente@raizes.com.br`,
com a mesma senha. Troque essas senhas antes de usar de verdade.

## Promoções e campanhas futuras

Uma etapa futura poderá definir vigência, unidades e produtos participantes,
critérios de elegibilidade e ordem de aplicação de descontos. A regra deverá
calcular o desconto antes de confirmar o pedido e registrar o valor aplicado
para consulta posterior. O fluxo atual calcula o total pelos preços dos itens
e usa pagamento exclusivamente simulado, com aprovação e recusa de teste.

## Testes

Com Node.js 22 ou superior, rode na raiz do repositório:

```bash
npm ci
npm test
```

A suíte roda 37 testes com um servidor local e um SQLite temporário.
Ela cobre o fluxo original, sessões, usuários, estoque por unidade,
consentimento, auditoria e relatórios, incluindo erros de autenticação,
permissão e validação. A suíte prepara os próprios dados de teste.

## Banco de dados

SQLite em arquivo (`data/raizes.db`) é o padrão local. Veja como criar o banco,
aplicar as migrations e preparar o esquema PostgreSQL em [Migrations](migrations/README.md).

A tabela `auditoria` registra ator, data, ação e contexto de cancelamentos,
logins aceitos ou recusados e movimentos de pontos. Os registros usam dados
selecionados para cada ação, sem senha ou token.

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

Importe `postman/raizes-do-nordeste-tp1.postman_collection.json`. Use um
banco de demonstração novo com o seed para os exemplos que referenciam IDs fixos.
A coleção contém 35 requisições nas pastas Auth, Produtos, Pedidos, Pagamento
e Erros.

1. Faça login em Auth. A requisição salva o JWT e o refresh token.
2. Execute Produtos e depois Pedidos. A criação do pedido salva o ID para as
   chamadas seguintes. Registre o consentimento antes de ganhar e resgatar pontos.
3. Em Pagamento, execute o mock aprovado antes de Atualizar status do pedido.
   Para ver a venda nos relatórios, use `ENTREGUE` e consulte-os em seguida.
   Execute Erros ao final. O cenário de resgate sem consentimento depende da
   revogação em Pedidos.
4. Execute Encerrar sessão em Auth ao final. No Collection Runner, desmarque
   essa requisição durante o fluxo e execute-a separadamente.

## Declaração de uso de IA

Ver `AI-USE-DECLARATION.md`. Este MVP foi montado com ajuda de IA
em 30/11/2026 e deve ser declarado no PDF final, conforme o Roteiro.
