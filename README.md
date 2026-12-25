# Ateliê — jogo de criação artesanal

Ateliê é um jogo web responsivo, pensado para computador e celular, sobre criação artesanal, escultura, aprendizado de técnicas e desenvolvimento de uma carreira.

O conceito prevê dois modos principais: **criação livre**, em que o jogador inventa e finaliza suas próprias obras, e **carreira**, em que aprende com um mestre, recebe encomendas com referências, produz e vende peças.

O sistema de escultura deverá combinar trabalho manual com controle de força e um modo automático assistido, no qual o jogador pode delegar etapas específicas (como desbaste, olhos ou boca), retomar o controle quando quiser ou solicitar a finalização automática.

## Documentação do projeto
- [Visão de jogo e sistemas](docs/design/visao-de-jogo-e-sistemas.md): decisões conceituais, modos de jogo, etapas de escultura, força, ferramentas, materiais, profissões e expansões futuras.
- [Roadmap](docs/roadmap.md): prioridades do protótipo e evolução planejada.
- [Pesquisa: jogos de escultura parecidos](docs/pesquisa/jogos-de-escultura.md): o que agrada e o que cansa nos jogos do gênero, e como isso virou o Ateliê 0.5.
- [Pesquisa: escultura em pedra](docs/pesquisa/escultura-em-pedra.md): como escultores trabalham de verdade (ferramentas, golpe, máquina de pontos, lixas), jogos parecidos e como isso virou o tutorial e a progressão.

## Protótipo atual

A estrutura inicial foi construída com:
- React + Vite
- Three.js, num motor próprio em `src/atelier/`
- Lucide React
- Salvamento no aparelho: localStorage (galeria, lições, ajustes) e IndexedDB (a pedra da bancada e as fotos)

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
- As características das pedras ficam em `src/data.js`.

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

### Beta 0.5 — martelo e cinzel nas mãos
- Duas mãos seguram o martelo e o cinzel dentro da cena. Arraste na pedra e elas batem ali; arraste fora da pedra para girar. Grosa e lixa trabalham esfregando.
- A pedra é talhada de verdade onde o cinzel encosta: grade de voxels com distância, em `src/atelier/voxels.js`, malha refeita só nos blocos mexidos. Cada ferramenta tira uma forma e deixa uma marca.
- Seis obras novas (vaso de jardim, muiraquitã, onça-pintada, Davi, Nefertiti e Vênus, estas três inspiradas nos originais), o bloco livre e os moldes de torno das lições.
- Cinco pedras com veios que atravessam o bloco, então aparecem certos por dentro. Ateliê com luz de janela, museu para a obra pronta, sons sintetizados.
- Telas novas: Início, Nova obra, Bancada, Resultado, Galeria e Aprendizado. Lições, níveis e galeria das versões anteriores continuam valendo.
- Instalado na tela inicial, o jogo baixa tudo, abre sem internet e troca de versão sozinho.

| Pasta | O que tem |
|---|---|
| `src/atelier/` | motor 3D: pedra, mãos, cenário, partículas, som e regras do golpe |
| `src/ui/` e `src/App.jsx` | telas |
| `src/molde/` | lições, níveis e moldes de torno |
| `public/obras`, `public/modelos`, `public/cena` | obras, mãos e cenário prontos |
| `ferramentas-dev/` | programas que geram esses arquivos, com os créditos de cada fonte |

Abrir o jogo com `?teste` no endereço deixa o motor em `window.at`, para testar pelo console.

**Limitações do beta:** o salvamento é local e não sincroniza entre dispositivos. As ideias documentadas para encomendas, venda e múltiplas profissões representam planejamento, não funcionalidades já implementadas.

## Publicação
O workflow em `.github/workflows/deploy.yml` publica automaticamente o build no GitHub Pages quando houver push na branch `main`. Ative GitHub Pages nas configurações do repositório, selecionando **GitHub Actions** como fonte, se ainda não estiver habilitado.
