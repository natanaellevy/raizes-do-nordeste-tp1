function registrarAuditoria(db, usuarioId, acao, dados) {
  db.prepare('INSERT INTO auditoria (usuario_id, acao, dados) VALUES (?, ?, ?)')
    .run(usuarioId ?? null, acao, JSON.stringify(dados));
}

module.exports = { registrarAuditoria };
