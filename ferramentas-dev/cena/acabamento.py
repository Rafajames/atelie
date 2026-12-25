"""Revelação do panorama: brilho das janelas, poeira no ar, tons e JPEG.

uso: python3 acabamento.py <entrada.exr> <saida.jpg> [exposicao] [kb_max] [largura altura]
"""
import os, sys, math
import numpy as np
import bpy
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom


def ler_exr(f):
    im = bpy.data.images.load(f); w, h = im.size
    a = np.empty(w * h * im.channels, np.float32); im.pixels.foreach_get(a)
    return a.reshape(h, w, im.channels)[::-1, :, :3].copy()


def agx(x):
    """Curva AgX (aproximação de B. Wrensch, MIT): realces suaves, sem estourar a cor."""
    A = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643],
                  [0.0423282422610123, 0.878468636469772, 0.0791661274605434],
                  [0.0423756549057051, 0.0784336, 0.879142973793104]])
    x = np.clip(x @ A.T, 1e-10, None)
    x = np.clip((np.log2(x) + 12.47393) / (4.026069 + 12.47393), 0, 1)
    x2 = x * x; x4 = x2 * x2
    y = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    return y


def agx_fim(y, sat=1.28, pot=1.28, ganho=(1.0, 1.0, 1.0)):
    l = (y @ np.array([.2126, .7152, .0722]))[..., None]
    y = np.clip(y * np.array(ganho), 0, None) ** pot
    l = (y @ np.array([.2126, .7152, .0722]))[..., None]
    y = l + sat * (y - l)
    B = np.array([[1.19687900512017, -0.0980208811401368, -0.0990297440797205],
                  [-0.0528968517574562, 1.15190312990417, -0.0989611768448433],
                  [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]])
    return np.clip(y @ B.T, 0, 1)  # já em espaço de tela (sRGB aproximado)


def poeira(h, w, sem=3, n=520):
    """Grãos de poeira desfocados, mais densos onde passa o sol."""
    r = np.random.default_rng(sem)
    a = np.zeros((h, w), np.float32)
    k = w / 2080
    for _ in range(n):
        lon = r.uniform(-62, 40); lat = r.uniform(-22, 30)
        x = (lon + 65) / 130 * w; y = (50 - lat) / 110 * h
        rad = max(.8, r.gamma(2.2, 1.25) * k); f = r.uniform(.15, 1.0) / (1 + (rad / k / 3.2) ** 1.6)
        x0, x1 = int(max(0, x - rad - 2)), int(min(w, x + rad + 3)); y0, y1 = int(max(0, y - rad - 2)), int(min(h, y + rad + 3))
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d = np.hypot(xx - x, yy - y)
        a[y0:y1, x0:x1] += f * np.clip(rad + .5 - d, 0, 1)
    return a


def main():
    ent, sai = sys.argv[1:3]
    ev = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    kb = int(sys.argv[4]) if len(sys.argv) > 4 else 440
    x = ler_exr(ent) * 2.0 ** ev
    h, w = x.shape[:2]; k = w / 2080
    print('luminância média', float((x @ [.2126, .7152, .0722]).mean()), 'mediana', float(np.median(x @ [.2126, .7152, .0722])))
    # CENTRO < 1 escurece atrás da pedra, para ela se destacar
    ce = float(os.environ.get('CENTRO', 1))
    if ce != 1:
        lon = (np.arange(w) + .5) / w * 130 - 65; lat = 50 - (np.arange(h) + .5) / h * 110
        g = np.exp(-((lon[None] / 17) ** 2 + ((lat[:, None] - 1) / 21) ** 2))
        x *= (1 - (1 - ce) * g)[..., None]
    b = np.minimum(x, 9.0)
    q = b[::4, ::4] if w >= 1000 else b
    esc = w / q.shape[1]
    halo = sum(p * np.stack([gaussian_filter(q[..., c], s * k / esc) for c in range(3)], -1) for s, p in ((10, .05), (40, .035), (130, .035)))
    if q is not b:
        halo = np.stack([zoom(halo[..., c], (h / q.shape[0], w / q.shape[1]), order=1) for c in range(3)], -1)
    x = x * .92 + halo
    # poeira só aparece onde o ar está iluminado
    luz = gaussian_filter((x @ np.array([.2126, .7152, .0722])), 26 * k)
    x += (poeira(h, w) * np.clip(luz * .9, .02, .55))[..., None] * np.array([1.0, .90, .74]) * .42
    y = agx_fim(agx(x), float(os.environ.get('SAT', 1.2)), float(os.environ.get('POT', 1.9)))
    g = np.random.default_rng(1).normal(0, .0035, (h, w, 1))
    im = Image.fromarray((np.clip(y + g, 0, 1) * 255 + .5).astype(np.uint8))
    if len(sys.argv) > 6:
        im = im.resize((int(sys.argv[5]), int(sys.argv[6])), Image.LANCZOS)
    if sai.endswith('.png'):
        im.save(sai); return
    for ql in range(90, 40, -2):
        im.save(sai, quality=ql, optimize=True, progressive=True, subsampling=2)
        if os.path.getsize(sai) <= kb * 1024:
            break
    print('jpeg', ql, os.path.getsize(sai) // 1024, 'KB', im.size)


main()
