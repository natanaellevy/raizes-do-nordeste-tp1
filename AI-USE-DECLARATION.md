# Declaração de uso de IA (para o PDF final, conforme o Roteiro)

Este MVP foi construído em 30/11/2026, no dia da entrega do TP1 regular,
com ajuda de IA, porque o computador do aluno estava sem internet e não
havia tempo hábil para escrever todo o código sozinho naquele dia.

- Ferramenta usada: Muse (Meta), agente de IA, na nuvem.
- O que a IA fez: montou o esqueleto do projeto (pastas por camada,
  servidor Express, banco SQLite), escreveu a primeira versão dos
  endpoints do fluxo principal, dos testes e da documentação Swagger,
  a partir da tabela de 19 endpoints que o aluno já tinha feito
  sozinho em 23/11/2026 (arquivo rascunho-endpoints-tp1-07-11.md).
- O que o aluno fez sozinho: o estudo do caso Raízes do Nordeste,
  as perguntas 1 e 2, a tabela de endpoints, as decisões de negócio
  (canalPedido, 1 ponto por item na fidelidade, troco só em dinheiro)
  e a revisão do código, que ele deve explicar com as próprias palavras.
- Prompts usados (resumo): "montar o MVP em Node + Express + SQLite,
  só o fluxo principal, com JWT, testes e Swagger, para revisar no celular".
- Trechos usados: o esqueleto e os endpoints do fluxo principal, que o
  aluno revisou antes da entrega.
- Pagamento: nenhum pagamento real foi implementado. O pagamento é
  simulado (mock), como pede o Roteiro. Não há chave real de pagamento.

## Bloco 2 e revisão dos recursos do Bloco 1

O aluno definiu o escopo, os requisitos e as restrições do Bloco 2. O
Codex (OpenAI), executado na nuvem, implementou as seguintes partes a pedido
do aluno:

- Consentimento de fidelidade. Criou o registro de finalidade, concessão e
  revogação e integrou a exigência de consentimento ativo ao ganho e ao
  resgate de pontos.
- Auditoria. Registrou cancelamentos, tentativas de login e ajustes de pontos
  com contexto da operação, sem armazenar senhas ou tokens no log.
- Relatórios. Implementou vendas por unidade, vendas por região e produtos
  mais consumidos, com autenticação, paginação e documentação.

O registro e a consulta de usuários por perfil já integravam o Bloco 1
(commit `05d2ef1`), assim como a renovação e a revogação de sessões por
refresh e logout (commit `b6a2697`). O Git registra Levy Monteiro como
autor dos dois commits. O Codex manteve essas implementações e revisou
ambas junto com as três entregas do Bloco 2. Os testes automatizados
cobriram as cinco áreas, com 37 testes passando na suíte completa.
