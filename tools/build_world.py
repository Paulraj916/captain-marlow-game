#!/usr/bin/env python3
"""Extract tileset, items, effects, mid/near parallax; patch weak boss frames."""
from __future__ import annotations
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import atlaslib as A

SRC = A.SRC
OUT_ATLAS = A.OUT_ATLAS
OUT_BG = Path("/workspace/pirate-game/public/assets/bg")
OUT_JS = Path("/workspace/pirate-game/public/js")
DBG = A.DBG / "world"
SHOTS = A.SHOTS
for p in (OUT_ATLAS, OUT_BG, DBG, SHOTS):
    p.mkdir(parents=True, exist_ok=True)

THEMES = ["port", "jungle", "cove", "ghost"]


def close(a, haze=14):
    out = a.copy()
    out[:, :, 3] = np.where(out[:, :, 3] < haze, 0, out[:, :, 3])
    m = out[:, :, 3] == 0
    out[m, :3] = 0
    return out


def trim(a, pad=1):
    al = a[:, :, 3] > 8
    if not al.any():
        return a, (0, 0)
    ys, xs = np.where(al)
    y0, y1 = max(0, ys.min() - pad), min(a.shape[0], ys.max() + 1 + pad)
    x0, x1 = max(0, xs.min() - pad), min(a.shape[1], xs.max() + 1 + pad)
    return a[y0:y1, x0:x1], (x0, y0)


def scale_to(a, max_side=None, factor=None):
    im = Image.fromarray(a)
    if factor:
        w, h = max(1, int(im.width * factor)), max(1, int(im.height * factor))
        im = im.resize((w, h), Image.Resampling.LANCZOS)
    elif max_side and max(im.size) > max_side:
        im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    return np.array(im)


def pack_variable(frames: dict, png_path, json_path, image_name, max_side=2048, pad=2):
    items = sorted(frames.items(), key=lambda kv: (-kv[1].shape[0], -kv[1].shape[1], kv[0]))
    # shelf pack, grow width
    for W in (1024, 1536, 2048, 2560, 4096):
        x = pad
        y = pad
        row_h = 0
        H = pad
        placed = {}
        ok = True
        for name, im in items:
            h, w = im.shape[:2]
            if w + 2 * pad > W:
                ok = False
                break
            if x + w + pad > W:
                y += row_h + pad
                x = pad
                row_h = 0
            placed[name] = (x, y, w, h)
            x += w + pad
            row_h = max(row_h, h)
            H = max(H, y + h + pad)
        if not ok or H > max_side and W < 4096:
            continue
        if H > max_side:
            continue
        canvas = np.zeros((H, W, 4), np.uint8)
        meta_frames = {}
        for name, im in frames.items():
            px, py, w, h = placed[name]
            canvas[py:py + h, px:px + w] = im
            meta_frames[name] = {
                "frame": {"x": int(px), "y": int(py), "w": int(w), "h": int(h)},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": int(w), "h": int(h)},
                "sourceSize": {"w": int(w), "h": int(h)},
            }
        Image.fromarray(canvas).save(png_path, optimize=True)
        json.dump({"frames": meta_frames, "meta": {
            "app": "captain-marlow-atlas", "version": "1.0", "image": image_name,
            "format": "RGBA8888", "size": {"w": int(W), "h": int(H)}, "scale": "1",
        }}, open(json_path, "w"), indent=2)
        print(f"  packed {image_name} {W}x{H}  {png_path.stat().st_size/1024:.0f} KB  {len(frames)} frames")
        return canvas, meta_frames
    raise RuntimeError(f"failed to pack {image_name}")


def cc_boxes(mask, min_area=200):
    lab, n = ndimage.label(mask)
    boxes = []
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < min_area:
            continue
        boxes.append((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1, int(len(xs))))
    boxes.sort(key=lambda b: (b[1] // 8, b[0]))
    return boxes


def crop(a, box, pad=0):
    x0, y0, x1, y1 = box[:4]
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(a.shape[1], x1 + pad), min(a.shape[0], y1 + pad)
    return a[y0:y1, x0:x1].copy()


def walk_y(rgba, frac_lo=0.2, frac_hi=0.8):
    """Y of the walkable surface: first solid (tall) opaque run in central columns."""
    h, w = rgba.shape[:2]
    al = rgba[:, :, 3] > 40
    xs = range(int(w * frac_lo), max(int(w * frac_lo) + 1, int(w * frac_hi)))
    ys = []
    for x in xs:
        col = al[:, x]
        run = 0
        start = None
        for y, v in enumerate(col):
            if v:
                if run == 0:
                    start = y
                run += 1
                if run >= max(10, h // 8):
                    ys.append(start)
                    break
            else:
                run = 0
                start = None
    return int(np.median(ys)) if ys else 0


# ---------------- TILESET ----------------
def extract_tiles():
    print("=== TILESET ===")
    ts = close(A.load_rgba(SRC / "tileset.png"), haze=18)
    frames = {}
    meta = {"themes": {}, "props": []}

    # Manual classification from measured CCs (original sheet coords)
    # ground boxes are merged from adjacent mid-row tiles.
    plan = {
        "port": {
            "ground": [(6, 8, 901, 219)],          # lantern + dock through right post
            "plat": [(932, 124, 1106, 185)],
            "ramp": [(1113, 31, 1527, 218)],
            "extras": [],
        },
        "jungle": {
            "ground": [(11, 234, 651, 425)],       # vine left + grass mid (stop before statue)
            "plat": [(946, 271, 1122, 414)],
            "ramp": [(1114, 238, 1532, 425)],
            "extras": [
                ("ruin-statue", (654, 230, 801, 424)),
                ("ruin-arch", (806, 231, 954, 425)),
            ],
        },
        "cove": {
            "ground": [(6, 440, 652, 637)],        # torch wall + gold rock mid
            "plat": [(950, 492, 1124, 608)],
            "ramp": [(1111, 451, 1532, 637)],
            "extras": [
                ("gold-fall", (655, 440, 842, 637)),
                ("gold-chest", (806, 519, 954, 636)),
            ],
        },
        "ghost": {
            "ground": [(11, 649, 925, 836)],       # lantern + long deck
            "plat": [(941, 738, 1105, 815)],
            "ramp": [(1113, 651, 1529, 837)],
            "extras": [],
        },
    }

    def add(name, box, max_side=None):
        im = crop(ts, box, pad=0)
        im, _ = trim(close(im, 16), pad=1)
        if max_side:
            im = scale_to(im, max_side=max_side)
        if im[:, :, 3].max() < 20:
            print("  skip empty", name)
            return None
        frames[name] = im
        Image.fromarray(im).save(DBG / f"{name}.png")
        return im

    for th, spec in plan.items():
        tm = {}
        g = add(f"{th}-ground", spec["ground"][0])  # debug only; not packed
        wy = walk_y(g) if g is not None else 0
        tm["walkY"] = int(wy)
        tm["groundH"] = int(g.shape[0]) if g is not None else 0
        tm["groundW"] = int(g.shape[1]) if g is not None else 0
        if g is not None:
            mid, mx0, mx1 = pick_repeat_slice(g, wy)
            frames[f"{th}-mid"] = mid
            # drop the full strip from the atlas to save size (we render from caps+mid+fill)
            frames.pop(f"{th}-ground", None)
            tm["midW"] = int(mid.shape[1])
            Image.fromarray(mid).save(DBG / f"{th}-mid.png")
            # left / right caps
            cap = min(220, max(80, g.shape[1] // 5))
            left = g[:, :cap].copy()
            right = g[:, -cap:].copy()
            frames[f"{th}-left"] = left
            frames[f"{th}-right"] = right
            tm["leftW"] = int(left.shape[1])
            tm["rightW"] = int(right.shape[1])
            # fill band below walk line (solid body)
            fy0 = min(g.shape[0] - 8, wy + 18)
            fy1 = min(g.shape[0], fy0 + 48)
            if fy1 - fy0 >= 8:
                # pick a 96px wide solid run
                band = g[fy0:fy1]
                occ = (band[:, :, 3] > 40).mean(0)
                # find a window with high occupancy
                ww = min(96, band.shape[1])
                best, bx = 0, 0
                for x in range(0, band.shape[1] - ww, 8):
                    s = occ[x:x + ww].mean()
                    if s > best:
                        best, bx = s, x
                fill = band[:, bx:bx + ww].copy()
                frames[f"{th}-fill"] = fill
                tm["fillH"] = int(fill.shape[0])
        p = add(f"{th}-plat", spec["plat"][0])
        if p is not None:
            tm["platWalkY"] = int(walk_y(p, 0.15, 0.85))
            tm["platH"] = int(p.shape[0])
            tm["platW"] = int(p.shape[1])
        if spec["ramp"]:
            add(f"{th}-ramp", spec["ramp"][0])
        for name, box in spec["extras"]:
            add(f"{th}-{name}", box)
        meta["themes"][th] = tm
        print(f"  {th}: walkY={tm.get('walkY')} ground={tm.get('groundW')}x{tm.get('groundH')} midW={tm.get('midW')}")

    # props from bottom two rows
    prop_plan = [
        ("crate", (4, 850, 92, 939)),
        ("stone", (109, 850, 202, 940)),
        ("stone2", (218, 851, 310, 941)),
        ("stone-face", (325, 850, 420, 940)),
        ("crate2", (467, 856, 556, 939)),
        ("barrel-prop", (576, 859, 645, 940)),
        ("sack", (658, 865, 741, 938)),
        ("rope", (752, 884, 862, 939)),
        ("anchor", (884, 845, 979, 939)),
        ("chest-prop", (998, 870, 1095, 936)),
        ("torch", (1120, 845, 1173, 937)),
        ("skull-rocks", (1187, 870, 1283, 935)),
        ("rocks", (1291, 851, 1432, 936)),
        ("vines", (1441, 849, 1529, 989)),
        ("shelf", (5, 949, 152, 1015)),
        ("plat-under", (171, 950, 314, 1016)),
        ("arch", (336, 951, 482, 1016)),
        ("arch2", (503, 950, 637, 1016)),
        ("table", (657, 949, 822, 1016)),
        ("bracket", (843, 949, 942, 1016)),
        ("net", (971, 946, 1115, 1018)),
        ("net2", (1148, 943, 1291, 1017)),
        ("ladder", (1334, 942, 1389, 1023)),
    ]
    for name, box in prop_plan:
        im = add(name, box, max_side=160)
        if im is not None:
            meta["props"].append(name)

    pack_variable(frames, OUT_ATLAS / "tiles.png", OUT_ATLAS / "tiles.json", "tiles.png", max_side=2048)
    A.contact_sheet(frames, SHOTS / "tiles_v3_contact_sheet.png", cols=8)
    return meta


def pick_repeat_slice(g, wy):
    """Pick a tileable mid slice between posts (or a central solid window)."""
    h, w = g.shape[:2]
    # occupancy of upper-mid (posts stick up above walk line)
    y0, y1 = max(0, wy - 40), min(h, wy + 8)
    if y1 <= y0:
        y0, y1 = 0, max(8, h // 3)
    occ = (g[y0:y1, :, 3] > 80).mean(0)
    # posts = local peaks
    peaks = []
    for x in range(4, w - 4):
        if occ[x] > 0.55 and occ[x] >= occ[x - 2:x + 3].max():
            if not peaks or x - peaks[-1] > 20:
                peaks.append(x)
    # skip the unique left cap / right end when choosing a repeating bay
    lo, hi = int(w * 0.22), int(w * 0.88)
    peaks = [p for p in peaks if lo <= p <= hi] or peaks
    best = None
    for i in range(len(peaks) - 1):
        for j in range(i + 1, min(i + 3, len(peaks))):
            a, b = peaks[i], peaks[j]
            if 120 <= (b - a) <= 360:
                # prefer later mid-strip bays, avoid the leftmost cap
                score = (b - a) + min(a, w - b) * 0.25
                if best is None or score > best[0]:
                    best = (score, a, b)
    if best:
        _, a, b = best
        # expand slightly to include post width so tiling meets on post centers
        sl = g[:, a:b].copy()
        return sl, a, b
    # fallback: central 200px
    a = max(0, w // 2 - 100)
    b = min(w, a + 200)
    return g[:, a:b].copy(), a, b


# ---------------- ITEMS ----------------
ITEM_NAMES = [
    "coin", "coin-stack", "ruby", "emerald", "sapphire",
    "chest-closed", "chest-open", "potion", "meat", "ammo-pouch",
    "life-hat", "flag", "barrel", "barrel-broken", "heart",
]


def extract_items():
    print("=== ITEMS ===")
    im = close(A.load_rgba(SRC / "items.png"), haze=12)
    boxes = cc_boxes(im[:, :, 3] > 30, min_area=800)
    print(f"  {len(boxes)} boxes")
    # sort reading order: 3 rows x 5
    boxes.sort(key=lambda b: (b[1] // 120, b[0]))
    frames = {}
    sizes = {}
    # merge tiny leftover fragments into the nearest large box (broken-barrel shards)
    large = [b for b in boxes if b[4] >= 2500]
    tiny = [b for b in boxes if b[4] < 2500]
    for tb in tiny:
        # union into nearest large
        cx, cy = (tb[0]+tb[2])/2, (tb[1]+tb[3])/2
        def dist(b):
            bx, by = (b[0]+b[2])/2, (b[1]+b[3])/2
            return (bx-cx)**2 + (by-cy)**2
        j = min(range(len(large)), key=lambda i: dist(large[i]))
        b = list(large[j])
        b[0],b[1],b[2],b[3] = min(b[0],tb[0]), min(b[1],tb[1]), max(b[2],tb[2]), max(b[3],tb[3])
        b[4] += tb[4]
        large[j] = tuple(b)
    boxes = large
    boxes.sort(key=lambda b: (b[1] // 120, b[0]))
    print(f"  merged to {len(boxes)} boxes")
    for i, b in enumerate(boxes):
        name = ITEM_NAMES[i] if i < len(ITEM_NAMES) else f"item{i}"
        fr = crop(im, b, pad=2)
        fr, _ = trim(fr, pad=1)
        fr = scale_to(fr, max_side=160)
        frames[name] = fr
        sizes[name] = {"w": int(fr.shape[1]), "h": int(fr.shape[0])}
        Image.fromarray(fr).save(DBG / f"item_{name}.png")
        print(f"  {name}: {fr.shape[1]}x{fr.shape[0]}")
    pack_variable(frames, OUT_ATLAS / "items.png", OUT_ATLAS / "items.json", "items.png", max_side=1024)
    A.contact_sheet(frames, SHOTS / "items_v3_contact_sheet.png", cols=5)
    return sizes


# ---------------- EFFECTS ----------------
FX_ROWS = [
    ("slash", 5),
    ("muzzle", 4),
    ("hitspark", 4),
    ("goldspark", 5),
    ("greenorb", 4),
    ("cyanorb", 4),
    ("shockwave", 6),
    ("deathsmoke", 8),
]


def extract_effects():
    print("=== EFFECTS ===")
    im = close(A.load_rgba(SRC / "effects.png"), haze=6)  # keep soft glow
    h, w = im.shape[:2]
    # row occupancy to split 8 bands
    occ = (im[:, :, 3] > 12).mean(1)
    # find gaps
    bands, on, s = [], False, 0
    for y, v in enumerate(occ > 0.002):
        if v and not on:
            on, s = True, y
        if not v and on:
            if y - s > 8:
                bands.append((s, y))
            on = False
    if on and h - s > 8:
        bands.append((s, h))
    print("  row bands", bands, "n", len(bands))
    # if not 8, split equally
    if len(bands) != 8:
        # merge tiny / split fat
        print("  WARN unexpected band count, using y clustering")
    frames = {}
    counts = {}
    used = min(8, len(bands))
    for i in range(used):
        name, expect = FX_ROWS[i]
        y0, y1 = bands[i]
        # pad a little
        y0, y1 = max(0, y0 - 1), min(h, y1 + 1)
        row = im[y0:y1]
        boxes = cc_boxes(row[:, :, 3] > 10, min_area=40)
        boxes.sort(key=lambda b: b[0])
        # merge fragments that belong to one frame (vertical bits)
        boxes = merge_close_x(boxes, gap=8)
        print(f"  {name}: {len(boxes)} frames (expect {expect}) y {y0}-{y1}")
        # if too many, keep the largest `expect`
        if len(boxes) > expect:
            boxes = sorted(boxes, key=lambda b: -b[4])[:expect]
            boxes.sort(key=lambda b: b[0])
        # pad by duplicating last if short
        n = 0
        last = None
        for j, b in enumerate(boxes):
            fr = row[b[1]:b[3], b[0]:b[2]]
            fr, _ = trim(fr, pad=1)
            # keep soft alpha; light defringe only on almost-white dust
            fr = scale_to(fr, max_side=220)
            frames[f"{name}{j}"] = fr
            last = fr
            n += 1
            Image.fromarray(fr).save(DBG / f"fx_{name}{j}.png")
        while n < expect and last is not None:
            frames[f"{name}{n}"] = last.copy()
            n += 1
        counts[name] = n
    pack_variable(frames, OUT_ATLAS / "fx.png", OUT_ATLAS / "fx.json", "fx.png", max_side=2048)
    A.contact_sheet(frames, SHOTS / "fx_v3_contact_sheet.png", cols=8)
    return counts


def merge_close_x(boxes, gap=8):
    if not boxes:
        return boxes
    boxes = sorted(boxes, key=lambda b: b[0])
    out = [list(boxes[0])]
    for b in boxes[1:]:
        p = out[-1]
        if b[0] <= p[2] + gap:
            p[0] = min(p[0], b[0])
            p[1] = min(p[1], b[1])
            p[2] = max(p[2], b[2])
            p[3] = max(p[3], b[3])
            p[4] += b[4]
        else:
            out.append(list(b))
    return [tuple(x) for x in out]


# ---------------- PARALLAX ----------------
def key_light_bg(rgb):
    """Turn near-neutral light pixels (baked checker / page bg) transparent, flood from edges."""
    rgb = rgb[:, :, :3].astype(np.int16)
    h, w = rgb.shape[:2]
    mx, mn = rgb.max(2), rgb.min(2)
    sat = mx - mn
    val = mx
    is_bg = (val >= 226) & (sat <= 18)
    # slightly softer candidates
    maybe = (val >= 210) & (sat <= 14)
    # flood from edges
    vis = np.zeros((h, w), np.uint8)
    from collections import deque
    q = deque()
    def push(y, x):
        if 0 <= y < h and 0 <= x < w and not vis[y, x] and (is_bg[y, x] or maybe[y, x]):
            vis[y, x] = 1
            q.append((y, x))
    for x in range(w):
        push(0, x); push(h - 1, x)
    for y in range(h):
        push(y, 0); push(y, w - 1)
    while q:
        y, x = q.popleft()
        # only continue through maybe/is_bg
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            push(y + dy, x + dx)
    alpha = np.where(vis.astype(bool), 0, 255).astype(np.uint8)
    # also punch remaining isolated light-gray (inside holes)
    alpha = np.where(is_bg, 0, alpha)
    out = np.dstack([rgb.astype(np.uint8), alpha])
    # clear rgb where alpha 0
    m = alpha == 0
    out[m, :3] = 0
    return out


def extract_parallax():
    print("=== PARALLAX mid/near from layers_b ===")
    im = np.array(Image.open(SRC / "backgrounds_layers_b.png").convert("RGB"))
    H, W = im.shape[:2]
    rows, cols = 4, 3
    ch, cw = H // rows, W // cols
    meta = {}
    # inset to drop slivers of the neighbouring cell
    inset_l, inset_r = 6, 22
    for r, th in enumerate(THEMES):
        for c, kind in enumerate(("far", "mid", "near")):
            if kind == "far":
                continue  # already have bg_*.jpg
            y0, y1 = r * ch + 2, (r + 1) * ch - 2
            x0, x1 = c * cw + inset_l, (c + 1) * cw - inset_r
            cell = im[y0:y1, x0:x1]
            rgba = key_light_bg(cell)
            rgba, _ = trim(rgba, pad=1)
            # scale so mid/near have useful height on a 540px stage (~1.4x)
            rgba = scale_to(rgba, factor=1.4)
            # floor line ≈ last mostly-opaque row
            occ = (rgba[:, :, 3] > 40).mean(1)
            floor = int(np.where(occ > 0.08)[0][-1]) if (occ > 0.08).any() else rgba.shape[0] - 1
            path = OUT_BG / f"{kind}_{th}.webp"
            Image.fromarray(rgba).save(path, "WEBP", quality=80, method=6, exact=True)
            print(f"  {path.name}: {rgba.shape[1]}x{rgba.shape[0]} floor={floor}  {path.stat().st_size/1024:.0f} KB")
            Image.fromarray(rgba).save(DBG / f"{kind}_{th}.png")
            meta[f"{kind}_{th}"] = {"w": int(rgba.shape[1]), "h": int(rgba.shape[0]), "floor": floor}
    return meta


# ---------------- BOSS FRAME PATCH ----------------
def patch_boss_frames():
    print("=== BOSS FRAME PATCH (v3 sheet — no remaps) ===")
    return []
    remaps = {  # noqa: old v2 remaps, unused
        "harrow": {"special3": "special2"},
        "mortlock": {"death6": "death5"},
        "zuela": {"special3": "special2", "run1": "run0", "attack2": "attack1"},
    }
    notes = []
    for name, mp in remaps.items():
        p = OUT_ATLAS / f"{name}.json"
        data = json.loads(p.read_text())
        fr = data["frames"]
        for bad, good in mp.items():
            if bad in fr and good in fr:
                fr[bad] = json.loads(json.dumps(fr[good]))  # copy rect
                notes.append(f"{name}/{bad} -> {good}")
                print(f"  remap {name}/{bad} -> {good}")
            else:
                print(f"  skip {name}/{bad} (missing)")
        p.write_text(json.dumps(data, indent=2))
    return notes


def main():
    tile_meta = extract_tiles()
    item_sizes = extract_items()
    fx_counts = extract_effects()
    para = extract_parallax()
    notes = patch_boss_frames()
    display = {
        "coin": 34, "coin-stack": 42, "ruby": 36, "emerald": 36, "sapphire": 36,
        "chest-closed": 56, "chest-open": 62, "potion": 44, "meat": 48, "ammo-pouch": 46,
        "life-hat": 52, "flag": 78, "barrel": 50, "barrel-broken": 56, "heart": 64,
    }
    world = {
        "tiles": tile_meta,
        "items": item_sizes,
        "itemDisplay": display,
        "fx": {k: {"n": n, "rate": 16} for k, n in fx_counts.items()},
        "parallax": para,
        "bossRemap": notes,
    }
    # tweaks rates
    world["fx"]["slash"]["rate"] = 20
    world["fx"]["muzzle"]["rate"] = 22
    world["fx"]["hitspark"]["rate"] = 20
    world["fx"]["goldspark"]["rate"] = 16
    world["fx"]["greenorb"]["rate"] = 10
    world["fx"]["cyanorb"]["rate"] = 10
    world["fx"]["shockwave"]["rate"] = 14
    world["fx"]["deathsmoke"]["rate"] = 12
    js = "window.WORLD_META = " + json.dumps(world, indent=2) + ";\n"
    (OUT_JS / "world_meta.js").write_text(js)
    print("wrote world_meta.js")
    print("done")


if __name__ == "__main__":
    main()
