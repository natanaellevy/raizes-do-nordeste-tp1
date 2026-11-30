// Controladores: recebem a requisição, chamam o serviço e devolvem a resposta.
// Não há regra de negócio aqui, só tradução entre HTTP e serviço.
const { paginacao, respostaPaginada } = require('../utils/errors');

function criarControladores(db, servicos) {
  const usuarios = {
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.usuarios.criar(req.body, req.usuario));
      } catch (e) { return next(e); }
    },
    buscarPorId: (req, res, next) => {
      try {
        return res.json(servicos.usuarios.buscarPorId(req.params.id, req.usuario));
      } catch (e) { return next(e); }
    },
  };

  const produtos = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.produtos.listar(p.page, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.produtos.criar(req.body));
      } catch (e) { return next(e); }
    },
    movimentarEstoque: (req, res, next) => {
      try {
        const { tipo, quantidade } = req.body;
        return res.status(201).json(servicos.produtos.movimentarEstoque(req.params.id, tipo, quantidade));
      } catch (e) { return next(e); }
    },
  };

  const clientes = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.clientes.listar(p.page, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.clientes.criar(req.body));
      } catch (e) { return next(e); }
    },
    anonimizar: (req, res, next) => {
      try {
        servicos.clientes.anonimizar(req.params.id, req.usuario);
        return res.json({ mensagem: 'Cadastro anonimizado.' });
      } catch (erro) { return next(erro); }
    },
    fidelidade: (req, res, next) => {
      try {
        return res.json(servicos.clientes.fidelidade(req.params.id, req.usuario));
      } catch (e) { return next(e); }
    },
    consentimento: (req, res, next) => {
      try {
        return res.json(servicos.clientes.consentimento(req.params.id, req.usuario));
      } catch (erro) { return next(erro); }
    },
    registrarConsentimento: (req, res, next) => {
      try {
        return res.status(201).json(servicos.clientes.registrarConsentimento(req.params.id, req.body, req.usuario));
      } catch (erro) { return next(erro); }
    },
    revogarConsentimento: (req, res, next) => {
      try {
        servicos.clientes.revogarConsentimento(req.params.id, req.usuario);
        return res.sendStatus(204);
      } catch (erro) { return next(erro); }
    },
    ganhar: (req, res, next) => {
      try {
        return res.json(servicos.clientes.ganhar(req.params.id, req.body, req.usuario));
      } catch (e) { return next(e); }
    },
    resgatar: (req, res, next) => {
      try {
        return res.json(servicos.clientes.resgatar(req.params.id, req.body, req.usuario));
      } catch (e) { return next(e); }
    },
  };

  const artesaos = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.artesaos.listar(p.page, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.artesaos.criar(req.body));
      } catch (e) { return next(e); }
    },
  };

  const feiras = {
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.feiras.criar(req.body));
      } catch (e) { return next(e); }
    },
  };

  const posts = {
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.posts.criar(req.body));
      } catch (e) { return next(e); }
    },
  };

  const unidades = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.unidades.listar(p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    cardapio: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.unidades.cardapio(req.params.id, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.unidades.criar(req.body));
      } catch (e) { return next(e); }
    },
  };

  const pedidos = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.pedidos.listar(
          { canalPedido: req.query.canalPedido, status: req.query.status }, p.page, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.pedidos.criar(req.body, req.usuario));
      } catch (e) { return next(e); }
    },
    atualizarStatus: (req, res, next) => {
      try {
        return res.json(servicos.pedidos.atualizarStatus(req.params.id, req.body.status, req.usuario));
      } catch (e) { return next(e); }
    },
  };

  const pagamentos = {
    listar: (req, res, next) => {
      try {
        const p = paginacao(req);
        const { linhas, total } = servicos.pagamentos.listar(p.page, p.limit, p.offset);
        return res.json(respostaPaginada(linhas, total, p));
      } catch (e) { return next(e); }
    },
    criar: (req, res, next) => {
      try {
        return res.status(201).json(servicos.pagamentos.criar(req.body));
      } catch (e) { return next(e); }
    },
  };

  const listarRelatorio = (consultar) => (req, res, next) => {
    try {
      const pagina = paginacao(req);
      const { linhas, total } = consultar(pagina.limit, pagina.offset);
      return res.json(respostaPaginada(linhas, total, pagina));
    } catch (erro) { return next(erro); }
  };

  const relatorios = {
    vendasPorUnidade: listarRelatorio(servicos.relatorios.vendasPorUnidade),
    vendasPorRegiao: listarRelatorio(servicos.relatorios.vendasPorRegiao),
    produtosMaisConsumidos: listarRelatorio(servicos.relatorios.produtosMaisConsumidos),
  };

  return { produtos, clientes, pedidos, pagamentos, artesaos, feiras, posts, unidades, usuarios, relatorios };
}

module.exports = { criarControladores };
