// Serviço de produtos: aqui fica a regra de negócio, longe da rota.
const { erroValidacao, erroNaoEncontrado, erroConflito } = require('../utils/errors');

function criarServicoProdutos(db, unidades) {
  const listar = (page, limit, offset) => {
    const total = db.prepare('SELECT COUNT(*) AS total FROM produtos').get().total;
    const linhas = db.prepare('SELECT * FROM produtos ORDER BY id LIMIT ? OFFSET ?').all(limit, offset);
    return { linhas, total };
  };

  const criar = ({ nome, descricao, preco, unidade, unidade_id, artesao, estoque = 0 }) => {
    if (!nome) throw erroValidacao('nome é obrigatório.');
    if (preco === undefined || Number.isNaN(Number(preco)) || Number(preco) < 0) {
      throw erroValidacao('preco deve ser um número maior ou igual a zero.');
    }
    if (!Number.isInteger(estoque) || estoque < 0) {
      throw erroValidacao('estoque deve ser um inteiro maior ou igual a zero.');
    }
    let unidadeId = null;
    if (unidade_id != null) {
      if (!Number.isSafeInteger(unidade_id) || unidade_id < 1) {
        throw erroValidacao('unidade_id deve ser um inteiro positivo.');
      }
      unidadeId = unidades.buscarPorId(unidade_id).id;
    }
    const r = db.prepare(
      'INSERT INTO produtos (nome, descricao, preco, unidade, unidade_id, artesao, estoque) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(nome, descricao || null, Number(preco), unidade || null, unidadeId, artesao || null, estoque);
    return db.prepare('SELECT * FROM produtos WHERE id = ?').get(r.lastInsertRowid);
  };

  const buscarPorId = (id) => {
    const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(id);
    if (!produto) throw erroNaoEncontrado('Produto não encontrado.');
    return produto;
  };

  // Movimentação de estoque: ENTRADA soma, SAIDA tira. SAIDA maior que o
  // estoque é conflito (409), nunca deixa o estoque negativo.
  const movimentarEstoque = (id, tipo, quantidade) => {
    if (!['ENTRADA', 'SAIDA'].includes(tipo)) throw erroValidacao("tipo deve ser 'ENTRADA' ou 'SAIDA'.");
    if (!Number.isInteger(quantidade) || quantidade <= 0) {
      throw erroValidacao('quantidade deve ser um inteiro maior que zero.');
    }
    const produto = buscarPorId(id);
    const saldo = tipo === 'ENTRADA' ? produto.estoque + quantidade : produto.estoque - quantidade;
    if (saldo < 0) throw erroConflito('Estoque insuficiente para essa saída.');
    db.prepare('UPDATE produtos SET estoque = ? WHERE id = ?').run(saldo, id);
    const r = db.prepare(
      'INSERT INTO estoque_movimentos (produto_id, tipo, quantidade, saldo) VALUES (?, ?, ?, ?)'
    ).run(id, tipo, quantidade, saldo);
    const movimento = db.prepare('SELECT * FROM estoque_movimentos WHERE id = ?').get(r.lastInsertRowid);
    return { ...movimento, saldoAtual: saldo };
  };

  return { listar, criar, buscarPorId, movimentarEstoque };
}

module.exports = { criarServicoProdutos };
