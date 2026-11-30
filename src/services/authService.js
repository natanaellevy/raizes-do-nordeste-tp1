const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { emTransacao } = require('../db/transacao');
const { registrarAuditoria } = require('./auditoria');
const { erroValidacao, erroNaoAutorizado } = require('../utils/errors');

const validadeRefresh = 7 * 24 * 60 * 60 * 1000;

function hashRefresh(refreshToken) {
  if (typeof refreshToken !== 'string' || !refreshToken.trim()) {
    throw erroValidacao('refreshToken é obrigatório.');
  }
  return createHash('sha256').update(refreshToken).digest('hex');
}

function criarServicoAuth(db) {
  const criarSessao = (usuario) => {
    const dados = { id: usuario.id, nome: usuario.nome, perfil: usuario.perfil };
    const token = jwt.sign(dados, process.env.JWT_SECRET || 'troque-esta-chave-secreta-por-outra',
      { expiresIn: '8h', jwtid: randomUUID() });
    const refreshToken = randomBytes(32).toString('hex');
    const agora = Date.now();
    db.prepare('DELETE FROM sessoes_refresh WHERE expira_em <= ?').run(agora);
    db.prepare('INSERT INTO sessoes_refresh (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)')
      .run(hashRefresh(refreshToken), usuario.id, agora + validadeRefresh);
    return { token, refreshToken, usuario: dados };
  };

  const login = ({ email, senha }) => {
    if (typeof email !== 'string' || !email || typeof senha !== 'string' || !senha) {
      throw erroValidacao('email e senha são obrigatórios.');
    }
    const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!usuario || !bcrypt.compareSync(senha, usuario.senha_hash)) {
      registrarAuditoria(db, usuario?.id, 'LOGIN', { resultado: 'RECUSADO' });
      throw erroNaoAutorizado('E-mail ou senha inválidos.');
    }
    return emTransacao(db, () => {
      const sessao = criarSessao(usuario);
      registrarAuditoria(db, usuario.id, 'LOGIN', { resultado: 'APROVADO' });
      return sessao;
    });
  };

  const revogar = (refreshToken) => db.prepare(
    'DELETE FROM sessoes_refresh WHERE token_hash = ? AND expira_em > ? RETURNING usuario_id'
  ).get(hashRefresh(refreshToken), Date.now());

  const refresh = ({ refreshToken }) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const sessao = revogar(refreshToken);
      if (!sessao) throw erroNaoAutorizado('Refresh token inválido ou expirado.');
      const usuario = db.prepare('SELECT id, nome, perfil FROM usuarios WHERE id = ?').get(sessao.usuario_id);
      const resposta = criarSessao(usuario);
      db.exec('COMMIT');
      return resposta;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  const logout = ({ refreshToken }) => {
    if (!revogar(refreshToken)) throw erroNaoAutorizado('Refresh token inválido ou expirado.');
  };

  return { login, refresh, logout };
}

module.exports = { criarServicoAuth };
