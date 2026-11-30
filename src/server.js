// Sobe o servidor. Rode com: npm start  (depois de npm install e npm run seed)
const { createApp } = require('./app');

const porta = process.env.PORT || 3000;
const { app, db } = createApp();
app.listen(porta, () => {
  console.log(`Raízes do Nordeste rodando em http://localhost:${porta}`);
  console.log(`Documentação Swagger em http://localhost:${porta}/docs`);
});
