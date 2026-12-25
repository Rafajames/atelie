# Créditos das obras

Só entra material CC0, domínio público, MIT ou CC BY. As grades em `public/obras/*.bin` e as miniaturas foram feitas a partir destas fontes.

| Obra | Fonte | Autor do modelo 3D | Licença |
| --- | --- | --- | --- |
| Vaso de jardim | `modelos.py` (feito para o Ateliê) | Projeto Ateliê | Original do projeto |
| Muiraquitã | `modelos.py` (feito para o Ateliê) | Projeto Ateliê | Original do projeto |
| Onça-pintada | `modelos.py` (feito para o Ateliê) | Projeto Ateliê | Original do projeto |
| Busto de Davi | `bustos.py`: estudo feito para o Ateliê, inspirado em Michelangelo (não é o escaneamento do original), sobre a malha humana e os alvos do MakeHuman (npm `makehuman-data` 0.0.2) | MakeHuman Team e Projeto Ateliê | CC0 (malha e alvos do MakeHuman) + original do projeto |
| Nefertiti | `bustos.py`: estudo feito para o Ateliê, inspirado no busto de Tutmés (não é o escaneamento do original), sobre a malha do MakeHuman | MakeHuman Team e Projeto Ateliê | CC0 (malha e alvos do MakeHuman) + original do projeto |
| Busto de Vênus | `bustos.py`: estudo feito para o Ateliê, inspirado na Vênus de Milo (não é o escaneamento do original), sobre a malha do MakeHuman | MakeHuman Team e Projeto Ateliê | CC0 (malha e alvos do MakeHuman) + original do projeto |

## MakeHuman

A malha humana e os alvos de forma são do MakeHuman, que os declara CC0: "All core assets are shared under Creative Commons, CC0" (https://static.makehumancommunity.org/about/license.html) e "Targets are CC0 no matter how you got hold of them" (https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html). O crédito não é obrigatório; fica aqui por cortesia: MakeHuman Team.

O pacote npm usado (`makehuman-data` 0.0.2, de 2017) ainda traz no arquivo a licença antiga, AGPL, anterior à mudança de 2020. Nenhum arquivo do pacote entra no repositório nem no jogo: só as formas finais, já esculpidas.

## Escaneamentos conferidos para uma próxima versão

Todos CC0 no Wikimedia Commons, que recusou os downloads em 25/12/2026 (erro 429): cabeça do Davi (SMK KAS2232), Vênus de Milo (SMK KAS434), cavalo de Marco Aurélio (SMK KAS1133-2), busto de Nefertiti (Scan the World), águia de Fontainebleau (KIRI Engine), leão de Al-Lat (Georges Dahdouh, #NEWPALMYRA). `escaneados.py` já sabe preparar um .stl.

## Como gerar de novo

```bash
pip install --break-system-packages bpy==5.2.6 scipy trimesh libigl scikit-image fast-simplification
npm pack makehuman-data@0.0.2 && tar xzf makehuman-data-0.0.2.tgz && export MAKEHUMAN=$PWD/package   # so para os bustos
python3 gerar.py <pasta dos .stl> <pasta de trabalho> [id ...]      # grava public/obras/<id>.bin
python3 previa.py <pasta de trabalho>/<id>.npz folha.png            # seis vistas, em segundos
python3 render.py <pasta de trabalho>/<id>_fino.npz ../../public/obras/<id>.webp 480 600 40 -20
```
