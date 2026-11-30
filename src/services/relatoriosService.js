const itensEntregues = `
  FROM pedido_itens AS item
  JOIN pedidos AS pedido ON pedido.id = item.pedido_id
  JOIN produtos AS produto ON produto.id = item.produto_id
  LEFT JOIN unidades AS unidade ON unidade.id = produto.unidade_id
  WHERE pedido.status = 'ENTREGUE'`;

function criarServicoRelatorios(db) {
  function paginar(agrupados, ordem, limite, deslocamento) {
    const total = db.prepare(`SELECT COUNT(*) AS total FROM (${agrupados}) AS grupos`).get().total;
    const linhas = db.prepare(`${agrupados} ORDER BY ${ordem} LIMIT ? OFFSET ?`)
      .all(limite, deslocamento);
    return { linhas, total };
  }

  const totaisVenda = `
    COUNT(DISTINCT pedido.id) AS pedidos,
    SUM(item.quantidade) AS quantidade,
    ROUND(SUM(item.quantidade * item.preco_unitario), 2) AS valor_total`;
  const regiao = "NULLIF(TRIM(unidade.localizacao), '')";

  const vendasPorUnidade = (limite, deslocamento) => paginar(`
    SELECT unidade.id AS unidade_id, unidade.nome AS unidade, ${totaisVenda}
    ${itensEntregues}
    GROUP BY unidade.id, unidade.nome`,
  'valor_total DESC, unidade_id IS NULL, unidade_id', limite, deslocamento);

  const vendasPorRegiao = (limite, deslocamento) => paginar(`
    SELECT ${regiao} AS regiao, ${totaisVenda}
    ${itensEntregues}
    GROUP BY ${regiao}`,
  'valor_total DESC, regiao', limite, deslocamento);

  const produtosMaisConsumidos = (limite, deslocamento) => paginar(`
    SELECT produto.id AS produto_id, produto.nome AS produto, SUM(item.quantidade) AS quantidade
    ${itensEntregues}
    GROUP BY produto.id, produto.nome`,
  'quantidade DESC, produto_id', limite, deslocamento);

  return { vendasPorUnidade, vendasPorRegiao, produtosMaisConsumidos };
}

module.exports = { criarServicoRelatorios };
