// Serviço de clientes: cadastro e fidelidade (pontos).
const { emTransacao } = require('../db/transacao');
const { registrarAuditoria } = require('./auditoria');
const { erroValidacao, erroNaoEncontrado, erroConflito, erroProibido } = require('../utils/errors');

function criarServicoClientes(db) {
  const listar = (page, limit, offset) => {
    const total = db.prepare('SELECT COUNT(*) AS total FROM clientes').get().total;
    const linhas = db.prepare('SELECT * FROM clientes ORDER BY id LIMIT ? OFFSET ?').all(limit, offset);
    return { linhas, total };
  };

  const criar = ({ nome, email, telefone, cpf }) => {
    if (!nome) throw erroValidacao('nome é obrigatório.');
    // CPF é opcional: e-mail ou telefone bastam para identificar o cliente.
    if (!email && !telefone) throw erroValidacao('Informe email ou telefone.');
    const r = db.prepare(
      'INSERT INTO clientes (nome, email, telefone, cpf) VALUES (?, ?, ?, ?)'
    ).run(nome, email || null, telefone || null, cpf || null);
    return db.prepare('SELECT * FROM clientes WHERE id = ?').get(r.lastInsertRowid);
  };

  const buscarPorId = (id) => {
    const cliente = db.prepare('SELECT * FROM clientes WHERE id = ?').get(id);
    if (!cliente) throw erroNaoEncontrado('Cliente não encontrado.');
    return cliente;
  };

  const finalidade = 'Acumular e resgatar pontos no programa de fidelidade.';
  const consentimentoAtivo = db.prepare(
    'SELECT 1 FROM fidelidade_consentimentos WHERE cliente_id = ? AND revogado_em IS NULL'
  );

  function exigirConsentimento(id) {
    if (!consentimentoAtivo.get(id)) {
      throw erroProibido('É necessário ter consentimento ativo para ganhar ou resgatar pontos.');
    }
  }

  function autorizarConsentimento(id, usuario) {
    const cliente = buscarPorId(id);
    if (usuario.perfil === 'CLIENTE') {
      const conta = db.prepare('SELECT email FROM usuarios WHERE id = ?').get(usuario.id);
      const clientesComEmail = db.prepare('SELECT id FROM clientes WHERE email = ?').all(conta?.email ?? null);
      if (clientesComEmail.length !== 1 || clientesComEmail[0].id !== cliente.id) {
        throw erroProibido('Você só pode acessar o consentimento do seu cadastro de cliente.');
      }
    }
    return cliente.id;
  }

  function consultarConsentimento(id) {
    const registro = db.prepare(
      `SELECT finalidade, concedido_em, revogado_em
         FROM fidelidade_consentimentos WHERE cliente_id = ? ORDER BY id DESC LIMIT 1`
    ).get(id);
    return {
      cliente_id: id,
      finalidade,
      concedido_em: null,
      revogado_em: null,
      ...registro,
      ativo: Boolean(registro && !registro.revogado_em),
    };
  }

  const consentimento = (id, usuario) => consultarConsentimento(autorizarConsentimento(id, usuario));

  const registrarConsentimento = (id, corpo, usuario) => emTransacao(db, () => {
    const clienteId = autorizarConsentimento(id, usuario);
    if (corpo?.aceito !== true) throw erroValidacao('Informe aceito como true para conceder o consentimento.');
    if (consentimentoAtivo.get(clienteId)) throw erroConflito('O consentimento já está ativo.');
    db.prepare('INSERT INTO fidelidade_consentimentos (cliente_id, finalidade) VALUES (?, ?)')
      .run(clienteId, finalidade);
    return consultarConsentimento(clienteId);
  });

  const revogarConsentimento = (id, usuario) => emTransacao(db, () => {
    const clienteId = autorizarConsentimento(id, usuario);
    db.prepare(`UPDATE fidelidade_consentimentos SET revogado_em = datetime('now')
      WHERE cliente_id = ? AND revogado_em IS NULL`).run(clienteId);
  });

  // Fidelidade: consultar o saldo de pontos do cliente.
  const fidelidade = (id) => {
    const cliente = buscarPorId(id);
    return { clienteId: cliente.id, nome: cliente.nome, pontos: cliente.pontos };
  };

  // Ganhar pontos: 1 ponto por item da compra, uma só vez por pedido.
  // O pedido_id fica travado na tabela fidelidade_movimentos (UNIQUE):
  // tentar ganhar de novo com o mesmo pedido volta 409.
  const ganhar = (id, { pedido_id, quantidade }, usuario) => emTransacao(db, () => {
    const cliente = buscarPorId(id);
    exigirConsentimento(cliente.id);
    if (!pedido_id) throw erroValidacao('pedido_id é obrigatório.');
    if (!quantidade || quantidade <= 0) throw erroValidacao('quantidade deve ser maior que zero.');
    const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedido_id);
    if (!pedido) throw erroNaoEncontrado('Pedido não encontrado.');
    if (pedido.cliente_id !== cliente.id) {
      throw erroValidacao('Esse pedido não é desse cliente.');
    }
    const jaGanhou = db.prepare(
      "SELECT id FROM fidelidade_movimentos WHERE pedido_id = ? AND tipo = 'GANHAR'"
    ).get(pedido_id);
    if (jaGanhou) throw erroConflito('Esse pedido já gerou pontos.');
    const novoSaldo = cliente.pontos + quantidade;
    db.prepare('UPDATE clientes SET pontos = ? WHERE id = ?').run(novoSaldo, id);
    db.prepare(
      "INSERT INTO fidelidade_movimentos (cliente_id, pedido_id, tipo, pontos, saldo_apos) VALUES (?, ?, 'GANHAR', ?, ?)"
    ).run(id, pedido_id, quantidade, novoSaldo);
    registrarAuditoria(db, usuario.id, 'FIDELIDADE_GANHAR', { cliente_id: cliente.id, pontos: quantidade, saldo_apos: novoSaldo, pedido_id });
    return { clienteId: cliente.id, pedidoId: pedido_id, pontosGanhos: quantidade, pontos: novoSaldo };
  });

  // Resgatar pontos: o saldo nunca pode ficar negativo.
  const resgatar = (id, { quantidade }, usuario) => emTransacao(db, () => {
    const cliente = buscarPorId(id);
    exigirConsentimento(cliente.id);
    if (!quantidade || quantidade <= 0) throw erroValidacao('quantidade deve ser maior que zero.');
    if (cliente.pontos < quantidade) {
      throw erroConflito(`Saldo insuficiente. Saldo atual: ${cliente.pontos} pontos.`);
    }
    const novoSaldo = cliente.pontos - quantidade;
    db.prepare('UPDATE clientes SET pontos = ? WHERE id = ?').run(novoSaldo, id);
    db.prepare(
      "INSERT INTO fidelidade_movimentos (cliente_id, pedido_id, tipo, pontos, saldo_apos) VALUES (?, NULL, 'RESGATAR', ?, ?)"
    ).run(id, quantidade, novoSaldo);
    registrarAuditoria(db, usuario.id, 'FIDELIDADE_RESGATAR', { cliente_id: cliente.id, pontos: quantidade, saldo_apos: novoSaldo });
    return { clienteId: cliente.id, pontosResgatados: quantidade, pontos: novoSaldo };
  });

  return { listar, criar, buscarPorId, fidelidade, ganhar, resgatar, consentimento, registrarConsentimento, revogarConsentimento };
}

module.exports = { criarServicoClientes };
