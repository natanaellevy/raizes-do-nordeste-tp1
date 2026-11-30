// Serviço de pedidos: criar pedido, listar e mudar o status.
// Regras: canalPedido é um dos 5 canais; o total é calculado pelo sistema
// (nunca vem na entrada); o estoque baixa na criação; sem estoque, 409.
// Fidelidade: os pontos NÃO são dados aqui. Eles são dados pelo endpoint
// PUT /clientes/{id}/fidelidade/ganhar, 1 ponto por item, uma só vez
// por pedido (a tabela fidelidade_movimentos trava o pedido_id).
const { emTransacao } = require('../db/transacao');
const { temPagamentoAprovado } = require('./pagamentosService');
const { registrarAuditoria } = require('./auditoria');
const { erroValidacao, erroNaoEncontrado, erroConflito } = require('../utils/errors');

const CANAIS = ['APP', 'TOTEM', 'BALCAO', 'PICKUP', 'WEB'];
const STATUS_COM_PAGAMENTO = ['PREPARANDO', 'PRONTO', 'ENTREGUE'];
const STATUS = ['CRIADO', 'PREPARANDO', 'PRONTO', 'ENTREGUE', 'CANCELADO'];

function criarServicoPedidos(db) {
  const listar = (filtros, page, limit, offset) => {
    let sql = 'SELECT * FROM pedidos';
    const condicoes = [];
    const params = [];
    if (filtros.canalPedido) { condicoes.push('canalPedido = ?'); params.push(filtros.canalPedido); }
    if (filtros.status) { condicoes.push('status = ?'); params.push(filtros.status); }
    if (condicoes.length) sql += ' WHERE ' + condicoes.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) AS total FROM pedidos${condicoes.length ? ' WHERE ' + condicoes.join(' AND ') : ''}`).get(...params).total;
    const linhas = db.prepare(`${sql} ORDER BY id LIMIT ? OFFSET ?`).all(...params, limit, offset);
    return { linhas, total };
  };

  const buscarPorId = (id) => {
    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
    if (!pedido) throw erroNaoEncontrado('Pedido não encontrado.');
    pedido.itens = db.prepare('SELECT * FROM pedido_itens WHERE pedido_id = ?').all(id);
    return pedido;
  };

  const criar = ({ cliente_id, canalPedido, itens }) => emTransacao(db, () => {
    if (!cliente_id) throw erroValidacao('cliente_id é obrigatório.');
    if (!CANAIS.includes(canalPedido)) {
      throw erroValidacao('canalPedido deve ser APP, TOTEM, BALCAO, PICKUP ou WEB.');
    }
    if (!Array.isArray(itens) || itens.length === 0) {
      throw erroValidacao('itens deve ser uma lista com ao menos um item.');
    }
    const cliente = db.prepare('SELECT * FROM clientes WHERE id = ?').get(cliente_id);
    if (!cliente) throw erroNaoEncontrado('Cliente não encontrado.');

    // Regra futura: validar vigência e elegibilidade da campanha antes de
    // fechar o total e registrar o desconto aplicado no pedido.
    // Confere tudo antes de gravar: produto existe e tem estoque.
    const quantidadesPorProduto = new Map();
    let total = 0;
    const itensValidados = itens.map((item) => {
      const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(item.produto_id);
      if (!produto) throw erroNaoEncontrado(`Produto ${item.produto_id} não encontrado.`);
      if (!item.quantidade || item.quantidade <= 0) throw erroValidacao('quantidade deve ser maior que zero.');
      const quantidade = (quantidadesPorProduto.get(produto.id) ?? 0) + Number(item.quantidade);
      if (produto.estoque < quantidade) {
        throw erroConflito(`Estoque insuficiente do produto ${produto.nome}. Disponível: ${produto.estoque}.`);
      }
      quantidadesPorProduto.set(produto.id, quantidade);
      total += produto.preco * item.quantidade;
      return { produto, quantidade: item.quantidade };
    });

    const r = db.prepare(
      'INSERT INTO pedidos (cliente_id, canalPedido, status, total) VALUES (?, ?, ?, ?)'
    ).run(cliente_id, canalPedido, 'CRIADO', total);
    const pedidoId = r.lastInsertRowid;
    for (const item of itensValidados) {
      db.prepare(
        'INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario) VALUES (?, ?, ?, ?)'
      ).run(pedidoId, item.produto.id, item.quantidade, item.produto.preco);
      db.prepare('UPDATE produtos SET estoque = estoque - ? WHERE id = ?').run(item.quantidade, item.produto.id);
    }
    return buscarPorId(pedidoId);
  });

  const atualizarStatus = (id, status, usuario) => {
    if (!STATUS.includes(status)) {
      throw erroValidacao('status deve ser CRIADO, PREPARANDO, PRONTO, ENTREGUE ou CANCELADO.');
    }
    return emTransacao(db, () => {
      const pedido = buscarPorId(id);
      if (pedido.status === 'CANCELADO') {
        if (status === 'CANCELADO') return pedido;
        throw erroConflito('Pedido cancelado não pode mudar de status.');
      }
      if (STATUS_COM_PAGAMENTO.includes(status) && !temPagamentoAprovado(db, pedido.id)) {
        throw erroConflito('Pedido precisa de um pagamento aprovado para avançar.');
      }
      db.prepare('UPDATE pedidos SET status = ? WHERE id = ?').run(status, id);
      if (status === 'CANCELADO') {
        const devolverEstoque = db.prepare('UPDATE produtos SET estoque = estoque + ? WHERE id = ?');
        for (const item of pedido.itens) {
          devolverEstoque.run(item.quantidade, item.produto_id);
        }
        registrarAuditoria(db, usuario.id, 'CANCELAR_PEDIDO', {
          pedido_id: pedido.id, status_anterior: pedido.status, status,
        });
      }
      return buscarPorId(id);
    });
  };

  return { listar, buscarPorId, criar, atualizarStatus, CANAIS, STATUS };
}

module.exports = { criarServicoPedidos };
