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

## Como gerar de novo

```bash
pip install --break-system-packages bpy==5.2.6 scipy trimesh libigl scikit-image fast-simplification
python3 gerar.py <pasta dos .stl> <pasta de trabalho> [id ...]      # grava public/obras/<id>.bin
python3 render.py <pasta de trabalho>/<id>_fino.npz ../../public/obras/<id>.webp 480 600 48 -20
```
