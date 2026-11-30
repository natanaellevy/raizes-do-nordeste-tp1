// Testes da API, com o test runner do próprio Node (node --test).
// Rode com: npm test
// A suíte sobe o servidor numa porta livre, com um banco temporário.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');

const bancoTemp = path.join(os.tmpdir(), `raizes-teste-${Date.now()}.db`);
let servidor;
let base;
let token;

async function chamar(metodo, rota, corpo, tokenAcesso = token) {
  const res = await fetch(base + rota, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(tokenAcesso ? { Authorization: 'Bearer ' + tokenAcesso } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* corpo vazio */ }
  return { status: res.status, json };
}

before(async () => {
  const { app, db } = createApp(bancoTemp);
  db.prepare(
    "INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Admin', 'admin@raizes.com.br', ?, 'ADMIN')"
  ).run(bcrypt.hashSync('admin123', 10));
  db.prepare(
    "INSERT INTO produtos (nome, preco, estoque) VALUES ('Bolo de milho', 25, 10)"
  ).run();
  db.prepare(
    "INSERT INTO clientes (nome, email, telefone) VALUES ('Cliente Teste', 'cliente@teste.com', '61999999999')"
  ).run();
  servidor = app.listen(0);
  await new Promise((r) => servidor.once('listening', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  try { fs.unlinkSync(bancoTemp); } catch { /* já apagado */ }
});

test('1. login com senha certa devolve token (200)', async () => {
  const r = await chamar('POST', '/auth/login', { email: 'admin@raizes.com.br', senha: 'admin123' }, false);
  assert.equal(r.status, 200);
  assert.ok(r.json.token);
  assert.equal(r.json.usuario.perfil, 'ADMIN');
  token = r.json.token;
});

test('2. login com senha errada devolve 401', async () => {
  const r = await chamar('POST', '/auth/login', { email: 'admin@raizes.com.br', senha: 'errada' }, false);
  assert.equal(r.status, 401);
});

test('3. listar produtos sem token devolve 401', async () => {
  const r = await chamar('GET', '/produtos', null, false);
  assert.equal(r.status, 401);
});

test('4. criar produto válido devolve 201', async () => {
  const r = await chamar('POST', '/produtos', { nome: 'Tapioca', preco: 12, estoque: 30 });
  assert.equal(r.status, 201);
  assert.equal(r.json.nome, 'Tapioca');
});

test('5. criar produto sem nome devolve 400', async () => {
  const r = await chamar('POST', '/produtos', { preco: 12 });
  assert.equal(r.status, 400);
  assert.equal(r.json.erro.codigo, 'VALIDACAO');
});

test('6. criar pedido com estoque insuficiente devolve 409', async () => {
  const r = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'BALCAO', itens: [{ produto_id: 1, quantidade: 999 }],
  });
  assert.equal(r.status, 409);
});

test('7. criar pedido válido devolve 201 com total calculado', async () => {
  const r = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'TOTEM', itens: [{ produto_id: 1, quantidade: 2 }],
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.total, 50); // 2 x R$ 25
  assert.equal(r.json.status, 'CRIADO');
  assert.equal(r.json.itens.length, 1);
});

test('8. pagamento mock negado devolve 402', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'APP', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  const r = await chamar('POST', '/pagamentos', {
    pedido_id: pedido.json.id, metodo: 'CARTAO', valor_pago: 25, simularRecusa: true,
  });
  assert.equal(r.status, 402);
  assert.equal(r.json.erro.codigo, 'PAGAMENTO_NEGADO');
});

test('9. pagamento em dinheiro devolve 201 com troco', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'BALCAO', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  const r = await chamar('POST', '/pagamentos', {
    pedido_id: pedido.json.id, metodo: 'DINHEIRO', valor_pago: 30,
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.status, 'APROVADO');
  assert.equal(r.json.troco, 5); // pagou 30, total 25
});

test('10. atualizar status do pedido devolve 200', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  const r = await chamar('PUT', `/pedidos/${pedido.json.id}/status`, { status: 'PREPARANDO' });
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'PREPARANDO');
});

// A rota da tabela é /artesãos, mas o Express 4 não casa o caminho
// acentuado (o cliente HTTP manda %C3%A3). O alias /artesaos é o
// endereço que funciona de verdade; ver o comentário em routes/api.js.
test('11. criar artesão válido devolve 201', async () => {
  const r = await chamar('POST', '/artesaos', {
    nome: 'Artesã Maria', telefone: '61988888888', funcao: 'Boleira',
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.nome, 'Artesã Maria');
  assert.equal(r.json.funcao, 'Boleira');
});

test('12. listar artesãos devolve 200 com paginação', async () => {
  const r = await chamar('GET', '/artesaos?page=1&limit=10');
  assert.equal(r.status, 200);
  assert.equal(r.json.total, 1);
  assert.equal(r.json.dados[0].nome, 'Artesã Maria');
});

test('13. criar artesão sem nome devolve 400', async () => {
  const r = await chamar('POST', '/artesaos', { telefone: '61988888888' });
  assert.equal(r.status, 400);
  assert.equal(r.json.erro.codigo, 'VALIDACAO');
});

test('14. ganhar pontos e resgatar devolve 200 com saldo certo', async () => {
  const consentimento = await chamar('POST', '/clientes/1/fidelidade/consentimento', { aceito: true });
  assert.ok([201, 409].includes(consentimento.status));
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'TOTEM', itens: [{ produto_id: 1, quantidade: 2 }],
  });
  assert.equal(pedido.status, 201);
  const ganho = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id, quantidade: 2,
  });
  assert.equal(ganho.status, 200);
  assert.equal(ganho.json.pontosGanhos, 2);
  assert.equal(ganho.json.pontos, 2); // cliente começou com 0
  const resgate = await chamar('PUT', '/clientes/1/fidelidade/resgatar', { quantidade: 1 });
  assert.equal(resgate.status, 200);
  assert.equal(resgate.json.pontosResgatados, 1);
  assert.equal(resgate.json.pontos, 1);
});

test('15. ganhar pontos do mesmo pedido duas vezes devolve 409', async () => {
  const consentimento = await chamar('POST', '/clientes/1/fidelidade/consentimento', { aceito: true });
  assert.ok([201, 409].includes(consentimento.status));
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'APP', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  const primeira = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id, quantidade: 1,
  });
  assert.equal(primeira.status, 200);
  const segunda = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id, quantidade: 1,
  });
  assert.equal(segunda.status, 409);
  assert.equal(segunda.json.erro.codigo, 'CONFLITO');
});

test('16. resgatar mais pontos que o saldo devolve 409', async () => {
  const consentimento = await chamar('POST', '/clientes/1/fidelidade/consentimento', { aceito: true });
  assert.ok([201, 409].includes(consentimento.status));
  const r = await chamar('PUT', '/clientes/1/fidelidade/resgatar', { quantidade: 999 });
  assert.equal(r.status, 409);
  assert.equal(r.json.erro.codigo, 'CONFLITO');
});

test('17. criar unidade válida devolve 201', async () => {
  const r = await chamar('POST', '/unidades', { nome: 'Unidade Guará', localizacao: 'Guará, DF' });
  assert.equal(r.status, 201);
  assert.equal(r.json.nome, 'Unidade Guará');
});

test('18. criar feira e post devolve 201', async () => {
  const feira = await chamar('POST', '/feiras', {
    data: '2026-12-05', local: 'Feira do Guará', artesao_ids: [1],
  });
  assert.equal(feira.status, 201);
  assert.deepEqual(feira.json.artesao_ids, [1]);
  const post = await chamar('POST', '/posts', {
    feira_id: feira.json.id, produto_id: 1, texto: 'Bolo de milho fresquinho na feira!',
    hashtags: '#raizesdonordeste',
  });
  assert.equal(post.status, 201);
  assert.equal(post.json.texto, 'Bolo de milho fresquinho na feira!');
  assert.deepEqual(post.json.produto_ids, [1]);
  const pagamentos = await chamar('GET', '/pagamentos?page=1&limit=10');
  assert.equal(pagamentos.status, 200);
  assert.ok(pagamentos.json.total >= 2);
});

test('19. refresh troca os tokens e logout revoga o refresh atual', async () => {
  const login = await chamar('POST', '/auth/login', { email: 'admin@raizes.com.br', senha: 'admin123' }, false);
  assert.equal(login.status, 200);
  const anterior = { refreshToken: login.json.refreshToken };
  assert.ok(anterior.refreshToken);

  const renovacao = await chamar('POST', '/auth/refresh', anterior, false);
  assert.equal(renovacao.status, 200);
  assert.notEqual(renovacao.json.token, login.json.token);
  assert.ok(renovacao.json.refreshToken);
  assert.notEqual(renovacao.json.refreshToken, anterior.refreshToken);
  assert.deepEqual(renovacao.json.usuario, login.json.usuario);
  const produtos = await chamar('GET', '/produtos', null, renovacao.json.token);
  assert.equal(produtos.status, 200);

  const repeticao = await chamar('POST', '/auth/refresh', anterior, false);
  assert.equal(repeticao.status, 401);
  assert.equal(repeticao.json.erro.codigo, 'NAO_AUTORIZADO');

  const atual = { refreshToken: renovacao.json.refreshToken };
  const logout = await chamar('POST', '/auth/logout', atual, false);
  assert.equal(logout.status, 204);
  assert.equal(logout.json, null);
  const revogado = await chamar('POST', '/auth/refresh', atual, false);
  assert.equal(revogado.status, 401);
  assert.equal(revogado.json.erro.codigo, 'NAO_AUTORIZADO');
});

const dadosUsuario = (email, perfil) => ({ nome: 'Pessoa Teste', email, senha: 'teste123', perfil });

test('20. cadastro padrão cria CLIENTE que pode entrar e consultar a própria conta', async () => {
  const dados = dadosUsuario('novo-cliente@teste.com');
  const cadastro = await chamar('POST', '/usuarios', dados);
  assert.equal(cadastro.status, 201);
  const usuario = { id: cadastro.json.id, nome: dados.nome, email: dados.email, perfil: 'CLIENTE' };
  assert.deepEqual(cadastro.json, usuario);

  const login = await chamar('POST', '/auth/login', dados, false);
  assert.equal(login.status, 200);
  assert.deepEqual(login.json.usuario, { id: usuario.id, nome: usuario.nome, perfil: usuario.perfil });
  const consulta = await chamar('GET', '/usuarios/' + usuario.id, null, login.json.token);
  assert.equal(consulta.status, 200);
  assert.deepEqual(consulta.json, usuario);

  const outro = await chamar('GET', '/usuarios/1', null, login.json.token);
  assert.equal(outro.status, 403);
  assert.equal(outro.json.erro.codigo, 'PROIBIDO');
});

test('21. ADMIN cria ADMIN e GERENTE, mas GERENTE não cria perfil privilegiado', async () => {
  const admin = await chamar('POST', '/usuarios', dadosUsuario('novo-admin@teste.com', 'ADMIN'));
  assert.equal(admin.status, 201);
  assert.equal(admin.json.perfil, 'ADMIN');

  const dados = dadosUsuario('novo-gerente@teste.com', 'GERENTE');
  const gerente = await chamar('POST', '/usuarios', dados);
  assert.equal(gerente.status, 201);
  assert.equal(gerente.json.perfil, 'GERENTE');
  const login = await chamar('POST', '/auth/login', dados, false);
  assert.equal(login.status, 200);
  for (const perfil of ['ADMIN', 'GERENTE']) {
    const r = await chamar('POST', '/usuarios', dadosUsuario('tentativa@teste.com', perfil), login.json.token);
    assert.equal(r.status, 403);
    assert.equal(r.json.erro.codigo, 'PROIBIDO');
  }
});

test('22. cadastro com email inválido devolve 400', async () => {
  const r = await chamar('POST', '/usuarios', dadosUsuario('email-invalido'));
  assert.equal(r.status, 400);
  assert.equal(r.json.erro.codigo, 'VALIDACAO');
});

test('23. movimentar estoque de produto inexistente devolve 404', async () => {
  const r = await chamar('POST', '/produtos/9999/estoque', { tipo: 'ENTRADA', quantidade: 1 });
  assert.equal(r.status, 404);
  assert.equal(r.json.erro.codigo, 'NAO_ENCONTRADO');
});

test('24. atualizar status de pedido inexistente devolve 404', async () => {
  const r = await chamar('PUT', '/pedidos/9999/status', { status: 'PRONTO' });
  assert.equal(r.status, 404);
  assert.equal(r.json.erro.codigo, 'NAO_ENCONTRADO');
});

test('25. criar pedido com quantidade negativa devolve 400', async () => {
  const r = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'APP', itens: [{ produto_id: 1, quantidade: -1 }],
  });
  assert.equal(r.status, 400);
  assert.equal(r.json.erro.codigo, 'VALIDACAO');
});

test('26. unidades e cardápio paginam e mostram o estoque da unidade certa', async () => {
  const loja = await chamar('POST', '/unidades', { nome: 'Loja Recife' });
  const outra = await chamar('POST', '/unidades', { nome: 'Loja Olinda' });
  assert.equal(loja.status, 201);
  assert.equal(outra.status, 201);
  const unidade_id = loja.json.id;

  const lista = await chamar('GET', '/unidades?page=2&limit=1');
  assert.equal(lista.status, 200);
  assert.equal(lista.json.pagina, 2);
  assert.equal(lista.json.limite, 1);
  assert.equal(lista.json.dados.length, 1);

  const dados = { nome: 'Tapioca', preco: 10, unidade: 'porção', estoque: 3 };
  for (const id of [unidade_id, unidade_id, outra.json.id]) {
    const produto = await chamar('POST', '/produtos', { ...dados, unidade_id: id });
    assert.equal(produto.status, 201);
  }
  const cardapio = '/unidades/' + unidade_id + '/cardapio?page=2&limit=1';
  const pagina = await chamar('GET', cardapio);
  assert.equal(pagina.status, 200);
  assert.equal(pagina.json.total, 2);
  assert.equal(pagina.json.pagina, 2);
  assert.equal(pagina.json.dados.length, 1);
  const produto = pagina.json.dados[0];
  assert.equal(produto.unidade_id, unidade_id);
  assert.equal(produto.unidade, 'porção');
  assert.equal(produto.estoque, 3);

  const movimento = await chamar('POST', '/produtos/' + produto.id + '/estoque', { tipo: 'SAIDA', quantidade: 1 });
  assert.equal(movimento.status, 201);
  const atualizado = await chamar('GET', cardapio);
  assert.equal(atualizado.json.dados[0].estoque, 2);
  const cardapioOutra = await chamar('GET', '/unidades/' + outra.json.id + '/cardapio');
  assert.equal(cardapioOutra.status, 200);
  assert.equal(cardapioOutra.json.total, 1);
  assert.equal(cardapioOutra.json.dados[0].estoque, 3);
});

test('27. cardápio e criação de produto recusam unidade inexistente', async () => {
  const cardapio = await chamar('GET', '/unidades/9999/cardapio');
  assert.equal(cardapio.status, 404);
  assert.equal(cardapio.json.erro.codigo, 'NAO_ENCONTRADO');
  const produto = await chamar('POST', '/produtos', { nome: 'Tapioca', preco: 10, unidade_id: 9999 });
  assert.equal(produto.status, 404);
  assert.equal(produto.json.erro.codigo, 'NAO_ENCONTRADO');
});
