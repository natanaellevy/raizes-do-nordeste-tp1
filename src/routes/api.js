// Rotas: só dizem qual verbo e endereço chamam qual controlador.
// Criar produto e mexer no estoque exigem ADMIN ou GERENTE.
const express = require('express');
const { criarAutenticacao, exigirPerfil } = require('../middleware/auth');

function criarRotas(controladores, segredoJwt) {
  const router = express.Router();
  router.use(criarAutenticacao(segredoJwt));
  const exigirGestao = exigirPerfil('ADMIN', 'GERENTE');

  // Usuários
  router.post('/usuarios', controladores.usuarios.criar);
  router.get('/usuarios/:id', controladores.usuarios.buscarPorId);

  // Produtos
  router.get('/produtos', controladores.produtos.listar);
  router.post('/produtos', exigirPerfil('ADMIN', 'GERENTE'), controladores.produtos.criar);
  router.post('/produtos/:id/estoque', exigirPerfil('ADMIN', 'GERENTE'), controladores.produtos.movimentarEstoque);

  // Clientes e fidelidade
  router.get('/clientes', exigirGestao, controladores.clientes.listar);
  router.post('/clientes', controladores.clientes.criar);
  router.post('/clientes/:id/anonimizar', controladores.clientes.anonimizar);
  router.get('/clientes/:id/fidelidade', controladores.clientes.fidelidade);
  router.get('/clientes/:id/fidelidade/consentimento', controladores.clientes.consentimento);
  router.post('/clientes/:id/fidelidade/consentimento', controladores.clientes.registrarConsentimento);
  router.delete('/clientes/:id/fidelidade/consentimento', controladores.clientes.revogarConsentimento);
  router.put('/clientes/:id/fidelidade/ganhar', controladores.clientes.ganhar);
  router.put('/clientes/:id/fidelidade/resgatar', controladores.clientes.resgatar);

  // Artesãos. A rota da tabela é /artesãos, mas o Express 4 compara o
  // caminho codificado (%C3%A3) com o padrão e nunca casa o acento, por
  // isso o mesmo controlador também responde em /artesaos (sem acento),
  // que é o endereço que os clientes HTTP realmente alcançam.
  router.get('/artesãos', controladores.artesaos.listar);
  router.post('/artesãos', exigirPerfil('ADMIN', 'GERENTE'), controladores.artesaos.criar);
  router.get('/artesaos', controladores.artesaos.listar);
  router.post('/artesaos', exigirPerfil('ADMIN', 'GERENTE'), controladores.artesaos.criar);

  // Unidades
  router.get('/unidades', controladores.unidades.listar);
  router.get('/unidades/:id/cardapio', controladores.unidades.cardapio);
  router.post('/unidades', exigirPerfil('ADMIN', 'GERENTE'), controladores.unidades.criar);

  // Feiras e posts
  router.post('/feiras', exigirPerfil('ADMIN', 'GERENTE'), controladores.feiras.criar);
  router.post('/posts', exigirPerfil('ADMIN', 'GERENTE'), controladores.posts.criar);

  // Pedidos
  router.get('/pedidos', exigirGestao, controladores.pedidos.listar);
  router.post('/pedidos', controladores.pedidos.criar);
  router.put('/pedidos/:id/status', controladores.pedidos.atualizarStatus);

  // Pagamentos (mock)
  router.get('/pagamentos', exigirGestao, controladores.pagamentos.listar);
  router.post('/pagamentos', controladores.pagamentos.criar);

  // Relatórios de gestão
  router.get('/relatorios/vendas-por-unidade', exigirGestao, controladores.relatorios.vendasPorUnidade);
  router.get('/relatorios/vendas-por-regiao', exigirGestao, controladores.relatorios.vendasPorRegiao);
  router.get('/relatorios/produtos-mais-consumidos', exigirGestao, controladores.relatorios.produtosMaisConsumidos);

  return router;
}

module.exports = { criarRotas };
