// Monta a aplicação Express. Exporta createApp para os testes usarem
// a mesma aplicação com outro banco (temporário) sem subir o servidor.
require('dotenv').config();
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { criarBanco } = require('./db/database');
const { criarServicoProdutos } = require('./services/produtosService');
const { criarServicoClientes } = require('./services/clientesService');
const { criarServicoPedidos } = require('./services/pedidosService');
const { criarServicoPagamentos } = require('./services/pagamentosService');
const { criarServicoArtesaos } = require('./services/artesaosService');
const { criarServicoFeiras } = require('./services/feirasService');
const { criarServicoPosts } = require('./services/postsService');
const { criarServicoUsuarios } = require('./services/usuariosService');
const { criarServicoUnidades } = require('./services/unidadesService');
const { criarServicoRelatorios } = require('./services/relatoriosService');
const { criarControladores } = require('./controllers/controllers');
const { criarServicoAuth } = require('./services/authService');
const { criarControladorAuth } = require('./controllers/authController');
const { criarRotaAuth } = require('./routes/auth');
const { criarRotas } = require('./routes/api');
const { tratarErro } = require('./utils/errors');
const { openapi } = require('./swagger');

function createApp(caminhoBanco) {
  const segredoJwt = process.env.JWT_SECRET;
  if (!segredoJwt?.trim()) {
    throw new Error('JWT_SECRET é obrigatório para iniciar a API.');
  }

  const db = criarBanco(caminhoBanco || process.env.DB_PATH || './data/raizes.db');
  const unidades = criarServicoUnidades(db);
  const clientes = criarServicoClientes(db);
  const servicos = {
    produtos: criarServicoProdutos(db, unidades),
    clientes,
    pedidos: criarServicoPedidos(db, clientes),
    pagamentos: criarServicoPagamentos(db),
    artesaos: criarServicoArtesaos(db),
    feiras: criarServicoFeiras(db),
    posts: criarServicoPosts(db),
    relatorios: criarServicoRelatorios(db),
    unidades,
    usuarios: criarServicoUsuarios(db),
  };
  const controladores = criarControladores(db, servicos);

  const app = express();
  app.use(express.json());

  app.get('/', (req, res) => res.json({ nome: 'Raízes do Nordeste - API TP1', status: 'ok', docs: '/docs' }));
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.get('/openapi.json', (req, res) => res.json(openapi));
  app.use('/auth', criarRotaAuth(criarControladorAuth(criarServicoAuth(db, segredoJwt))));
  app.use('/', criarRotas(controladores, segredoJwt));

  // Erro 404 para rota desconhecida, no mesmo formato padrão.
  app.use((req, res) => res.status(404).json({ erro: { codigo: 'NAO_ENCONTRADO', mensagem: 'Rota não encontrada.' } }));
  app.use(tratarErro);
  return { app, db };
}

module.exports = { createApp };
