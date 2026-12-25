// Obras que o motor revela dentro da pedra.
// Cada arquivo e um gzip de Int8Array com nx*ny*nz valores, indice x + nx*(y + ny*z).
// Valor = distancia com sinal ate a superficie em 1/16 de voxel (negativo = dentro da obra),
// limitada a +-127. O valor nunca e zero. As amostras ficam no CENTRO de cada voxel:
//   x = (i + 0.5 - nx / 2) * h    y = (j + 0.5 - 2) * h    z = (k + 0.5 - nz / 2) * h
// O bloco de pedra mede (nx-4)*h por (ny-4)*h por (nz-4)*h, com a base em y = 0.
// Geradas por ferramentas-dev/obras; fontes e licencas em ferramentas-dev/obras/CREDITOS.md.

export const obras = [
  {
    id: 'vaso-jardim', nome: 'Vaso de jardim', autor: 'Ateliê', epoca: 'à moda clássica',
    texto: 'Gomos na barriga, guirlanda de folhas e duas alças em voluta, no espírito do Vaso Médici. A boca é aberta e as alças são finas: chegue perto delas com golpes curtos.',
    arquivo: 'obras/vaso.bin', nx: 100, ny: 128, nz: 92, h: 0.0045, dificuldade: 3,
    miniatura: 'obras/vaso.webp', fonte: 'Modelado para o Ateliê', licenca: 'Original do projeto',
  },
  {
    id: 'muiraquita', nome: 'Muiraquitã', autor: 'Ateliê, inspirado nos povos do Tapajós', epoca: 'tradição amazônica',
    texto: 'O sapo de pedra verde do baixo Amazonas, amuleto de sorte e proteção. As formas são cheias e redondas, boas para treinar o desbaste antes dos rostos.',
    arquivo: 'obras/muiraquita.bin', nx: 88, ny: 122, nz: 76, h: 0.0045, dificuldade: 1,
    miniatura: 'obras/muiraquita.webp', fonte: 'Modelado para o Ateliê', licenca: 'Original do projeto',
  },
  {
    id: 'onca', nome: 'Onça-pintada', autor: 'Ateliê', epoca: 'fauna da Amazônia',
    texto: 'O maior felino das Américas, deitado em repouso, de cabeça virada para você. Tire o bloco em volta das patas com calma e deixe as rosetas do pelo para o cinzel fino.',
    arquivo: 'obras/onca.bin', nx: 118, ny: 92, nz: 72, h: 0.0045, dificuldade: 2,
    miniatura: 'obras/onca.webp', fonte: 'Modelado para o Ateliê', licenca: 'Original do projeto',
  },
  {
    id: 'davi', nome: 'Busto de Davi', autor: 'Ateliê, inspirado em Michelangelo', epoca: 'original de 1501 a 1504',
    texto: 'Um estudo da cabeça do Davi, com o olhar virado para o lado e os cachos enrolados um a um. Feche bem os volumes do rosto antes de abrir os olhos e a boca: depois de tirada, a pedra não volta.',
    arquivo: 'obras/davi.bin', nx: 86, ny: 128, nz: 90, h: 0.0045, dificuldade: 5,
    miniatura: 'obras/davi.webp', fonte: 'Modelado para o Ateliê sobre a malha humana do MakeHuman', licenca: 'CC0 (MakeHuman) e original do projeto',
  },
  {
    id: 'nefertiti', nome: 'Nefertiti', autor: 'Ateliê, inspirado no busto de Tutmés', epoca: 'original de cerca de 1345 a.C.',
    texto: 'A rainha do Egito com a coroa alta, o pescoço longo e o colar de contas. A coroa se resolve cedo, com planos limpos. O pescoço fino pede golpes leves.',
    arquivo: 'obras/nefertiti.bin', nx: 78, ny: 128, nz: 100, h: 0.0045, dificuldade: 4,
    miniatura: 'obras/nefertiti.webp', fonte: 'Modelado para o Ateliê sobre a malha humana do MakeHuman', licenca: 'CC0 (MakeHuman) e original do projeto',
  },
  {
    id: 'venus', nome: 'Busto de Vênus', autor: 'Ateliê, inspirado na Vênus de Milo', epoca: 'original de cerca de 125 a.C.',
    texto: 'Cabelo repartido em ondas, preso num coque baixo, e um manto que cruza o peito. Comece pelo contorno dos ombros e deixe os sulcos do cabelo para a gradina e o cinzel.',
    arquivo: 'obras/venus.bin', nx: 92, ny: 128, nz: 98, h: 0.0045, dificuldade: 4,
    miniatura: 'obras/venus.webp', fonte: 'Modelado para o Ateliê sobre a malha humana do MakeHuman', licenca: 'CC0 (MakeHuman) e original do projeto',
  },
];

export const obraPorId = (id) => obras.find((o) => o.id === id);
