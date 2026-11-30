// Testes da API, com o test runner do próprio Node (node --test).
// Rode com: npm test
// A suíte sobe o servidor numa porta livre, com um banco temporário.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');

const bancoTemp = path.join(os.tmpdir(), `raizes-teste-${Date.now()}.db`);
let servidor;
let base;
let token;
let banco;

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
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const { app, db } = createApp(bancoTemp);
  banco = db;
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
  banco.close();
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

test('6. criar pedido com estoque insuficiente devolve 409 sem gravar parcialmente', async () => {
  const estado = () => banco.prepare(`SELECT
    (SELECT COUNT(*) FROM pedidos) AS pedidos,
    (SELECT COUNT(*) FROM pedido_itens) AS itens,
    (SELECT estoque FROM produtos WHERE id = 1) AS estoque`).get();
  const antes = estado();
  const r = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'BALCAO', itens: [{ produto_id: 1, quantidade: 6 }, { produto_id: 1, quantidade: 5 }],
  });
  assert.equal(r.status, 409);
  assert.deepEqual(estado(), antes);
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
  for (const status of ['PREPARANDO', 'PRONTO', 'ENTREGUE']) {
    const bloqueado = await chamar('PUT', `/pedidos/${pedido.json.id}/status`, { status });
    assert.equal(bloqueado.status, 409);
    assert.equal(bloqueado.json.erro.codigo, 'CONFLITO');
  }
  assert.equal(banco.prepare('SELECT status FROM pedidos WHERE id = ?').get(pedido.json.id).status, 'CRIADO');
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
  const repetido = await chamar('POST', '/pagamentos', {
    pedido_id: pedido.json.id, metodo: 'DINHEIRO', valor_pago: 30,
  });
  assert.equal(repetido.status, 409);
  assert.equal(repetido.json.erro.codigo, 'CONFLITO');
  const aprovados = banco.prepare("SELECT id FROM pagamentos WHERE pedido_id = ? AND status = 'APROVADO'")
    .all(pedido.json.id);
  assert.equal(aprovados.length, 1);
  assert.equal(aprovados[0].id, r.json.id);
});

test('10. atualizar status do pedido devolve 200', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  assert.equal(pedido.status, 201);
  const rota = `/pedidos/${pedido.json.id}/status`;
  assert.equal((await chamar('PUT', rota, { status: 'PREPARANDO' })).status, 409);
  assert.equal((await chamar('POST', '/pagamentos', {
    pedido_id: pedido.json.id, metodo: 'DINHEIRO', valor_pago: pedido.json.total,
  })).status, 201);
  for (const status of ['PREPARANDO', 'PRONTO']) {
    const r = await chamar('PUT', rota, { status });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, status);
  }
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
  assert.equal(consentimento.status, 201);
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'TOTEM', itens: [{ produto_id: 1, quantidade: 1 }, { produto_id: 2, quantidade: 1 }],
  });
  assert.equal(pedido.status, 201);
  const ganho = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id, quantidade: 999,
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
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'APP', itens: [{ produto_id: 1, quantidade: 1 }],
  });
  const primeira = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id,
  });
  assert.equal(primeira.status, 200);
  const segunda = await chamar('PUT', '/clientes/1/fidelidade/ganhar', {
    pedido_id: pedido.json.id,
  });
  assert.equal(segunda.status, 409);
  assert.equal(segunda.json.erro.codigo, 'CONFLITO');
});

test('16. resgatar mais pontos que o saldo devolve 409', async () => {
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

test('28. consulta de consentimento retorna finalidade e estado inicial', async () => {
  const cliente = await chamar('POST', '/clientes', { nome: 'Sem consentimento', telefone: '81999999999' });
  assert.equal(cliente.status, 201);
  const rota = `/clientes/${cliente.json.id}/fidelidade/consentimento`;
  const consulta = await chamar('GET', rota);
  assert.equal(consulta.status, 200);
  assert.deepEqual(consulta.json, {
    cliente_id: cliente.json.id,
    finalidade: 'Acumular e resgatar pontos no programa de fidelidade.',
    concedido_em: null,
    revogado_em: null,
    ativo: false,
  });
  assert.equal((await chamar('GET', rota, null, false)).status, 401);
  assert.equal((await chamar('GET', '/clientes/99999/fidelidade/consentimento')).status, 404);
});

test('29. concessão de consentimento exige aceitação explícita e impede duplicatas', async () => {
  const cliente = await chamar('POST', '/clientes', { nome: 'Cliente LGPD', telefone: '81999999998' });
  assert.equal(cliente.status, 201);
  const rota = `/clientes/${cliente.json.id}/fidelidade/consentimento`;
  const invalido = await chamar('POST', rota, { aceito: false });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.json.erro.codigo, 'VALIDACAO');
  const registro = await chamar('POST', rota, { aceito: true });
  assert.equal(registro.status, 201);
  assert.equal(registro.json.ativo, true);
  assert.match(registro.json.concedido_em, /^\d{4}-\d\d-\d\d /);
  assert.equal(registro.json.revogado_em, null);
  assert.equal((await chamar('POST', rota, { aceito: true })).status, 409);
  assert.deepEqual((await chamar('GET', rota)).json, registro.json);
});

test('30. revogação é idempotente e bloqueia ganho e resgate até nova concessão', async () => {
  const rota = '/clientes/1/fidelidade';
  const saldo = (await chamar('GET', rota)).json.pontos;
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    assert.equal((await chamar('DELETE', rota + '/consentimento')).status, 204);
  }
  const consulta = await chamar('GET', rota + '/consentimento');
  assert.equal(consulta.status, 200);
  assert.equal(consulta.json.ativo, false);
  assert.ok(consulta.json.concedido_em);
  assert.ok(consulta.json.revogado_em);
  for (const [operacao, corpo] of [
    ['ganhar', { pedido_id: 1 }],
    ['resgatar', { quantidade: 1 }],
  ]) {
    const bloqueado = await chamar('PUT', rota + '/' + operacao, corpo);
    assert.equal(bloqueado.status, 403);
    assert.equal(bloqueado.json.erro.codigo, 'PROIBIDO');
    assert.match(bloqueado.json.erro.mensagem, /consentimento ativo/);
  }
  assert.equal((await chamar('GET', rota)).json.pontos, saldo);
  const reativado = await chamar('POST', rota + '/consentimento', { aceito: true });
  assert.equal(reativado.status, 201);
  assert.equal(reativado.json.ativo, true);
  const historico = banco.prepare('SELECT revogado_em FROM fidelidade_consentimentos WHERE cliente_id = 1 ORDER BY id').all();
  assert.deepEqual(historico.map(({ revogado_em }) => Boolean(revogado_em)), [true, false]);
});

test('31. cliente autenticado só pode gerenciar o próprio consentimento', async () => {
  const email = 'titular-lgpd@teste.com';
  const senha = '12345678';
  assert.equal((await chamar('POST', '/usuarios', { nome: 'Titular', email, senha })).status, 201);
  const cliente = await chamar('POST', '/clientes', { nome: 'Titular', email });
  assert.equal(cliente.status, 201);
  const sessao = await chamar('POST', '/auth/login', { email, senha }, false);
  assert.equal(sessao.status, 200);
  const tokenCliente = sessao.json.token;
  const propria = `/clientes/${cliente.json.id}/fidelidade/consentimento`;
  assert.equal((await chamar('POST', propria, { aceito: true }, tokenCliente)).status, 201);
  assert.equal((await chamar('GET', propria, null, tokenCliente)).status, 200);
  for (const metodo of ['GET', 'POST', 'DELETE']) {
    const corpo = metodo === 'POST' ? { aceito: true } : null;
    assert.equal((await chamar(metodo, '/clientes/1/fidelidade/consentimento', corpo, tokenCliente)).status, 403);
  }
  const fidelidade = propria.replace('/consentimento', '');
  assert.equal((await chamar('GET', fidelidade, null, tokenCliente)).status, 200);
  for (const rota of ['/clientes', '/pedidos', '/pagamentos']) {
    assert.equal((await chamar('GET', rota, null, tokenCliente)).status, 403);
  }
  for (const [metodo, sufixo, corpo] of [
    ['GET', '', null],
    ['PUT', '/ganhar', { pedido_id: 1 }],
    ['PUT', '/resgatar', { quantidade: 1 }],
  ]) {
    const resposta = await chamar(metodo, '/clientes/1/fidelidade' + sufixo, corpo, tokenCliente);
    assert.equal(resposta.status, 403);
    assert.equal(resposta.json.erro.codigo, 'PROIBIDO');
  }
  assert.equal((await chamar('PUT', fidelidade + '/ganhar', { pedido_id: 1 }, tokenCliente)).status, 400);
  assert.equal((await chamar('PUT', fidelidade + '/resgatar', { quantidade: 1 }, tokenCliente)).status, 409);
  assert.equal((await chamar('DELETE', propria, null, tokenCliente)).status, 204);
});

test('32. cancelamento registra ator e transição uma vez, inclusive após reenvio', async () => {
  const estoques = () => banco.prepare('SELECT estoque FROM produtos WHERE id IN (1, 2) ORDER BY id').all();
  const antes = estoques();
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 1, quantidade: 1 }, { produto_id: 2, quantidade: 2 }],
  });
  assert.equal(pedido.status, 201);
  assert.deepEqual(estoques().map(({ estoque }, i) => antes[i].estoque - estoque), [1, 2]);
  const id = pedido.json.id;
  const rota = `/pedidos/${id}/status`;
  assert.equal((await chamar('PUT', rota, { status: 'INVALIDO' })).status, 400);
  assert.equal((await chamar('PUT', rota, { status: 'CANCELADO' }, false)).status, 401);
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    const cancelamento = await chamar('PUT', rota, { status: 'CANCELADO' });
    assert.equal(cancelamento.status, 200);
    assert.equal(cancelamento.json.status, 'CANCELADO');
  }
  assert.deepEqual(estoques(), antes);
  assert.equal((await chamar('PUT', rota, { status: 'CRIADO' })).status, 409);
  const registros = banco.prepare("SELECT * FROM auditoria WHERE acao = 'CANCELAR_PEDIDO'").all();
  assert.equal(registros.length, 1);
  assert.equal(registros[0].usuario_id, 1);
  assert.ok(registros[0].criado_em);
  assert.deepEqual(JSON.parse(registros[0].dados), {
    pedido_id: id, status_anterior: 'CRIADO', status: 'CANCELADO',
  });
});

test('33. auditoria de login e pontos guarda somente o contexto esperado', () => {
  const acessos = banco.prepare("SELECT * FROM auditoria WHERE acao = 'LOGIN' ORDER BY id LIMIT 2").all();
  assert.deepEqual(acessos.map((registro) => ({
    usuario_id: registro.usuario_id, dados: JSON.parse(registro.dados),
  })), [
    { usuario_id: 1, dados: { resultado: 'APROVADO' } },
    { usuario_id: 1, dados: { resultado: 'RECUSADO' } },
  ]);
  const ajustes = banco.prepare("SELECT * FROM auditoria WHERE acao LIKE 'FIDELIDADE_%' ORDER BY id").all();
  assert.equal(ajustes.length, 3);
  assert.deepEqual(ajustes.map((registro) => {
    const { pedido_id, ...dados } = JSON.parse(registro.dados);
    assert.equal(Boolean(pedido_id), registro.acao === 'FIDELIDADE_GANHAR');
    assert.ok(registro.criado_em);
    return { acao: registro.acao, usuario_id: registro.usuario_id, ...dados };
  }), [
    { acao: 'FIDELIDADE_GANHAR', usuario_id: 1, cliente_id: 1, pontos: 2, saldo_apos: 2 },
    { acao: 'FIDELIDADE_RESGATAR', usuario_id: 1, cliente_id: 1, pontos: 1, saldo_apos: 1 },
    { acao: 'FIDELIDADE_GANHAR', usuario_id: 1, cliente_id: 1, pontos: 1, saldo_apos: 2 },
  ]);
});

const caminhosRelatorios = [
  '/relatorios/vendas-por-unidade',
  '/relatorios/vendas-por-regiao',
  '/relatorios/produtos-mais-consumidos',
];
let unidadesRelatorio;
let produtosRelatorio;

async function prepararVendas() {
  const localizacao = 'Recife, PE';
  unidadesRelatorio = [];
  for (const nome of ['Recife Centro', 'Recife Bairro']) {
    const unidade = await chamar('POST', '/unidades', { nome, localizacao });
    assert.equal(unidade.status, 201);
    unidadesRelatorio.push(unidade.json);
  }
  produtosRelatorio = [];
  for (const produto of [
    { nome: 'Queijo', preco: 10, unidade_id: unidadesRelatorio[0].id },
    { nome: 'Bolo de rolo', preco: 7.5, unidade_id: unidadesRelatorio[1].id },
    { nome: 'Rapadura', preco: 4 },
  ]) {
    const criado = await chamar('POST', '/produtos', { ...produto, estoque: 50 });
    assert.equal(criado.status, 201);
    produtosRelatorio.push(criado.json);
  }
  const [queijo, bolo, rapadura] = produtosRelatorio;
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [
      { produto_id: queijo.id, quantidade: 2 },
      { produto_id: queijo.id, quantidade: 1 },
      { produto_id: bolo.id, quantidade: 4 },
      { produto_id: rapadura.id, quantidade: 1 },
    ],
  });
  assert.equal(pedido.status, 201);
  assert.equal((await chamar('POST', '/pagamentos', {
    pedido_id: pedido.json.id, metodo: 'DINHEIRO', valor_pago: pedido.json.total,
  })).status, 201);
  assert.equal((await chamar('PUT', `/pedidos/${pedido.json.id}/status`, { status: 'ENTREGUE' })).status, 200);
  const cancelado = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: queijo.id, quantidade: 8 }],
  });
  assert.equal(cancelado.status, 201);
  assert.equal((await chamar('PUT', `/pedidos/${cancelado.json.id}/status`, { status: 'CANCELADO' })).status, 200);
  // O preço atual é diferente do valor que foi registrado no item do pedido.
  banco.prepare('UPDATE produtos SET preco = 99 WHERE id = ?').run(queijo.id);
}

test('34. vendas por unidade paginam por grupo e usam o preço registrado no pedido', async () => {
  await prepararVendas();
  const resposta = await chamar('GET', caminhosRelatorios[0] + '?page=2&limit=1');
  assert.equal(resposta.status, 200);
  assert.deepEqual(resposta.json, {
    dados: [{
      unidade_id: unidadesRelatorio[1].id, unidade: 'Recife Bairro',
      pedidos: 1, quantidade: 4, valor_total: 30,
    }],
    pagina: 2, limite: 1, total: 3, totalPaginas: 3,
  });
  const vazia = await chamar('GET', caminhosRelatorios[0] + '?page=4&limit=1');
  assert.equal(vazia.status, 200);
  assert.deepEqual(vazia.json.dados, []);
  assert.equal(vazia.json.total, 3);
});

test('35. vendas por região agregam unidades e contam cada pedido uma vez no grupo', async () => {
  const resposta = await chamar('GET', caminhosRelatorios[1]);
  assert.equal(resposta.status, 200);
  assert.equal(resposta.json.total, 2);
  assert.deepEqual(resposta.json.dados, [
    { regiao: 'Recife, PE', pedidos: 1, quantidade: 7, valor_total: 60 },
    { regiao: null, pedidos: 1, quantidade: 1, valor_total: 4 },
  ]);
});

test('36. produtos mais consumidos ordenam a quantidade entregue e excluem cancelados', async () => {
  const resposta = await chamar('GET', caminhosRelatorios[2]);
  assert.equal(resposta.status, 200);
  assert.deepEqual(resposta.json.dados, [1, 0, 2].map((indice, posicao) => ({
    produto_id: produtosRelatorio[indice].id, produto: produtosRelatorio[indice].nome,
    quantidade: [4, 3, 1][posicao],
  })));
});

test('37. os três relatórios exigem autenticação e perfil de gestão', async () => {
  const sessao = await chamar('POST', '/auth/login', {
    email: 'titular-lgpd@teste.com', senha: '12345678',
  }, false);
  assert.equal(sessao.status, 200);
  for (const rota of caminhosRelatorios) {
    const semToken = await chamar('GET', rota, null, false);
    assert.equal(semToken.status, 401);
    assert.equal(semToken.json.erro.codigo, 'NAO_AUTORIZADO');
    const proibido = await chamar('GET', rota, null, sessao.json.token);
    assert.equal(proibido.status, 403);
    assert.equal(proibido.json.erro.codigo, 'PROIBIDO');
  }
});

async function cadastrarTitular(sufixo) {
  const email = `titular-${sufixo}@teste.com`;
  const senha = '12345678';
  const nome = 'Titular de teste';
  const conta = await chamar('POST', '/usuarios', { nome, email, senha });
  assert.equal(conta.status, 201);
  const cadastro = await chamar('POST', '/clientes', {
    nome, email, telefone: '81999999901', cpf: '00000000000',
  });
  assert.equal(cadastro.status, 201);
  const sessao = await chamar('POST', '/auth/login', { email, senha }, false);
  assert.equal(sessao.status, 200);
  return { cliente: cadastro.json, usuarioId: conta.json.id, token: sessao.json.token };
}

test('38. cliente cria e altera pedidos próprios e recebe 403 nos de terceiros', async () => {
  const titular = await cadastrarTitular('pedidos');
  const itens = [{ produto_id: 2, quantidade: 1 }];
  const negado = await chamar('POST', '/pedidos', { cliente_id: 1, canalPedido: 'WEB', itens }, titular.token);
  assert.equal(negado.status, 403);
  assert.equal(negado.json.erro.codigo, 'PROIBIDO');
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: titular.cliente.id, canalPedido: 'WEB', itens,
  }, titular.token);
  assert.equal(pedido.status, 201);
  assert.equal(pedido.json.cliente_id, titular.cliente.id);

  const alheio = await chamar('PUT', '/pedidos/1/status', { status: 'CANCELADO' }, titular.token);
  assert.equal(alheio.status, 403);
  assert.equal(alheio.json.erro.codigo, 'PROIBIDO');
  assert.equal(banco.prepare('SELECT status FROM pedidos WHERE id = 1').get().status, 'CRIADO');
  const cancelado = await chamar('PUT', `/pedidos/${pedido.json.id}/status`, { status: 'CANCELADO' }, titular.token);
  assert.equal(cancelado.status, 200);
  assert.equal(cancelado.json.status, 'CANCELADO');
});

test('39. quantidades textuais e fracionárias retornam 400 e preservam o estoque e os pontos', async () => {
  const estoque = () => banco.prepare('SELECT estoque FROM produtos WHERE id = 2').get().estoque;
  const saldo = () => banco.prepare('SELECT pontos FROM clientes WHERE id = 1').get().pontos;
  const estoqueAntes = estoque();
  const saldoAntes = saldo();
  for (const quantidade of ['abc', '2', 1.5]) {
    for (const [metodo, rota, corpo] of [
      ['POST', '/pedidos', { cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 2, quantidade }] }],
      ['POST', '/produtos/2/estoque', { tipo: 'SAIDA', quantidade }],
      ['POST', '/produtos', { nome: 'Estoque inválido', preco: 1, estoque: quantidade }],
      ['PUT', '/clientes/1/fidelidade/resgatar', { quantidade }],
    ]) {
      const resultado = await chamar(metodo, rota, corpo);
      assert.equal(resultado.status, 400, rota + ' com ' + JSON.stringify(quantidade));
      assert.equal(resultado.json.erro.codigo, 'VALIDACAO');
    }
  }
  assert.equal(estoque(), estoqueAntes);
  assert(Number.isInteger(estoque()));
  assert.equal(saldo(), saldoAntes);
});

test('40. pedido cancelado recusa pagamento e operações de pontos vinculadas', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 2, quantidade: 1 }],
  });
  assert.equal(pedido.status, 201);
  const pedido_id = pedido.json.id;
  assert.equal((await chamar('PUT', `/pedidos/${pedido_id}/status`, { status: 'CANCELADO' })).status, 200);
  const saldoAntes = banco.prepare('SELECT pontos FROM clientes WHERE id = 1').get().pontos;
  for (const [metodo, rota, corpo] of [
    ['POST', '/pagamentos', { pedido_id, metodo: 'DINHEIRO', valor_pago: pedido.json.total }],
    ['POST', '/pagamentos', { pedido_id, metodo: 'CARTAO', valor_pago: pedido.json.total, simularRecusa: true }],
    ['PUT', '/clientes/1/fidelidade/ganhar', { pedido_id }],
    ['PUT', '/clientes/1/fidelidade/resgatar', { pedido_id, quantidade: 1 }],
  ]) {
    const negado = await chamar(metodo, rota, corpo);
    assert.equal(negado.status, 409, rota);
    assert.match(negado.json.erro.mensagem, /cancelado/i);
  }
  assert.equal(banco.prepare('SELECT COUNT(*) AS total FROM pagamentos WHERE pedido_id = ?').get(pedido_id).total, 0);
  assert.equal(banco.prepare('SELECT pontos FROM clientes WHERE id = 1').get().pontos, saldoAntes);
});

test('41. três unidades de um mesmo produto geram três pontos', async () => {
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: 1, canalPedido: 'WEB', itens: [{ produto_id: 2, quantidade: 3 }],
  });
  assert.equal(pedido.status, 201);
  const rota = '/clientes/1/fidelidade';
  const ganho = await chamar('PUT', rota + '/ganhar', { pedido_id: pedido.json.id });
  assert.equal(ganho.status, 200);
  assert.equal(ganho.json.pontosGanhos, 3);
  const resgate = await chamar('PUT', rota + '/resgatar', { pedido_id: pedido.json.id, quantidade: 1 });
  assert.equal(resgate.status, 200);
});

test('42. titular anonimiza o próprio cadastro e preserva o pedido com auditoria sem dados pessoais', async () => {
  const titular = await cadastrarTitular('anonimizar');
  const clienteId = titular.cliente.id;
  const rota = `/clientes/${clienteId}/anonimizar`;
  const pedido = await chamar('POST', '/pedidos', {
    cliente_id: clienteId, canalPedido: 'WEB', itens: [{ produto_id: 2, quantidade: 1 }],
  }, titular.token);
  assert.equal(pedido.status, 201);
  assert.equal((await chamar('POST', rota, null, false)).status, 401);
  assert.equal((await chamar('POST', '/clientes/1/anonimizar', null, titular.token)).status, 403);
  const resposta = await chamar('POST', rota, null, titular.token);
  assert.equal(resposta.status, 200);
  assert.deepEqual(resposta.json, { mensagem: 'Cadastro anonimizado.' });
  assert.equal((await chamar('POST', rota)).status, 200);
  const dados = banco.prepare('SELECT nome, email, telefone, cpf FROM clientes WHERE id = ?').get(clienteId);
  assert.deepEqual({ ...dados }, { nome: 'Cliente anonimizado', email: null, telefone: null, cpf: null });
  assert.equal(banco.prepare('SELECT cliente_id FROM pedidos WHERE id = ?').get(pedido.json.id).cliente_id, clienteId);
  const registros = banco.prepare("SELECT * FROM auditoria WHERE acao = 'ANONIMIZAR_CLIENTE'").all();
  assert.equal(registros.length, 1);
  assert.equal(registros[0].usuario_id, titular.usuarioId);
  assert.ok(registros[0].criado_em);
  assert.deepEqual(JSON.parse(registros[0].dados), { cliente_id: clienteId });
});

test('43. Swagger documenta as duas operações de artesãos pelo caminho sem acento', async () => {
  const resposta = await chamar('GET', '/openapi.json', null, false);
  assert.equal(resposta.status, 200);
  assert.ok(resposta.json.paths['/artesaos'].get);
  assert.ok(resposta.json.paths['/artesaos'].post);
  assert.equal(resposta.json.paths['/artesãos'], undefined);
});
