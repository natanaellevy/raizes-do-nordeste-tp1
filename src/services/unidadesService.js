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

  return { criar, buscarPorId };
}

module.exports = { criarServicoUnidades };
