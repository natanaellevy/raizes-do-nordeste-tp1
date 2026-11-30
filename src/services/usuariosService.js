const bcrypt = require('bcryptjs');
const { erroConflito, erroNaoEncontrado, erroProibido, erroValidacao } = require('../utils/errors');

const perfis = ['CLIENTE', 'GERENTE', 'ADMIN'];

function criarServicoUsuarios(db) {
  const selecionar = db.prepare('SELECT id, nome, email, perfil FROM usuarios WHERE id = ?');

  const criar = ({ nome, email, senha, perfil = 'CLIENTE' }, solicitante) => {
    if (typeof nome !== 'string' || !nome.trim()) throw erroValidacao('nome é obrigatório.');
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw erroValidacao('email inválido.');
    }
    if (typeof senha !== 'string' || !senha.trim() || Buffer.byteLength(senha, 'utf8') > 72) {
      throw erroValidacao('senha é obrigatória e deve ter até 72 bytes.');
    }
    if (!perfis.includes(perfil)) throw erroValidacao('perfil deve ser CLIENTE, GERENTE ou ADMIN.');
    if (perfil !== 'CLIENTE' && solicitante.perfil !== 'ADMIN') throw erroProibido();

    const registro = db.prepare(`
      INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(nome.trim(), email.trim().toLowerCase(), bcrypt.hashSync(senha, 10), perfil);
    if (!registro.changes) throw erroConflito('E-mail já cadastrado.');
    return selecionar.get(registro.lastInsertRowid);
  };

  const buscarPorId = (id, solicitante) => {
    const usuarioId = Number(id);
    if (!Number.isSafeInteger(usuarioId) || usuarioId < 1) throw erroValidacao('id inválido.');
    if (solicitante.perfil !== 'ADMIN' && solicitante.id !== usuarioId) throw erroProibido();
    const usuario = selecionar.get(usuarioId);
    if (!usuario) throw erroNaoEncontrado('Usuário não encontrado.');
    return usuario;
  };

  return { criar, buscarPorId };
}

module.exports = { criarServicoUsuarios };
