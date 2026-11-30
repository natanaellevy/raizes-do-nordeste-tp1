// Erro padrão da API: toda falha volta no mesmo formato.
// Exemplo: { "erro": { "codigo": "VALIDACAO", "mensagem": "nome é obrigatório" } }
class ErroApi extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

function erroValidacao(mensagem) { return new ErroApi(400, 'VALIDACAO', mensagem); }
function erroNaoAutorizado(mensagem) { return new ErroApi(401, 'NAO_AUTORIZADO', mensagem || 'Token inválido ou ausente.'); }
function erroProibido(mensagem) { return new ErroApi(403, 'PROIBIDO', mensagem || 'Seu perfil não pode fazer isso.'); }
function erroNaoEncontrado(mensagem) { return new ErroApi(404, 'NAO_ENCONTRADO', mensagem || 'Recurso não encontrado.'); }
function erroConflito(mensagem) { return new ErroApi(409, 'CONFLITO', mensagem); }

function tratarErro(err, req, res, next) {
  if (err instanceof ErroApi) {
    return res.status(err.status).json({ erro: { codigo: err.codigo, mensagem: err.message } });
  }
  console.error(err);
  return res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno do servidor.' } });
}

// Paginação das listas: ?page=1&limit=10
function paginacao(req) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  return { page, limit, offset: (page - 1) * limit };
}

function respostaPaginada(linhas, total, { page, limit }) {
  return {
    dados: linhas,
    pagina: page,
    limite: limit,
    total,
    totalPaginas: Math.max(1, Math.ceil(total / limit)),
  };
}

module.exports = {
  ErroApi, erroValidacao, erroNaoAutorizado, erroProibido,
  erroNaoEncontrado, erroConflito, tratarErro, paginacao, respostaPaginada,
};
