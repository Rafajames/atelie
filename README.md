# Ateliê — jogo de criação artesanal

Ateliê é um jogo web responsivo, pensado para computador e celular, sobre criação artesanal, escultura, aprendizado de técnicas e desenvolvimento de uma carreira.

O conceito prevê dois modos principais: **criação livre**, em que o jogador inventa e finaliza suas próprias obras, e **carreira**, em que aprende com um mestre, recebe encomendas com referências, produz e vende peças.

O sistema de escultura deverá combinar trabalho manual com controle de força e um modo automático assistido, no qual o jogador pode delegar etapas específicas (como desbaste, olhos ou boca), retomar o controle quando quiser ou solicitar a finalização automática.

## Documentação do projeto
- [Visão de jogo e sistemas](docs/design/visao-de-jogo-e-sistemas.md): decisões conceituais, modos de jogo, etapas de escultura, força, ferramentas, materiais, profissões e expansões futuras.
- [Roadmap](docs/roadmap.md): prioridades do protótipo e evolução planejada.
- [Pesquisa: escultura em pedra](docs/pesquisa/escultura-em-pedra.md): como escultores trabalham de verdade (ferramentas, golpe, máquina de pontos, lixas), jogos parecidos e como isso virou o tutorial e a progressão.

## Protótipo atual

A estrutura inicial foi construída com:
- React + Vite
- Three.js com React Three Fiber
- Lucide React
- Salvamento local via localStorage

### Rodar localmente
```bash
npm install
npm run dev
```

### Beta 0.2 — pedra
- Cinco pedras com comportamento próprio: Mármore Carrara, Mármore Nero Marquina, Mármore Rosa Estremoz, Pedra-sabão e Granito Cinza (dureza, fragilidade e brilho final diferentes).
- A obra passa por quatro etapas: desbaste, forma geral, detalhes e polimento. Cada etapa tem a ferramenta certa e uma faixa de força recomendada.
- Segure o botão de golpe (ou a barra de espaço no computador) para carregar a força e solte dentro da faixa clara. Força demais pode lascar ou trincar a pedra; três trincas quebram a peça.
- O modo automático deixa o artesão trabalhar sozinho, errando mais quando a proficiência é baixa.
- Obras concluídas vão para a galeria com nota de qualidade. Tudo fica salvo neste navegador.
- As regras do jogo ficam em `src/data.js` (pedras, ferramentas, etapas) e `src/engine.js` (cálculo de cada golpe).

### Beta 0.3 — a peça ganha forma
- O bloco vira busto, águia ou vaso de verdade: cada obra é uma forma procedural (`src/sculpt.js`) e a malha é refeita a cada golpe num Web Worker (`src/sculptWorker.js`).
- No desbaste aparecem as marcas do ponteiro, na forma geral surgem os volumes, nos detalhes aparecem rosto, bico, asas e alças, e o polimento dá brilho. Lascas abrem buracos visíveis na pedra.
- Versão instalável (PWA): no celular, abra o link e use **Instalar** ou "Adicionar à tela inicial". O jogo abre offline e busca a versão nova sozinho quando houver internet.

### Beta 0.4 — aprendizado com moldes
- Nova aba **Aprendizado**, aberta por padrão: sete lições do Mestre ensinam o ofício uma ideia por vez (ler a pedra pelo som, o golpe, desbaste com ponteiro, gradina, cinzel, grosa e lixas, e a prova do aprendiz).
- Cada obra segue um **molde**: o contorno da maquete aparece tracejado sobre a pedra, como na máquina de pontos. Segure o dedo na pedra, na altura onde quer bater, e solte na faixa clara da barra de força. O jogo mostra quantos milímetros faltam em cada altura.
- Métricas: semelhança com o molde, acabamento, quanto falta tirar, quanto passou do molde, golpes precisos e nota com até três estrelas (60 aprova; 75, 88 e 96 dão estrelas).
- Progressão em 10 níveis: a cada nível o Mestre ensina uma técnica real (ângulo do golpe, máquina de pontos, lixas finas, leitura de veios, olho treinado) e libera moldes novos (coluna, obelisco, cálice, balaústre, vaso, ânfora, peão).
- Regras em `src/molde/moldeData.js` e `src/molde/moldeEngine.js`; tela em `src/molde/Aprendizado.jsx`. A Oficina livre continua igual, na outra aba.

**Limitações do beta:** as obras são formas simplificadas; a transformação detalhada em esculturas reconhecíveis será desenvolvida em seguida. O salvamento é local e não sincroniza entre dispositivos. As ideias documentadas para encomendas, venda e múltiplas profissões representam planejamento, não funcionalidades já implementadas.

## Publicação
O workflow em `.github/workflows/deploy.yml` publica automaticamente o build no GitHub Pages quando houver push na branch `main`. Ative GitHub Pages nas configurações do repositório, selecionando **GitHub Actions** como fonte, se ainda não estiver habilitado.
