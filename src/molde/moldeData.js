// Dados do modo Aprendizado: moldes, ferramentas de precisão, níveis, técnicas e lições.
// A base real de cada regra está em docs/pesquisa/escultura-em-pedra.md.

// 1 unidade de raio = 150 mm (bloco de 30 cm de largura).
export const MM_PER_UNIT = 150;
export const ROWS = 32;
export const MARGIN = 0.1; // 15 mm: a margem de segurança do desbaste
export const TOLERANCE = 0.014; // ~2 mm: dentro disso conta como "no molde"

// Perfis dos moldes: pontos [altura 0–1, raio 0–1] de baixo para cima.
// A peça é simétrica, como as obras torneadas ou feitas com máquina de pontos.
export const moldes = [
  { id: 'coluna', name: 'Coluna simples', level: 1, height: 2.4, desc: 'Base, fuste e capitel. Ótima para treinar o desbaste.',
    profile: [[0, 0.9], [0.1, 0.9], [0.17, 0.62], [0.8, 0.58], [0.88, 0.85], [1, 0.85]] },
  { id: 'obelisco', name: 'Obelisco', level: 2, height: 2.8, desc: 'Afinando até a ponta. Pede paciência no alto da peça.',
    profile: [[0, 0.85], [0.12, 0.85], [0.15, 0.55], [0.85, 0.32], [1, 0.02]] },
  { id: 'calice', name: 'Cálice', level: 3, height: 2.4, desc: 'Pé largo, haste fina e taça. A haste quebra fácil.',
    profile: [[0, 0.8], [0.08, 0.72], [0.18, 0.28], [0.45, 0.2], [0.6, 0.45], [0.8, 0.78], [1, 0.82]] },
  { id: 'balaustre', name: 'Balaústre', level: 4, height: 2.6, desc: 'A peça clássica das sacadas: bojo embaixo, gargalo em cima.',
    profile: [[0, 0.82], [0.1, 0.82], [0.14, 0.5], [0.35, 0.78], [0.55, 0.55], [0.72, 0.3], [0.86, 0.36], [0.9, 0.82], [1, 0.82]] },
  { id: 'vaso', name: 'Vaso ornamental', level: 5, height: 2.6, desc: 'Curvas suaves e boca aberta.',
    profile: [[0, 0.5], [0.08, 0.5], [0.12, 0.35], [0.4, 0.86], [0.7, 0.55], [0.85, 0.36], [1, 0.66]] },
  { id: 'anfora', name: 'Ânfora', level: 6, height: 2.8, desc: 'Barriga alta e gargalo longo. Exige a máquina de pontos.',
    profile: [[0, 0.12], [0.08, 0.32], [0.45, 0.9], [0.7, 0.5], [0.8, 0.24], [0.94, 0.22], [1, 0.4]] },
  { id: 'peao', name: 'Peão de xadrez', level: 7, height: 2.4, desc: 'Cabeça redonda sobre colar fino. Detalhe e polimento.',
    profile: [[0, 0.88], [0.1, 0.86], [0.18, 0.55], [0.5, 0.34], [0.58, 0.6], [0.62, 0.24], [0.7, 0.42], [0.85, 0.48], [0.97, 0.25], [1, 0.02]] },
];

// Ferramentas do modo molde.
// width: quantas faixas o golpe atinge (desvio da curva). depth: quanto tira num golpe preciso.
// roughFloor: a marca mínima que a ferramenta deixa. smooth: quanto ela alisa a marca anterior.
// ideal: força ideal numa pedra de dureza 3.
export const chisels = [
  { id: 'ponteiro', name: 'Ponteiro', level: 1, width: 1.0, depth: 0.085, roughFloor: 0.85, smooth: 0, ideal: 70, angled: true,
    desc: 'Desbaste. Abre sulcos e tira volume rápido, mas deixa a pedra toda marcada.' },
  { id: 'gradina', name: 'Gradina', level: 2, width: 1.1, depth: 0.04, roughFloor: 0.4, smooth: 0.8, ideal: 55, angled: true,
    desc: 'Cinzel dentado. Cruza os sulcos do ponteiro e derruba as cristas.' },
  { id: 'cinzel', name: 'Cinzel plano', level: 3, width: 0.6, depth: 0.018, roughFloor: 0.22, smooth: 0.55, ideal: 40,
    desc: 'Precisão. Pega uma faixa só e chega no molde sem passar.' },
  { id: 'grosa', name: 'Grosa', level: 4, width: 0.9, depth: 0.005, roughFloor: 0.12, smooth: 0.6, ideal: 35,
    desc: 'Lima grossa. Apaga as marcas do cinzel e prepara para a lixa.' },
  { id: 'lixa', name: 'Lixa d\'água', level: 4, width: 1.2, depth: 0.0012, roughFloor: 0, smooth: 0, ideal: 30,
    desc: 'Do grão grosso ao fino, sem pular nenhum.' },
];

// Grãos de lixa. floor: a aspereza que sobra depois desse grão.
export const grits = [
  { grit: 80, level: 4, floor: 0.09 },
  { grit: 120, level: 4, floor: 0.06 },
  { grit: 220, level: 4, floor: 0.035 },
  { grit: 400, level: 4, floor: 0.02 },
  { grit: 600, level: 7, floor: 0.01 },
  { grit: 1000, level: 7, floor: 0.004 },
  { grit: 1500, level: 7, floor: 0 },
];

// Experiência acumulada para chegar em cada nível (índice = nível - 1).
export const levelXp = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
export const levelTitles = ['Aprendiz', 'Aprendiz', 'Ajudante', 'Ajudante', 'Canteiro', 'Canteiro', 'Escultor', 'Escultor', 'Mestre-escultor', 'Mestre'];

// O que o Mestre ensina em cada nível. Cada técnica vem de prática real (ver docs/pesquisa).
export const techniques = [
  { level: 1, id: 'ponteiro', name: 'Ponteiro e margem', text: 'Desbaste com o ponteiro a uns 30 a 45 graus da superfície, nunca reto. Fique uns 15 mm fora do molde: o que sai da pedra não volta.' },
  { level: 1, id: 'ouvir', name: 'Ler a pedra', text: 'Bata de leve antes de começar. Pedra sã canta; som surdo e abafado denuncia trinca escondida.' },
  { level: 2, id: 'gradina', name: 'Gradina', text: 'Depois do ponteiro, a gradina cruza os sulcos e derruba as cristas. Em pé demais ela machuca a pedra; deitada demais ela pula.' },
  { level: 3, id: 'cinzel', name: 'Cinzel plano', text: 'O cinzel pega pouca pedra por golpe. É com ele que se chega no molde sem passar do ponto.' },
  { level: 4, id: 'lixas', name: 'Grosa e lixas', text: 'A grosa apaga as marcas do cinzel. Depois, lixa d\'água do grão 80 ao 400, um de cada vez. Pular grão deixa riscos que só aparecem com a peça seca.' },
  { level: 5, id: 'angulo', name: 'Ângulo do golpe', text: 'Ferramenta mais em pé tira mais pedra, mas no mármore deixa machucados brancos (stun marks) por baixo da superfície. Deitada tira menos e com mais segurança.' },
  { level: 6, id: 'pontos', name: 'Máquina de pontos', text: 'Como os ateliês clássicos: a agulha mede no modelo e trava no batente; na pedra, você talha até a agulha encostar. Agora você vê a profundidade exata que falta em cada faixa.' },
  { level: 7, id: 'polimento', name: 'Lixas finas e polimento', text: 'Grãos 600, 1000 e 1500 levam o mármore ao brilho. A pedra-sabão fica acetinada, nunca espelhada.' },
  { level: 8, id: 'veios', name: 'Leitura de veios', text: 'Veios são planos de fraqueza. Golpe forte em cima de um veio lasca a peça. Agora os veios aparecem marcados na pedra.' },
  { level: 9, id: 'olho', name: 'Olho treinado', text: 'Trabalhe só olhando a maquete ao lado, sem o molde desenhado por cima. Vale 50% a mais de experiência.' },
  { level: 10, id: 'mestre', name: 'Mestre', text: 'Você domina o ofício. Todas as pedras, moldes e técnicas estão abertos.' },
];

// Lições do Mestre (o tutorial). Cada uma ensina uma ideia, como mandam os bons tutoriais.
// setup prepara a peça; goal verifica a vitória a partir das métricas.
export const lessons = [
  { id: 'ler', kind: 'listen', title: 'Ler a pedra', xp: 50,
    intro: ['Bem-vindo ao ateliê. Antes de qualquer golpe, um escultor escuta a pedra.', 'Bata de leve em cada bloco. Pedra sã canta, com som agudo e limpo. Trinca escondida dá um som surdo, abafado.', 'Escolha um bloco são para trabalhar. E nunca esqueça: óculos, máscara contra o pó e dedos fora da linha do golpe.'] },
  { id: 'golpe', kind: 'carve', title: 'O golpe', xp: 60, molde: 'coluna', material: 'sabao', tools: ['ponteiro'], margin: true,
    intro: ['Segure o dedo sobre a pedra, no lugar onde quer bater. A força sobe e desce.', 'Solte dentro da faixa clara da barra: isso é um golpe preciso.', 'Acerte três golpes precisos seguidos.'],
    goalText: '3 golpes precisos seguidos', goal: m => m.streak >= 3 },
  { id: 'desbaste', kind: 'carve', title: 'Desbaste com ponteiro', xp: 90, molde: 'coluna', material: 'sabao', tools: ['ponteiro'], margin: true,
    intro: ['Agora tire o excesso do bloco com o ponteiro.', 'A faixa tracejada clara é a margem de segurança, 15 mm fora do molde. Leve toda a pedra até ela, mas não entre no molde.', 'Trabalhe a peça inteira por igual, de cima a baixo, em vez de terminar uma parte antes.'],
    goalText: 'Toda a peça na margem (até 4 mm a mais) sem passar do molde', goal: m => m.maxExcessMm <= MARGIN * MM_PER_UNIT + 4 && m.maxOverMm <= 5 },
  { id: 'gradina', kind: 'carve', title: 'Gradina', xp: 80, molde: 'coluna', material: 'sabao', tools: ['ponteiro', 'gradina'], margin: true, start: 'roughed',
    intro: ['O ponteiro deixou a pedra cheia de sulcos e cristas.', 'A gradina, o cinzel de dentes, cruza esses sulcos e deixa a superfície por igual, aproximando do molde.', 'Passe a gradina em toda a peça até o acabamento chegar a 50%.'],
    goalText: 'Acabamento 50% ou mais, sem passar do molde', goal: m => m.finish >= 50 && m.maxOverMm <= 5 },
  { id: 'cinzel', kind: 'carve', title: 'Cinzel no molde', xp: 120, molde: 'coluna', material: 'sabao', tools: ['gradina', 'cinzel'], start: 'clawed',
    intro: ['Faltam poucos milímetros. Agora é o cinzel plano: ele tira pouco por golpe e pega uma faixa só.', 'Toque numa altura para ver quanto ainda falta tirar ali. Golpe leve e preciso, sem pressa.', 'Chegue na semelhança de 92% com o molde.'],
    goalText: 'Semelhança 92% ou mais', goal: m => m.similarity >= 92 },
  { id: 'lixas', kind: 'carve', title: 'Grosa e lixas', xp: 120, molde: 'coluna', material: 'sabao', tools: ['grosa', 'lixa'], start: 'chiseled', maxGrit: 3,
    intro: ['A forma está pronta. Falta a pele da pedra.', 'Passe a grosa para apagar as marcas do cinzel. Depois a lixa d\'água: 80, 120, 220 e 400, nessa ordem.', 'Pular um grão deixa riscos. Chegue em 88% de acabamento.'],
    goalText: 'Acabamento 88% ou mais', goal: m => m.finish >= 88 },
  { id: 'prova', kind: 'carve', title: 'Prova do aprendiz', xp: 150, molde: 'calice', material: 'sabao', tools: ['ponteiro', 'gradina', 'cinzel', 'grosa', 'lixa'], margin: true, maxGrit: 3, graded: true,
    intro: ['Sua primeira obra do começo ao fim: um cálice em pedra-sabão.', 'Desbaste até a margem, aproxime com a gradina, chegue no molde com o cinzel e termine com grosa e lixas.', 'Cuidado com a haste fina. Nota 60 já aprova; acima de 75, 88 e 96 você ganha estrelas.'],
    goalText: 'Nota 60 ou mais', goal: m => m.score >= 60 },
];

export const STAR_CUTS = [75, 88, 96];
export const PASS_SCORE = 60;
