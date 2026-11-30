// Seed: cria os usuários e alguns dados de exemplo no primeiro uso.
// Rode com: npm run seed
// Senha de todos os usuários de exemplo: admin123 (só para estudo, troque depois).
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { criarBanco } = require('./database');

const caminho = process.env.DB_PATH || './data/raizes.db';
const db = criarBanco(caminho);

const senha = bcrypt.hashSync('admin123', 10);
const inserirUsuario = db.prepare(
  'INSERT OR IGNORE INTO usuarios (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)'
);
inserirUsuario.run('Admin Raízes', 'admin@raizes.com.br', senha, 'ADMIN');
inserirUsuario.run('Gerente Raízes', 'gerente@raizes.com.br', senha, 'GERENTE');
inserirUsuario.run('Cliente Exemplo', 'cliente@raizes.com.br', senha, 'CLIENTE');

const inserirProduto = db.prepare(
  'INSERT OR IGNORE INTO produtos (id, nome, descricao, preco, unidade, artesao, estoque) VALUES (?, ?, ?, ?, ?, ?, ?)'
);
inserirProduto.run(1, 'Bolo de milho', 'Bolo de milho da feira', 25.0, 'unidade', 'Artesã Maria', 20);
inserirProduto.run(2, 'Tapioca', 'Tapioca com queijo coalho', 12.0, 'unidade', 'Artesã Maria', 30);
inserirProduto.run(3, 'Cuscuz nordestino', 'Cuscuz com manteiga de garrafa', 15.0, 'unidade', 'Artesão João', 15);

db.prepare(
  "INSERT OR IGNORE INTO clientes (id, nome, email, telefone, pontos) VALUES (1, 'Cliente Exemplo', 'cliente@raizes.com.br', '61999999999', 0)"
).run();

console.log('Seed pronto. Login: admin@raizes.com.br / admin123');
db.close();
