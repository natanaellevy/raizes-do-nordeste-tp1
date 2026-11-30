// Autenticação JWT: o login devolve um token (a "pulseira") e o cliente
// mostra esse token no cabeçalho Authorization em cada pedido seguinte,
// em vez de mandar a senha de novo.
const jwt = require('jsonwebtoken');
const { erroNaoAutorizado, erroProibido } = require('../utils/errors');

function autenticar(req, res, next) {
  const cabecalho = req.headers.authorization || '';
  const token = cabecalho.replace('Bearer ', '');
  if (!token) return next(erroNaoAutorizado());
  try {
    req.usuario = jwt.verify(token, process.env.JWT_SECRET || 'troque-esta-chave-secreta-por-outra');
    return next();
  } catch (e) {
    return next(erroNaoAutorizado());
  }
}

// Só deixa passar quem tem um dos perfis listados.
function exigirPerfil(...perfis) {
  return (req, res, next) => {
    if (!req.usuario || !perfis.includes(req.usuario.perfil)) {
      return next(erroProibido());
    }
    return next();
  };
}

module.exports = { autenticar, exigirPerfil };
