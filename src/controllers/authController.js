function criarControladorAuth(servico) {
  return {
    login: (req, res, next) => {
      try {
        return res.json(servico.login(req.body));
      } catch (e) { return next(e); }
    },
    refresh: (req, res, next) => {
      try {
        return res.json(servico.refresh(req.body));
      } catch (e) { return next(e); }
    },
    logout: (req, res, next) => {
      try {
        servico.logout(req.body);
        return res.status(204).end();
      } catch (e) { return next(e); }
    },
  };
}

module.exports = { criarControladorAuth };
