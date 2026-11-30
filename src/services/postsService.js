// Serviço de posts: divulgação da feira e dos produtos.
// O texto é obrigatório. Imagem, vídeo, áudio, gif, hashtags, collab
// e menções são opcionais. O post aponta para a feira (o lugar) e para
// um ou mais produtos.
const { erroValidacao, erroNaoEncontrado } = require('../utils/errors');

function criarServicoPosts(db) {
  const criar = ({ feira_id, produto_id, produto_ids, texto, imagem, video, audio, gif, hashtags, collab, mencoes }) => {
    if (!feira_id) throw erroValidacao('feira_id é obrigatório.');
    if (!texto) throw erroValidacao('texto é obrigatório.');
    const feira = db.prepare('SELECT id FROM feiras WHERE id = ?').get(feira_id);
    if (!feira) throw erroNaoEncontrado('Feira não encontrada.');
    // Aceita produto_id (um só) ou produto_ids (lista).
    const ids = produto_ids || (produto_id ? [produto_id] : []);
    if (!Array.isArray(ids)) throw erroValidacao('produto_ids deve ser uma lista de ids.');
    for (const id of ids) {
      const produto = db.prepare('SELECT id FROM produtos WHERE id = ?').get(id);
      if (!produto) throw erroNaoEncontrado(`Produto ${id} não encontrado.`);
    }
    const r = db.prepare(
      'INSERT INTO posts (feira_id, produto_ids, texto, imagem, video, audio, gif, hashtags, collab, mencoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(feira_id, JSON.stringify(ids), texto, imagem || null, video || null, audio || null, gif || null, hashtags || null, collab || null, mencoes || null);
    return buscarPorId(r.lastInsertRowid);
  };

  const buscarPorId = (id) => {
    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    if (!post) throw erroNaoEncontrado('Post não encontrado.');
    post.produto_ids = JSON.parse(post.produto_ids || '[]');
    return post;
  };

  return { criar, buscarPorId };
}

module.exports = { criarServicoPosts };
