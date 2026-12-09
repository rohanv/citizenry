"""Cut the 3D legend PNGs into layered sprites for the cinematic legend scenes.

Every sprite keeps the full 512x512 canvas (exported at OUT px) so layers stack
pixel-aligned inside the same 36px icon box. Run from repo root:
    python3 scripts/build-legend-sprites.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SRC = 'public/icons'
DST = 'public/icons/anim'
OUT = 192


def load(name):
    return np.asarray(Image.open(f'{SRC}/{name}.png').convert('RGBA')).astype(np.float32)


def hsv(a):
    rgb = a[..., :3] / 255.0
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return sat, mx


def save(arr, name):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
    im.resize((OUT, OUT), Image.LANCZOS).save(f'{DST}/{name}.png', optimize=True)


def feather(mask, r=2.0):
    return np.clip(ndimage.gaussian_filter(mask.astype(np.float32), r), 0, 1)


def split(a, m):
    """Return (inside, outside) layers for a soft mask m in 0..1."""
    inside = a.copy(); inside[..., 3] *= m
    outside = a.copy(); outside[..., 3] *= (1 - m)
    return inside, outside


H, W = 512, 512
yy, xx = np.mgrid[0:H, 0:W]

# ── Fly-tipping: rubbish out of the bag mouth ───────────────────────────
a = load('fly_tipping')
sat, val = hsv(a)
bagish = (val < 0.42) & (sat < 0.3)
trash = (yy < 168) & (xx > 95) & (xx < 365) & ~bagish & (a[..., 3] > 20)
trash = ndimage.binary_opening(trash, iterations=1)
trash = ndimage.binary_closing(trash, iterations=3)
lab, n = ndimage.label(trash)
sizes = ndimage.sum(trash, lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 120])
m = feather(ndimage.binary_dilation(keep, iterations=2), 1.2)
t_in, bag = split(a, m)
# fill the open mouth (inside the bag rim) with deep bag-interior black
mouth = (m > 0.05) & (((xx - 245) / 118.0) ** 2 + ((yy - 140) / 30.0) ** 2 < 1)
bag[mouth, :3] = bag[mouth, :3] * 0 + np.array([22, 22, 24])
bag[mouth, 3] = np.maximum(bag[mouth, 3], 255 * m[mouth] * (a[mouth, 3] / 255))
save(t_in, 'fly_trash'); save(bag, 'fly_bag')

# ── Potholes: lift the cone, patch asphalt with the mirrored left corner ─
a = load('potholes')
sat, val = hsv(a)
box = (xx > 282) & (xx < 424) & (yy > 58) & (yy < 228)
cone = box & ((sat > 0.42) | (val > 0.66)) & (a[..., 3] > 30)
cone = ndimage.binary_closing(cone, iterations=4)
cone = ndimage.binary_fill_holes(cone)
cone = ndimage.binary_dilation(cone, iterations=2)
mc = feather(cone, 1.0)
c_in, _ = split(a, mc)
save(c_in, 'pothole_cone')
mirror = a[:, ::-1].copy()
shift = 512 - 500  # mirror about x=250: borrow the left corner's silhouette
mirror = np.roll(mirror, -shift, axis=1)
# colour from a clean asphalt tile (right of the hole) so no rim artefacts
ty = 250 + (yy - 40) % 80
tx = 340 + (xx - 282) % 76
tile = a[ty, tx]
mirror[..., :3] = tile[..., :3]
patch_m = feather(ndimage.binary_dilation(cone, iterations=6), 3.0)[..., None]
base = a * (1 - patch_m) + mirror * patch_m
save(base, 'pothole_base')

# ── Graffiti: can vs. mist cloud ────────────────────────────────────────
a = load('graffiti')
mist = (xx >= 216) & (yy <= 192)
mm = feather(mist, 1.5)
g_mist, g_can = split(a, mm)
save(g_mist, 'graffiti_mist'); save(g_can, 'graffiti_can')

# ── Pavements: one flagstone piece (right-middle slab) ──────────────────
a = load('damaged_pavements')
poly = [(262, 222), (300, 210), (434, 222), (434, 262), (352, 308), (326, 302), (306, 264)]
pm = Image.new('L', (W, H), 0); ImageDraw.Draw(pm).polygon(poly, fill=255)
pm = np.asarray(pm.filter(ImageFilter.GaussianBlur(0.8))) / 255.0
p_in, _ = split(a, pm)
save(p_in, 'pavement_piece')

# ── Overgrowth: foliage crown above the fence line ──────────────────────
a = load('overgrown_vegetation')
crown_m = feather((yy < 236), 3.0)
crown, _ = split(a, crown_m)
save(crown, 'overgrowth_crown')

# ── Drainage: drop vs. puddle ───────────────────────────────────────────
a = load('flooding_drainage')
drop_m = feather((yy < 326), 1.2)
d_drop, d_pud = split(a, drop_m)
save(d_drop, 'drainage_drop'); save(d_pud, 'drainage_puddle')

# ── Bench: front seat slat vs. frame (gap backfilled with shadow) ───────
a = load('broken_street_furniture')
seat_m = feather((yy >= 247) & (yy <= 305), 1.0)
s_in, frame = split(a, seat_m)
shadow = a.copy(); shadow[..., :3] *= 0.32; shadow[..., 3] *= seat_m
frame = frame.copy()
alpha_f = frame[..., 3:4] / 255.0; alpha_s = shadow[..., 3:4] / 255.0
out_a = alpha_f + alpha_s * (1 - alpha_f)
frame[..., :3] = (frame[..., :3] * alpha_f + shadow[..., :3] * alpha_s * (1 - alpha_f)) / np.maximum(out_a, 1e-6)
frame[..., 3] = out_a[..., 0] * 255
save(s_in, 'bench_seat'); save(frame, 'bench_frame')

# ── Noise: horn vs. printed sound waves ─────────────────────────────────
a = load('noise_antisocial')
sat, val = hsv(a)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
cream = (r > 190) & (g > 160) & (b > 110) & (sat < 0.42)
region = xx >= 358
waves = region & ~cream & (a[..., 3] > 0)
lab, n = ndimage.label(waves)
sizes = ndimage.sum(waves, lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 400])
keep &= (xx >= 362)
wm = feather(ndimage.binary_dilation(keep, iterations=2), 0.8)
n_w, n_h = split(a, wm)
save(n_w, 'noise_waves'); save(n_h, 'noise_horn')
print('ok')
