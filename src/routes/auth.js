const express = require('express');

function criarRotaAuth(controlador) {
  const router = express.Router();

  router.post('/login', controlador.login);
  router.post('/refresh', controlador.refresh);
  router.post('/logout', controlador.logout);

  return router;
}

module.exports = { criarRotaAuth };
