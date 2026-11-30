function emTransacao(db, executar) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = executar();
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

module.exports = { emTransacao };
