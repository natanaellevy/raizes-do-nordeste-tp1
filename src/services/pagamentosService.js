// Serviço de pagamentos: pagamento SIMULADO (mock), nunca real.
// O Roteiro pede para representar o envio e a resposta da API de pagamento,
// com status e payload, sem implementar pagamento de verdade.
// Regra do mock: se simularRecusa for true, a "operadora" nega (402).
// Troco só existe quando o pagamento é em dinheiro.
const { emTransacao } = require('../db/transacao');
const { erroValidacao, erroNaoEncontrado, erroConflito, ErroApi } = require('../utils/errors');

function temPagamentoAprovado(db, pedidoId) {
  return Boolean(db.prepare(
    "SELECT 1 FROM pagamentos WHERE pedido_id = ? AND status = 'APROVADO' LIMIT 1"
  ).get(pedidoId));
}

function criarServicoPagamentos(db) {
  const listar = (page, limit, offset) => {
    const total = db.prepare('SELECT COUNT(*) AS total FROM pagamentos').get().total;
    const linhas = db.prepare('SELECT * FROM pagamentos ORDER BY id LIMIT ? OFFSET ?').all(limit, offset);
    return { linhas, total };
  };

  const criar = ({ pedido_id, metodo, valor_pago, simularRecusa }) => {
    if (!pedido_id) throw erroValidacao('pedido_id é obrigatório.');
    if (!metodo) throw erroValidacao('metodo é obrigatório.');
    if (valor_pago === undefined || Number.isNaN(Number(valor_pago))) {
      throw erroValidacao('valor_pago deve ser um número.');
    }
    const resultado = emTransacao(db, () => {
      const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedido_id);
      if (!pedido) throw erroNaoEncontrado('Pedido não encontrado.');
      if (pedido.status === 'CANCELADO') throw erroConflito('Pedido cancelado não permite pagamento.');
      if (Number(valor_pago) < pedido.total) {
        throw erroValidacao(`valor_pago (${valor_pago}) é menor que o total do pedido (${pedido.total}).`);
      }

      // Uma recusa do mock é persistida antes de retornar o erro HTTP.
      if (simularRecusa === true) {
        const mock = { operadora: 'mock-pagamentos', status: 'NEGADO', motivo: 'Cartão recusado pela operadora (simulação).' };
        db.prepare(
          "INSERT INTO pagamentos (pedido_id, metodo, valor_pago, total, troco, status, mock_resposta) VALUES (?, ?, ?, ?, 0, 'NEGADO', ?)"
        ).run(pedido.id, metodo, Number(valor_pago), pedido.total, JSON.stringify(mock));
        return null;
      }

      if (temPagamentoAprovado(db, pedido.id)) {
        throw erroConflito('Esse pedido já tem um pagamento aprovado.');
      }
      const troco = metodo === 'DINHEIRO' ? Number(valor_pago) - pedido.total : 0;
      const mock = { operadora: 'mock-pagamentos', status: 'APROVADO', autorizacao: 'MOCK-' + Date.now() };
      const r = db.prepare(
        "INSERT INTO pagamentos (pedido_id, metodo, valor_pago, total, troco, status, mock_resposta) VALUES (?, ?, ?, ?, ?, 'APROVADO', ?)"
      ).run(pedido_id, metodo, Number(valor_pago), pedido.total, troco, JSON.stringify(mock));
      const pagamento = db.prepare('SELECT * FROM pagamentos WHERE id = ?').get(r.lastInsertRowid);
      return { ...pagamento, mockResposta: JSON.parse(pagamento.mock_resposta) };
    });
    if (!resultado) throw new ErroApi(402, 'PAGAMENTO_NEGADO', 'Pagamento negado pela operadora (mock).');
    return resultado;
  };

  return { listar, criar };
}

module.exports = { criarServicoPagamentos, temPagamentoAprovado };
