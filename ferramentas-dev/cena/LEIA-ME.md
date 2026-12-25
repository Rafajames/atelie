# Cenário do ateliê

Gera os arquivos de `public/cena/` no Blender 5.2 (módulo `bpy`, Cycles na CPU).

| Arquivo | O que é | Como usar no three.js |
|---|---|---|
| `fundo.jpg` | Ateliê visto da câmera do jogo. Recorte equiretangular: longitude -65° a +65° (0° = -Z), latitude -60° a +50°, 16 px por grau. | `MeshBasicMaterial` com `toneMapped: false`; os tons já vêm prontos. |
| `fundo-vitrine.jpg` | Galeria de museu, para mostrar a obra pronta. Mesmo recorte. | Igual ao anterior. |
| `luz.hdr` | Luz da sala em 360°, vista de (0, 0,3, 0). O centro da imagem aponta para +X, que é a convenção do three.js. | `EquirectangularReflectionMapping`, sem girar. |
| `bancada.glb` | Nós `Bancada` (tampo em y = -0,036) e `Prato` (raio 0,30, topo em y = 0). Oclusão já assada na cor. | Gire só o `Prato`, em Y. |

A janela ilumina pela esquerda e pela frente; a luminária quente fica à direita e atrás, em (1,42, 0,95, -1,12).

## Refazer

```bash
pip install bpy==5.2.6 scipy pillow
node descompactar.mjs PASTA_DOS_PACOTES ASSETS/glb   # fitout-assets 1.2.0 e open-anatomy-3d 0.1.0, do npm
python3 gessos.py ASSETS          # recorta bustos, torso, mão, pé, crânio e écorché
python3 esbocos.py ASSETS         # desenhos a sanguínea da parede
python3 atelier.py ASSETS sala.exr pano 30 0.75
python3 acabamento.py sala.exr ../../public/cena/fundo.jpg 0.35 440 2080 1760
python3 atelier.py ASSETS luz.exr hdr 96
python3 luz.py luz.exr ../../public/cena/luz.hdr
python3 galeria.py ASSETS galeria.exr 28 0.6
python3 acabamento.py galeria.exr ../../public/cena/fundo-vitrine.jpg 0 300 2080 1760
python3 bancada.py ASSETS bruta.glb && node otimizar.mjs bruta.glb ../../public/cena/bancada.glb 82
```

Créditos e licenças em [CREDITOS.md](CREDITOS.md).
