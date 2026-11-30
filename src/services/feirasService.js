// Serviço de feiras: a feira é só o lugar e o dia onde os produtos
// são vendidos. Não é gestão de evento (patrocínio, verba, prestação
// de contas). Quem participa é o artesão, com o produto dele.
const { erroValidacao, erroNaoEncontrado } = require('../utils/errors');

function criarServicoFeiras(db) {
  const criar = ({ data, local, artesao_ids, artesaos }) => {
    if (!data) throw erroValidacao('data é obrigatória.');
    if (!local) throw erroValidacao('local é obrigatório.');
    // Aceita artesao_ids ou artesaos (lista de ids) na entrada.
    const ids = artesao_ids || artesaos || [];
    if (!Array.isArray(ids)) throw erroValidacao('artesao_ids deve ser uma lista de ids.');
    for (const id of ids) {
      const artesao = db.prepare('SELECT id FROM artesaos WHERE id = ?').get(id);
      if (!artesao) throw erroNaoEncontrado(`Artesão ${id} não encontrado.`);
    }
    const r = db.prepare('INSERT INTO feiras (data, local) VALUES (?, ?)').run(data, local);
    const feiraId = r.lastInsertRowid;
    for (const id of ids) {
      db.prepare('INSERT INTO feira_artesaos (feira_id, artesao_id) VALUES (?, ?)').run(feiraId, id);
    }
    return buscarPorId(feiraId);
  };

  const buscarPorId = (id) => {
    const feira = db.prepare('SELECT * FROM feiras WHERE id = ?').get(id);
    if (!feira) throw erroNaoEncontrado('Feira não encontrada.');
    feira.artesao_ids = db.prepare(
      'SELECT artesao_id FROM feira_artesaos WHERE feira_id = ? ORDER BY artesao_id'
    ).all(id).map((linha) => linha.artesao_id);
    return feira;
  };

  return { criar, buscarPorId };
}

module.exports = { criarServicoFeiras };
