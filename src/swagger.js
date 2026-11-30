// OpenAPI / Swagger: documenta os endpoints que existem de verdade no MVP.
// Se um endpoint não está aqui, ele não foi implementado.
const erro = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } },
});
const parametroId = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } };
const parametrosPaginacao = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
];
const respostaLista = (description, item) => ({
  description,
  content: { 'application/json': { schema: {
    type: 'object',
    properties: {
      dados: { type: 'array', items: { $ref: '#/components/schemas/' + item } },
      pagina: { type: 'integer' }, limite: { type: 'integer' },
      total: { type: 'integer' }, totalPaginas: { type: 'integer' },
    },
  } } },
});
const perfilUsuario = { type: 'string', enum: ['CLIENTE', 'GERENTE', 'ADMIN'] };
const respostaUsuario = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Usuario' } } },
});
const corpoRefresh = {
  required: true,
  content: { 'application/json': { schema: {
    type: 'object',
    required: ['refreshToken'],
    properties: { refreshToken: { type: 'string' } },
  } } },
};
const respostaSessao = {
  description: 'JWT de acesso (8 horas), refresh token (7 dias) e usuário.',
  content: { 'application/json': { schema: {
    type: 'object',
    properties: {
      token: { type: 'string' },
      refreshToken: { type: 'string' },
      usuario: { type: 'object', properties: {
        id: { type: 'integer' }, nome: { type: 'string' }, perfil: { type: 'string' },
      } },
    },
  } } },
};

const respostaConsentimento = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Consentimento' } } },
});
const errosConsentimento = {
  401: erro('Token inválido ou ausente.'),
  403: erro('Usuário sem acesso ao cadastro.'),
  404: erro('Cliente não encontrado.'),
};

const metricasVenda = {
  pedidos: { type: 'integer', description: 'Pedidos distintos no grupo.' },
  quantidade: { type: 'integer' },
  valor_total: { type: 'number', description: 'Soma do preço registrado em cada item multiplicado pela quantidade.' },
};
const relatorio = (summary, esquema, descricao) => ({
  get: {
    summary,
    description: descricao + ' Requer ADMIN ou GERENTE e considera apenas pedidos entregues.',
    parameters: parametrosPaginacao,
    responses: {
      200: respostaLista('Relatório paginado.', esquema),
      401: erro('Token inválido ou ausente.'),
      403: erro('Seu perfil não pode fazer isso.'),
    },
  },
});

const openapi = {
  openapi: '3.0.0',
  info: {
    title: 'Raízes do Nordeste - API TP1',
    version: '1.0.0',
    description: 'API REST do Trabalho Prático 1 - Projeto Desenvolvimento Back-End (MVP). Pagamento é simulado (mock).',
  },
  servers: [{ url: 'http://localhost:3000' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Erro: {
        type: 'object',
        properties: {
          erro: {
            type: 'object',
            properties: {
              codigo: { type: 'string', example: 'VALIDACAO' },
              mensagem: { type: 'string', example: 'nome é obrigatório.' },
            },
          },
        },
      },
      VendasPorUnidade: {
        type: 'object',
        properties: {
          unidade_id: { type: 'integer', nullable: true },
          unidade: { type: 'string', nullable: true },
          ...metricasVenda,
        },
      },
      VendasPorRegiao: {
        type: 'object',
        properties: { regiao: { type: 'string', nullable: true }, ...metricasVenda },
      },
      ProdutoConsumido: {
        type: 'object',
        properties: {
          produto_id: { type: 'integer' }, produto: { type: 'string' }, quantidade: { type: 'integer' },
        },
      },
      Consentimento: {
        type: 'object',
        properties: {
          cliente_id: { type: 'integer' },
          finalidade: { type: 'string' },
          concedido_em: { type: 'string', nullable: true, description: 'Data e hora em UTC.' },
          revogado_em: { type: 'string', nullable: true, description: 'Data e hora em UTC.' },
          ativo: { type: 'boolean' },
        },
      },
      Usuario: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nome: { type: 'string' }, email: { type: 'string', format: 'email' },
          perfil: perfilUsuario,
        },
      },
      Produto: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nome: { type: 'string' }, descricao: { type: 'string' },
          preco: { type: 'number' }, unidade: { type: 'string' }, artesao: { type: 'string' },
          unidade_id: { type: 'integer', minimum: 1, nullable: true, description: 'Loja que mantém o estoque deste produto.' },
          estoque: { type: 'integer' },
        },
      },
      Cliente: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nome: { type: 'string' }, email: { type: 'string' },
          telefone: { type: 'string' }, cpf: { type: 'string' }, pontos: { type: 'integer' },
        },
      },
      Pedido: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, cliente_id: { type: 'integer' },
          canalPedido: { type: 'string', enum: ['APP', 'TOTEM', 'BALCAO', 'PICKUP', 'WEB'] },
          status: { type: 'string', enum: ['CRIADO', 'PREPARANDO', 'PRONTO', 'ENTREGUE', 'CANCELADO'] },
          total: { type: 'number' },
          itens: { type: 'array', items: { type: 'object' } },
        },
      },
      Pagamento: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, pedido_id: { type: 'integer' }, metodo: { type: 'string' },
          valor_pago: { type: 'number' }, total: { type: 'number' }, troco: { type: 'number' },
          status: { type: 'string', enum: ['APROVADO', 'NEGADO'] },
        },
      },
      Artesao: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nome: { type: 'string' }, email: { type: 'string' },
          telefone: { type: 'string' }, cpf: { type: 'string' }, funcao: { type: 'string' },
        },
      },
      Unidade: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nome: { type: 'string' }, localizacao: { type: 'string' },
        },
      },
      Feira: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, data: { type: 'string' }, local: { type: 'string' },
          artesao_ids: { type: 'array', items: { type: 'integer' } },
        },
      },
      Post: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, feira_id: { type: 'integer' },
          produto_ids: { type: 'array', items: { type: 'integer' } },
          texto: { type: 'string' }, imagem: { type: 'string' }, video: { type: 'string' },
          audio: { type: 'string' }, gif: { type: 'string' }, hashtags: { type: 'string' },
          collab: { type: 'string' }, mencoes: { type: 'string' },
        },
      },
      Fidelidade: {
        type: 'object',
        properties: {
          clienteId: { type: 'integer' }, pedidoId: { type: 'integer' },
          pontosGanhos: { type: 'integer' }, pontosResgatados: { type: 'integer' },
          pontos: { type: 'integer' },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/login': {
      post: {
        summary: 'Login, devolve o token JWT',
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { email: { type: 'string' }, senha: { type: 'string' } }, required: ['email', 'senha'] } } } },
        responses: { 200: respostaSessao, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 401: { description: 'E-mail ou senha inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } },
      },
    },
    '/auth/refresh': {
      post: {
        summary: 'Renova o JWT e substitui o refresh token',
        security: [],
        requestBody: corpoRefresh,
        responses: {
          200: respostaSessao,
          400: erro('Refresh token ausente.'),
          401: erro('Refresh token inválido, expirado ou revogado.'),
        },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Revoga o refresh token da sessão',
        description: 'O JWT de acesso continua válido até expirar.',
        security: [],
        requestBody: corpoRefresh,
        responses: {
          204: { description: 'Sessão encerrada.' },
          400: erro('Refresh token ausente.'),
          401: erro('Refresh token inválido, expirado ou revogado.'),
        },
      },
    },
    '/usuarios': {
      post: {
        summary: 'Cria usuário; apenas ADMIN cria ADMIN ou GERENTE',
        requestBody: { required: true, content: { 'application/json': { schema: {
          type: 'object',
          required: ['nome', 'email', 'senha'],
          properties: {
            nome: { type: 'string' }, email: { type: 'string', format: 'email' },
            senha: { type: 'string', format: 'password', description: 'Até 72 bytes em UTF-8.' },
            perfil: { ...perfilUsuario, default: 'CLIENTE' },
          },
        } } } },
        responses: {
          201: respostaUsuario('Usuário criado.'),
          400: erro('Dados inválidos.'), 401: erro('Token inválido ou ausente.'),
          403: erro('Perfil sem permissão.'), 409: erro('E-mail já cadastrado.'),
        },
      },
    },
    '/usuarios/{id}': {
      get: {
        summary: 'Consulta o próprio usuário ou qualquer usuário, se ADMIN',
        parameters: [parametroId],
        responses: {
          200: respostaUsuario('Usuário encontrado.'),
          400: erro('ID inválido.'), 401: erro('Token inválido ou ausente.'),
          403: erro('Perfil sem permissão.'), 404: erro('Usuário não encontrado.'),
        },
      },
    },
    '/produtos': {
      get: { summary: 'Lista produtos, com paginação ?page=1&limit=10', responses: { 200: { description: 'Lista paginada.' }, 401: { description: 'Sem token.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
      post: { summary: 'Cria produto (ADMIN ou GERENTE)', description: 'unidade_id vincula a loja; unidade preserva o texto de medida de venda.', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Produto' } } } }, responses: { 201: { description: 'Produto criado.' }, 404: erro('Unidade não encontrada.'), 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 403: { description: 'Perfil sem permissão.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/produtos/{id}/estoque': {
      post: { summary: 'Movimenta estoque (ENTRADA ou SAIDA)', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { tipo: { type: 'string', enum: ['ENTRADA', 'SAIDA'] }, quantidade: { type: 'integer' } }, required: ['tipo', 'quantidade'] } } } }, responses: { 201: { description: 'Movimentação registrada, com saldo.' }, 409: { description: 'Estoque insuficiente.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/clientes': {
      get: { summary: 'Lista clientes, com paginação', responses: { 200: { description: 'Lista paginada.' }, 403: erro('Requer ADMIN ou GERENTE.') } },
      post: { summary: 'Cria cliente (CPF opcional)', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Cliente' } } } }, responses: { 201: { description: 'Cliente criado.' }, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/clientes/{id}/anonimizar': {
      post: {
        summary: 'Anonimiza nome, e-mail, telefone e CPF no cadastro do cliente',
        description: 'O titular do cadastro, ADMIN ou GERENTE pode solicitar a anonimização. Preserva o histórico de pedidos e registra a ação em auditoria.',
        parameters: [parametroId],
        responses: {
          200: {
            description: 'Cadastro anonimizado.',
            content: { 'application/json': { schema: {
              type: 'object', properties: { mensagem: { type: 'string', example: 'Cadastro anonimizado.' } },
            } } },
          },
          401: erro('Token inválido ou ausente.'),
          403: erro('Requer o titular do cadastro, ADMIN ou GERENTE.'),
          404: erro('Cliente não encontrado.'),
        },
      },
    },
    '/clientes/{id}/fidelidade': {
      get: { summary: 'Consulta o saldo de pontos do cliente', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'Saldo de pontos.' }, 403: erro('Requer o titular do cadastro, ADMIN ou GERENTE.'), 404: { description: 'Cliente não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/clientes/{id}/fidelidade/consentimento': {
      parameters: [parametroId],
      get: {
        summary: 'Consulta o consentimento de fidelidade',
        responses: { 200: respostaConsentimento('Estado atual do consentimento.'), ...errosConsentimento },
      },
      post: {
        summary: 'Registra a aceitação da finalidade de acumular e resgatar pontos',
        requestBody: { required: true, content: { 'application/json': { schema: {
          type: 'object', required: ['aceito'], properties: { aceito: { type: 'boolean', enum: [true] } },
        } } } },
        responses: {
          201: respostaConsentimento('Consentimento registrado.'), ...errosConsentimento,
          400: erro('Aceitação explícita obrigatória.'), 409: erro('Já existe consentimento ativo.'),
        },
      },
      delete: {
        summary: 'Revoga o consentimento de fidelidade',
        responses: { 204: { description: 'Cliente sem consentimento ativo.' }, ...errosConsentimento },
      },
    },
    '/clientes/{id}/fidelidade/ganhar': {
      put: { summary: 'Ganha um ponto por item comprado, somando as quantidades do pedido uma única vez', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { pedido_id: { type: 'integer' } }, required: ['pedido_id'] } } } }, responses: { 200: { description: 'Pontos ganhos, com saldo atualizado.' }, 403: erro('Requer consentimento ativo e acesso do titular, ADMIN ou GERENTE.'), 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 404: { description: 'Cliente ou pedido não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 409: { description: 'Pedido cancelado, sem itens ou já pontuado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/clientes/{id}/fidelidade/resgatar': {
      put: { summary: 'Resgata pontos (o saldo nunca fica negativo)', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { quantidade: { type: 'integer', minimum: 1 }, pedido_id: { type: 'integer', minimum: 1 } }, required: ['quantidade'] } } } }, responses: { 200: { description: 'Pontos resgatados, com saldo atualizado.' }, 403: erro('Requer consentimento ativo e acesso do titular, ADMIN ou GERENTE.'), 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 404: { description: 'Cliente não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 409: { description: 'Saldo insuficiente ou pedido cancelado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/artesaos': {
      get: { summary: 'Lista artesãos, com paginação', responses: { 200: { description: 'Lista paginada.' } } },
      post: { summary: 'Cria artesão (ADMIN ou GERENTE, CPF opcional)', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Artesao' } } } }, responses: { 201: { description: 'Artesão criado.' }, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/unidades': {
      get: {
        summary: 'Lista unidades',
        parameters: parametrosPaginacao,
        responses: { 200: respostaLista('Unidades paginadas.', 'Unidade'), 401: erro('Token inválido ou ausente.') },
      },
      post: { summary: 'Cria unidade (ADMIN ou GERENTE)', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Unidade' } } } }, responses: { 201: { description: 'Unidade criada.' }, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/unidades/{id}/cardapio': {
      get: {
        summary: 'Lista produtos e estoque da unidade',
        parameters: [parametroId, ...parametrosPaginacao],
        responses: {
          200: respostaLista('Produtos paginados com o estoque atual.', 'Produto'),
          401: erro('Token inválido ou ausente.'), 404: erro('Unidade não encontrada.'),
        },
      },
    },
    '/feiras': {
      post: { summary: 'Cria feira, com a lista de artesãos participantes (ADMIN ou GERENTE)', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Feira' } } } }, responses: { 201: { description: 'Feira criada.' }, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 404: { description: 'Artesão não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/posts': {
      post: { summary: 'Cria post da feira, com texto obrigatório (ADMIN ou GERENTE)', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Post' } } } }, responses: { 201: { description: 'Post criado.' }, 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 404: { description: 'Feira ou produto não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/pedidos': {
      get: { summary: 'Lista pedidos, com paginação e filtros ?canalPedido=&status=', responses: { 200: { description: 'Lista paginada.' }, 403: erro('Requer ADMIN ou GERENTE.') } },
      post: { summary: 'Cria pedido com itens, canalPedido e total calculado', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { cliente_id: { type: 'integer' }, canalPedido: { type: 'string', enum: ['APP', 'TOTEM', 'BALCAO', 'PICKUP', 'WEB'] }, itens: { type: 'array', items: { type: 'object', properties: { produto_id: { type: 'integer' }, quantidade: { type: 'integer' } } } } }, required: ['cliente_id', 'canalPedido', 'itens'] } } } }, responses: { 201: { description: 'Pedido criado.' }, 403: erro('Cliente sem acesso ao cadastro informado.'), 400: { description: 'Dados inválidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } }, 409: { description: 'Estoque insuficiente.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/pedidos/{id}/status': {
      put: { summary: 'Atualiza o status do pedido', description: 'PREPARANDO, PRONTO e ENTREGUE exigem pagamento aprovado. Cancelar devolve o estoque e encerra o pedido.', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { status: { type: 'string', enum: ['CRIADO', 'PREPARANDO', 'PRONTO', 'ENTREGUE', 'CANCELADO'] } }, required: ['status'] } } } }, responses: { 200: { description: 'Pedido atualizado.' }, 403: erro('Cliente sem acesso ao pedido.'), 409: erro('Pedido sem pagamento aprovado ou já cancelado.'), 404: { description: 'Pedido não encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
    '/relatorios/vendas-por-unidade': relatorio(
      'Lista vendas por unidade', 'VendasPorUnidade',
      'Usa a unidade atual do produto. Itens sem unidade ficam no grupo nulo.'),
    '/relatorios/vendas-por-regiao': relatorio(
      'Lista vendas por região', 'VendasPorRegiao',
      'Agrupa pelo texto de localização da unidade. Itens sem localização ficam no grupo nulo.'),
    '/relatorios/produtos-mais-consumidos': relatorio(
      'Lista produtos mais consumidos', 'ProdutoConsumido',
      'Ordena pela quantidade de unidades vendidas, da maior para a menor.'),
    '/pagamentos': {
      get: { summary: 'Lista pagamentos, com paginação', responses: { 200: { description: 'Lista paginada.' }, 403: erro('Requer ADMIN ou GERENTE.') } },
      post: { summary: 'Registra pagamento SIMULADO (mock). simularRecusa=true nega o pagamento (402). Troco só em DINHEIRO.', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { pedido_id: { type: 'integer' }, metodo: { type: 'string', example: 'DINHEIRO' }, valor_pago: { type: 'number' }, simularRecusa: { type: 'boolean' } }, required: ['pedido_id', 'metodo', 'valor_pago'] } } } }, responses: { 201: { description: 'Pagamento aprovado (mock).' }, 409: erro('Pedido cancelado ou com pagamento aprovado.'), 402: { description: 'Pagamento negado pela operadora (mock).', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } } },
    },
  },
};

module.exports = { openapi };
