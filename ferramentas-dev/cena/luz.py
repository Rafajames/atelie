"""EXR do ambiente -> Radiance .hdr normalizado. uso: python3 luz.py <entrada.exr> <saida.hdr>

A luz é escalada para que uma face branca voltada para a janela principal receba cerca de 1,0 de irradiância/pi.
"""
import sys, numpy as np, bpy

def main():
    e, s = sys.argv[1:3]
    im = bpy.data.images.load(e); w, h = im.size
    a = np.empty(w * h * im.channels, np.float32); im.pixels.foreach_get(a)
    x = a.reshape(h, w, im.channels)[::-1, :, :3].astype(np.float64)
    # direções no espaço do three.js: u=0.5 aponta para +X, u=0.25 para -Z
    u = (np.arange(w) + .5) / w; v = (np.arange(h) + .5) / h
    fi = (u - .5) * 2 * np.pi; th = v * np.pi
    d = np.stack([np.sin(th)[:, None] * np.cos(fi)[None], np.repeat(np.cos(th)[:, None], w, 1), np.sin(th)[:, None] * np.sin(fi)[None]], -1)
    dom = (np.sin(th) * (np.pi / h) * (2 * np.pi / w))[:, None]
    def irr(n):
        n = np.array(n, float); n /= np.linalg.norm(n)
        return (x * (np.clip(d @ n, 0, None) * dom)[..., None]).sum((0, 1)) / np.pi
    x = np.minimum(x, 60)
    k = 1.0 / irr((-1.2, 1.0, .9)).mean()
    x *= k
    for n, v_ in (('janela', (-1.2, 1., .9)), ('cima', (0, 1, 0)), ('frente', (0, 0, 1)), ('direita', (1, 0, 0)), ('fundo', (0, 0, -1)), ('baixo', (0, -1, 0))):
        print(n, irr(v_).round(3))
    print('escala', round(k, 3), 'máx', x.max().round(1))
    o = bpy.data.images.new('luz', w, h, float_buffer=True, alpha=False)
    p = np.ones((h, w, 4), np.float32); p[..., :3] = x[::-1]
    o.pixels.foreach_set(p.ravel()); o.file_format = 'HDR'; o.filepath_raw = s; o.save()
    import os; print('hdr', os.path.getsize(s) // 1024, 'KB')

main()
