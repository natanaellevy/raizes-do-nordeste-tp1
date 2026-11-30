// Serviço de unidades: cada loja/unidade tem seu próprio cardápio,
// porque o que se colhe e se vende muda por região. A unidade é só
// o nome e o lugar; o cardápio é o que ela tem depois, com os produtos.
const { erroValidacao, erroNaoEncontrado } = require('../utils/errors');

function criarServicoUnidades(db) {
  const criar = ({ nome, localizacao }) => {
    if (!nome) throw erroValidacao('nome é obrigatório.');
    const r = db.prepare(
      'INSERT INTO unidades (nome, localizacao) VALUES (?, ?)'
    ).run(nome, localizacao || null);
    return db.prepare('SELECT * FROM unidades WHERE id = ?').get(r.lastInsertRowid);
  };

  const buscarPorId = (id) => {
    const unidade = db.prepare('SELECT * FROM unidades WHERE id = ?').get(id);
    if (!unidade) throw erroNaoEncontrado('Unidade não encontrada.');
    return unidade;
  };

  const listar = (limit, offset) => {
    const total = db.prepare('SELECT COUNT(*) AS total FROM unidades').get().total;
    const linhas = db.prepare('SELECT * FROM unidades ORDER BY id LIMIT ? OFFSET ?').all(limit, offset);
    return { linhas, total };
  };

  const cardapio = (id, limit, offset) => {
    const unidade = buscarPorId(id);
    const total = db.prepare('SELECT COUNT(*) AS total FROM produtos WHERE unidade_id = ?').get(unidade.id).total;
    const linhas = db.prepare(
      'SELECT * FROM produtos WHERE unidade_id = ? ORDER BY id LIMIT ? OFFSET ?'
    ).all(unidade.id, limit, offset);
    return { linhas, total };
  };

  return { criar, buscarPorId, listar, cardapio };
}

module.exports = { criarServicoUnidades };
