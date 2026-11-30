// Serviço de artesãos: quem faz o produto (origem).
// O artesão é diferente do cozinheiro: o cozinheiro prepara o pedido
// na loja; o artesão faz o produto. O produto guarda o nome do artesão.
const { erroValidacao, erroNaoEncontrado } = require('../utils/errors');

function criarServicoArtesaos(db) {
  const listar = (page, limit, offset) => {
    const total = db.prepare('SELECT COUNT(*) AS total FROM artesaos').get().total;
    const linhas = db.prepare('SELECT * FROM artesaos ORDER BY id LIMIT ? OFFSET ?').all(limit, offset);
    return { linhas, total };
  };

  const criar = ({ nome, email, telefone, cpf, funcao }) => {
    if (!nome) throw erroValidacao('nome é obrigatório.');
    // CPF é opcional, como no cliente: e-mail ou telefone bastam.
    if (!email && !telefone) throw erroValidacao('Informe email ou telefone.');
    const r = db.prepare(
      'INSERT INTO artesaos (nome, email, telefone, cpf, funcao) VALUES (?, ?, ?, ?, ?)'
    ).run(nome, email || null, telefone || null, cpf || null, funcao || null);
    return db.prepare('SELECT * FROM artesaos WHERE id = ?').get(r.lastInsertRowid);
  };

  const buscarPorId = (id) => {
    const artesao = db.prepare('SELECT * FROM artesaos WHERE id = ?').get(id);
    if (!artesao) throw erroNaoEncontrado('Artesão não encontrado.');
    return artesao;
  };

  return { listar, criar, buscarPorId };
}

module.exports = { criarServicoArtesaos };
