// Login: confere e-mail e senha, devolve o token JWT e o usuário.
// Cadastro de usuário não é endpoint do MVP: os usuários vêm do seed.
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { erroValidacao, erroNaoAutorizado } = require('../utils/errors');

function criarRotaAuth(db) {
  const express = require('express');
  const router = express.Router();

  router.post('/login', (req, res, next) => {
    try {
      const { email, senha } = req.body;
      if (!email || !senha) throw erroValidacao('email e senha são obrigatórios.');
      const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
      if (!usuario || !bcrypt.compareSync(senha, usuario.senha_hash)) {
        throw erroNaoAutorizado('E-mail ou senha inválidos.');
      }
      const token = jwt.sign(
        { id: usuario.id, nome: usuario.nome, perfil: usuario.perfil },
        process.env.JWT_SECRET || 'troque-esta-chave-secreta-por-outra',
        { expiresIn: '8h' }
      );
      return res.json({
        token,
        usuario: { id: usuario.id, nome: usuario.nome, perfil: usuario.perfil },
      });
    } catch (e) { return next(e); }
  });

  return router;
}

module.exports = { criarRotaAuth };
