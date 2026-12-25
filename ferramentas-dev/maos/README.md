# Mãos, marreta e cinzéis

Gera `public/modelos/maos.glb`, com as mãos do escultor e as ferramentas do jogo.

## Nós e eixos

Cada nó tem o nome combinado e nenhuma transformação própria; a malha fica dentro dele. 1 unidade = 1 metro, Y para cima.

| Nó | Origem e eixos |
|---|---|
| `Ponteiro`, `Gradina`, `Cinzel` | ponta na origem, corpo em +Y, cabeça batida em y=0,20 |
| `Grosa` | ponta na origem, cabo de madeira entre y=0,14 e y=0,24 |
| `Lixa` | face abrasiva na origem, voltada para -Y |
| `MaoCinzel` | mão esquerda no cinzel, entre y=0,07 e y=0,16. Para a grosa, suba 0,065 em Y |
| `MaoLixa` | mão esquerda sobre o bloco de lixa, mesma origem da `Lixa` |
| `Marreta`, `Maceta` | centro da face que bate na origem, voltada para -Y; cabo saindo para +X |
| `MaoMartelo` | mão direita no cabo, mesma origem da `Marreta` e da `Maceta` |

No contato, a marreta fica com a origem em y=0,20 do cinzel. No celular em pé, gire o grupo da marreta uns -0,6 rad em volta
do eixo do cinzel e incline o cinzel para o jogador, com +Y perto de (-0.05, 0.55, 0.83) no mundo: assim os dois antebraços
entram pelos cantos de baixo da tela.

O aço é metálico e precisa de um mapa de ambiente em `scene.environment`.

## Como gerar

```sh
pip install bpy==5.2.6 scipy pillow
pip download anny==0.6.2 --no-deps && unzip anny-0.6.2-*.whl -d anny   # malha humana CC0 em anny/anny/data/mpfb2
npm install -g @gltf-transform/cli
python3 gerar.py anny/anny/data/mpfb2 maos-cru.glb --res 2048          # cerca de 1 minuto
./compactar.sh maos-cru.glb ../../public/modelos/maos.glb 64
```

- `corpo.py`: lê a malha humana, o esqueleto e os pesos.
- `pega.py`: fecha os dedos em volta do cabo e deforma a mão.
- `cena.py`: posiciona os braços e faz a manga.
- `ferramentas.py`: modela as ferramentas.
- `atlas.py` e `pintura.py`: abrem o UV, assam a oclusão e pintam a textura.
