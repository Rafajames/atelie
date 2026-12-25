import sys, time, os
sys.path.insert(0, '.')
import numpy as np, grade as g, gerar, previa
i, trab = sys.argv[1], sys.argv[2]
t = time.time(); gerar.gerar(i, '-', trab); q = np.load(f'{trab}/{i}.npz'); previa.folha(q['v'], q['f'], f'{trab}/pv_{i}.png'); print(time.time() - t)
