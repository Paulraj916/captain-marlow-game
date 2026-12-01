#!/usr/bin/env python3
"""Shared image helpers for atlas / UI extraction."""
from __future__ import annotations
import math, json, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont
import cv2

SRC = Path("/workspace/pirate-game/source_art")
OUT_ATLAS = Path("/workspace/pirate-game/public/assets/atlas")
OUT_UI = Path("/workspace/pirate-game/public/assets/ui")
OUT_SCREENS = Path("/workspace/pirate-game/public/assets/screens")
DBG = Path("/tmp/art_dbg")
SHOTS = Path("/workspace/pirate-game/screenshots")

for p in (OUT_ATLAS, OUT_UI, OUT_SCREENS, DBG, SHOTS, DBG / "frames"):
    p.mkdir(parents=True, exist_ok=True)


def load_rgba(path) -> np.ndarray:
    return np.array(Image.open(path).convert("RGBA"))


def to_img(a: np.ndarray) -> Image.Image:
    if a.dtype != np.uint8:
        a = np.clip(a, 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def save(path, a):
    to_img(a).save(path)


def close_alpha(a: np.ndarray, haze=10) -> np.ndarray:
    """Zero near-transparent haze; keep soft mid alpha."""
    out = a.copy()
    out[:, :, 3] = np.where(out[:, :, 3] < haze, 0, out[:, :, 3])
    return out


def defringe(a: np.ndarray, white_lum=210, edge_a=200) -> np.ndarray:
    """Kill white/light halos on edges; keep saturated FX (flash, magic, glow)."""
    out = a.copy()
    rgb = out[:, :, :3].astype(np.int16)
    al = out[:, :, 3].astype(np.int16)
    lum = rgb.mean(2)
    sat = rgb.max(2) - rgb.min(2)
    edge = (al > 0) & (al < edge_a)
    whiteish = edge & (lum >= white_lum) & (sat < 40)
    # shrink alpha of whitish fringe
    al = np.where(whiteish, (al * 0.15).astype(np.int16), al)
    # colour decontamination toward premultiplied-safe for remaining semi pixels
    semi = (al > 0) & (al < 250)
    af = np.maximum(al, 1) / 255.0
    # if pixel is washed toward white, pull toward neighbour saturated colour later; simple: subtract white * (1-boost)
    wash = semi & (lum > 200) & (sat < 50)
    # already reduced alpha; zero if very washed
    al = np.where(wash & (al < 80), 0, al)
    out[:, :, 3] = np.clip(al, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.where(out[:, :, 3] < 8, 0, out[:, :, 3])
    # clear rgb where alpha 0
    m = out[:, :, 3] == 0
    out[m, :3] = 0
    return out


def alpha_from_white(rgb: np.ndarray, lo=18, hi=55, bg=None, keep_glow=True) -> np.ndarray:
    """Soft alpha from a light/white background. Keeps coloured glow."""
    rgb = rgb[:, :, :3].astype(np.float32)
    if bg is None:
        # robust bg from corners
        h, w = rgb.shape[:2]
        corners = np.concatenate([
            rgb[:8, :8].reshape(-1, 3),
            rgb[:8, -8:].reshape(-1, 3),
            rgb[-8:, :8].reshape(-1, 3),
            rgb[-8:, -8:].reshape(-1, 3),
        ])
        bg = np.median(corners, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(2))
    sat = rgb.max(2) - rgb.min(2)
    # glow: saturated pixels get a boost
    score = np.maximum(dist, sat * (1.4 if keep_glow else 1.0))
    a = np.clip((score - lo) / max(hi - lo, 1) * 255.0, 0, 255)
    return a.astype(np.uint8)


def unmultiply_white(rgba: np.ndarray, bg=None) -> np.ndarray:
    """Decontaminate pixels that were composited over a light background."""
    out = rgba.copy()
    rgb = out[:, :, :3].astype(np.float32)
    a = out[:, :, 3].astype(np.float32) / 255.0
    if bg is None:
        bg = np.array([253, 253, 253], dtype=np.float32)
    else:
        bg = np.array(bg, dtype=np.float32)
    m = a > 0.04
    denom = np.maximum(a, 0.04)[:, :, None]
    rec = (rgb - bg * (1 - a)[:, :, None]) / denom
    rec = np.clip(rec, 0, 255)
    rgb[m] = rec[m]
    out[:, :, :3] = rgb.astype(np.uint8)
    return out


def alpha_from_dark(rgb: np.ndarray, panel, lo=14, hi=40) -> np.ndarray:
    rgb = rgb[:, :, :3].astype(np.float32)
    panel = np.array(panel, dtype=np.float32)
    dist = np.sqrt(((rgb - panel) ** 2).sum(2))
    sat = rgb.max(2) - rgb.min(2)
    score = np.maximum(dist, sat * 1.2)
    a = np.clip((score - lo) / max(hi - lo, 1) * 255.0, 0, 255)
    return a.astype(np.uint8)


def punch_thin_lines(mask: np.ndarray, min_len=40, max_thick=3) -> np.ndarray:
    """Remove thin horizontal/vertical divider / baseline lines from a binary mask."""
    m = (mask > 0).astype(np.uint8)
    h, w = m.shape
    out = m.copy()
    # horizontal lines: rows that are a thin run with small thickness
    row = m.mean(1)
    # also look at run-length of on-pixels in a 1-3px band
    for y in range(h):
        if row[y] < 0.15:
            continue
        # thickness of this line-like row
        # a divider is a nearly-solid thin stroke, often grey, spanning a long x-run
        # We only punch if the on-band height around y is <= max_thick and a long run exists
        y0 = max(0, y - max_thick)
        y1 = min(h, y + max_thick + 1)
        band = m[y0:y1]
        # if this is a real character, many rows around are also on
        neigh = m[max(0, y - 6):min(h, y + 7)].mean(0)
        # skip if thick body
        if m[max(0, y - 4):min(h, y + 5)].mean() > 0.25:
            continue
    # morphological approach: extract long thin lines via opening with a long kernel
    hk = cv2.getStructuringElement(cv2.MORPH_RECT, (min_len, 1))
    vk = cv2.getStructuringElement(cv2.MORPH_RECT, (1, min_len))
    hlines = cv2.morphologyEx(m, cv2.MORPH_OPEN, hk)
    vlines = cv2.morphologyEx(m, cv2.MORPH_OPEN, vk)
    # only punch lines that are thin
    def thin(lines, axis):
        # dilate 1px then leave only if the orthogonal thickness is small
        return lines
    punch = ((hlines > 0) | (vlines > 0)).astype(np.uint8)
    # don't punch if the line is part of a thick object: erode punch where local density is high
    dens = cv2.blur(m.astype(np.float32), (9, 9))
    punch = np.where(dens > 0.35, 0, punch)
    out = np.where(punch > 0, 0, out)
    return out.astype(np.uint8)


def mask_from_alpha(a: np.ndarray, t=40) -> np.ndarray:
    return (a[:, :, 3] >= t).astype(np.uint8) if a.ndim == 3 else (a >= t).astype(np.uint8)


def morph_close(mask: np.ndarray, kx=5, ky=5) -> np.ndarray:
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kx, ky))
    return cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, k)


def components(mask: np.ndarray, min_area=30):
    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    out = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if area < min_area:
            continue
        out.append({"i": i, "x": int(x), "y": int(y), "w": int(w), "h": int(h),
                    "area": int(area), "cx": float(cents[i][0]), "cy": float(cents[i][1])})
    return labels, out


def merge_boxes(boxes, gap=12, x_overlap_gap=18):
    """Merge boxes that are close (detached sword, flash, hat). Greedy union-find."""
    if not boxes:
        return []
    n = len(boxes)
    parent = list(range(n))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    def gap_xy(A, B):
        dx = 0
        if B["x"] > A["x"] + A["w"]:
            dx = B["x"] - (A["x"] + A["w"])
        elif A["x"] > B["x"] + B["w"]:
            dx = A["x"] - (B["x"] + B["w"])
        dy = 0
        if B["y"] > A["y"] + A["h"]:
            dy = B["y"] - (A["y"] + A["h"])
        elif A["y"] > B["y"] + B["h"]:
            dy = A["y"] - (B["y"] + B["h"])
        return dx, dy

    for i in range(n):
        for j in range(i + 1, n):
            dx, dy = gap_xy(boxes[i], boxes[j])
            # close in both axes, or overlapping in x and close in y (hat/sword above)
            if dx <= gap and dy <= gap:
                # avoid merging two full bodies that are just a modest horizontal gap
                # (those are neighbouring frames) — only merge if one is clearly a fragment
                ai, aj = boxes[i]["area"], boxes[j]["area"]
                small = min(ai, aj)
                big = max(ai, aj)
                if small < big * 0.45 or (dx <= gap // 2 and dy <= gap // 2):
                    union(i, j)
                elif dy <= gap and dx == 0:
                    union(i, j)
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(boxes[i])
    merged = []
    for g in groups.values():
        x0 = min(b["x"] for b in g)
        y0 = min(b["y"] for b in g)
        x1 = max(b["x"] + b["w"] for b in g)
        y1 = max(b["y"] + b["h"] for b in g)
        merged.append({
            "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0,
            "area": sum(b["area"] for b in g),
            "cx": (x0 + x1) / 2, "cy": (y0 + y1) / 2,
        })
    merged.sort(key=lambda b: (b["x"], b["y"]))
    return merged


def col_occupancy(mask, y0, y1, t=0.04):
    col = mask[y0:y1].mean(0)
    return col, col > t


def clusters_from_col(fg, min_w=4):
    cl, s = [], None
    for x, v in enumerate(fg):
        if v and s is None:
            s = x
        elif not v and s is not None:
            if x - s >= min_w:
                cl.append((s, x))
            s = None
    if s is not None and len(fg) - s >= min_w:
        cl.append((s, len(fg)))
    return cl


def split_wide_cluster(col, x0, x1, n):
    """Split a wide x-range into n frames at lowest-occupancy interior valleys."""
    if n <= 1:
        return [(x0, x1)]
    segment = col[x0:x1].copy()
    # smooth
    k = max(3, (x1 - x0) // (n * 8) or 3)
    if k % 2 == 0:
        k += 1
    sm = cv2.blur(segment.reshape(1, -1).astype(np.float32), (1, k)).ravel()
    # expected width
    W = (x1 - x0) / n
    bounds = [x0]
    for i in range(1, n):
        target = int(W * i)
        lo = max(4, target - int(W * 0.35))
        hi = min(len(sm) - 4, target + int(W * 0.35))
        if hi <= lo:
            bounds.append(x0 + target)
            continue
        valley = lo + int(np.argmin(sm[lo:hi]))
        bounds.append(x0 + valley)
    bounds.append(x1)
    # ensure strictly increasing
    for i in range(1, len(bounds)):
        if bounds[i] <= bounds[i - 1]:
            bounds[i] = bounds[i - 1] + 2
    return list(zip(bounds[:-1], bounds[1:]))


def fit_count(cl, col, n, min_w=8):
    """Merge or split x-clusters so we have exactly n intervals."""
    cl = [(a, b) for a, b in cl if b - a >= min_w]
    if n <= 0:
        return []
    if not cl:
        return []
    # merge if too many: join smallest gaps first
    while len(cl) > n:
        gaps = [(cl[i + 1][0] - cl[i][1], i) for i in range(len(cl) - 1)]
        gaps.sort()
        i = gaps[0][1]
        cl = cl[:i] + [(cl[i][0], cl[i + 1][1])] + cl[i + 2:]
    # split if too few: split the widest
    while len(cl) < n:
        widths = [(b - a, i) for i, (a, b) in enumerate(cl)]
        widths.sort(reverse=True)
        i = widths[0][1]
        a, b = cl[i]
        mid_n = 2
        parts = split_wide_cluster(col, a, b, mid_n)
        cl = cl[:i] + parts + cl[i + 1:]
    return cl[:n]


def crop_box(a, box, pad=2):
    h, w = a.shape[:2]
    x0 = max(0, box["x"] - pad)
    y0 = max(0, box["y"] - pad)
    x1 = min(w, box["x"] + box["w"] + pad)
    y1 = min(h, box["y"] + box["h"] + pad)
    return a[y0:y1, x0:x1].copy(), (x0, y0)


def torso_and_feet(rgba: np.ndarray):
    """Return (torso_x, feet_y, minx, miny, maxx, maxy) in crop coords."""
    a = rgba[:, :, 3]
    # slightly higher threshold for geometry
    m = (a >= 60).astype(np.uint8)
    if m.sum() < 20:
        m = (a >= 24).astype(np.uint8)
    ys, xs = np.where(m > 0)
    if len(xs) == 0:
        h, w = a.shape
        return w / 2, h - 1, 0, 0, w, h
    minx, maxx = int(xs.min()), int(xs.max())
    miny, maxy = int(ys.min()), int(ys.max())
    feet_y = int(maxy)
    # erode to get torso core
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    core = cv2.erode(m, k, iterations=2)
    # keep the mid-vertical band (not sword tip far right, not hat only)
    hspan = max(maxy - miny, 1)
    y_lo = miny + int(hspan * 0.20)
    y_hi = miny + int(hspan * 0.72)
    band = core.copy()
    band[:y_lo] = 0
    band[y_hi:] = 0
    if band.sum() < 30:
        band = m.copy()
        band[:y_lo] = 0
        band[y_hi:] = 0
    cys, cxs = np.where(band > 0)
    if len(cxs) == 0:
        torso_x = (minx + maxx) / 2
    else:
        torso_x = float(np.median(cxs))
    return float(torso_x), int(feet_y), minx, miny, maxx, maxy


def upscale_rgba(rgba: np.ndarray, factor: float) -> np.ndarray:
    if abs(factor - 1) < 0.01:
        return rgba
    h, w = rgba.shape[:2]
    nw, nh = max(1, int(round(w * factor))), max(1, int(round(h * factor)))
    im = to_img(rgba).resize((nw, nh), Image.Resampling.LANCZOS)
    if factor > 1.2:
        im = im.filter(ImageFilter.UnsharpMask(radius=1.1, percent=70, threshold=2))
    return np.array(im)


def place_in_cell(rgba, torso_x, feet_y, cell_w, cell_h, feet_at):
    """Paste sprite into a uniform cell, torso centered, feet on baseline."""
    cell = np.zeros((cell_h, cell_w, 4), dtype=np.uint8)
    h, w = rgba.shape[:2]
    dst_x = int(round(cell_w / 2 - torso_x))
    dst_y = int(round(feet_at - feet_y))
    # clip
    sx0 = 0 if dst_x >= 0 else -dst_x
    sy0 = 0 if dst_y >= 0 else -dst_y
    sx1 = w if dst_x + w <= cell_w else cell_w - dst_x
    sy1 = h if dst_y + h <= cell_h else cell_h - dst_y
    if sx1 <= sx0 or sy1 <= sy0:
        return cell
    dx0 = dst_x + sx0
    dy0 = dst_y + sy0
    src = rgba[sy0:sy1, sx0:sx1]
    dest = cell[dy0:dy0 + src.shape[0], dx0:dx0 + src.shape[1]]
    # alpha over
    sa = src[:, :, 3:4].astype(np.float32) / 255.0
    dest[:] = (src.astype(np.float32) * sa + dest.astype(np.float32) * (1 - sa)).astype(np.uint8)
    cell[dy0:dy0 + src.shape[0], dx0:dx0 + src.shape[1]] = dest
    return cell


def trim_info(cell: np.ndarray, pad=1):
    a = cell[:, :, 3]
    ys, xs = np.where(a >= 8)
    if len(xs) == 0:
        return cell[0:1, 0:1].copy(), 0, 0
    x0, x1 = max(0, xs.min() - pad), min(cell.shape[1], xs.max() + 1 + pad)
    y0, y1 = max(0, ys.min() - pad), min(cell.shape[0], ys.max() + 1 + pad)
    return cell[y0:y1, x0:x1].copy(), int(x0), int(y0)


def pack_atlas(frames: dict, png_path, json_path, image_name, cell_w, cell_h, max_side=2048):
    """frames: name -> (cell_rgba). Pack trimmed, write Phaser hash JSON."""
    items = []
    for name, cell in frames.items():
        trim, sx, sy = trim_info(cell, pad=1)
        items.append((name, cell, trim, sx, sy))
    # sort tallest first
    items.sort(key=lambda t: -t[2].shape[0])
    pad = 2

    def try_pack(W, H):
        shelves = []  # x, y, h, remaining? use list of (x,y,w,h) free... simple shelf
        # shelf: list of {y, h, x}
        x = pad
        y = pad
        row_h = 0
        placed = {}
        for name, cell, trim, sx, sy in items:
            th, tw = trim.shape[0], trim.shape[1]
            if tw + 2 * pad > W or th + 2 * pad > H:
                return None
            if x + tw + pad > W:
                y += row_h + pad
                x = pad
                row_h = 0
            if y + th + pad > H:
                return None
            placed[name] = (x, y, tw, th, sx, sy, cell, trim)
            x += tw + pad
            row_h = max(row_h, th)
        return placed, y + row_h + pad

    # grow
    area = sum(t[2].shape[0] * t[2].shape[1] for t in items) * 1.35
    side = 256
    while side * side < area:
        side *= 2
    side = min(side, max_side)
    placed = None
    used_w = used_h = side
    for W in (side, min(side * 2, max_side), max_side):
        for H in (side, min(side * 2, max_side), max_side):
            if W * H < area:
                continue
            r = try_pack(W, H)
            if r:
                placed, used_h = r
                used_w = W
                break
        if placed:
            break
    if not placed:
        # last resort 4096
        r = try_pack(4096, 4096)
        if not r:
            raise RuntimeError(f"Cannot pack {len(items)} frames")
        placed, used_h = r
        used_w = 4096

    # crop texture to used size, pad to multiple of 4
    tw = min(used_w, 4096)
    th = min(int(math.ceil(used_h / 4) * 4), 4096)
    atlas = np.zeros((th, tw, 4), dtype=np.uint8)
    frames_json = {}
    for name, (x, y, w, h, sx, sy, cell, trim) in placed.items():
        atlas[y:y + h, x:x + w] = trim
        frames_json[name] = {
            "frame": {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
            "rotated": False,
            "trimmed": True,
            "spriteSourceSize": {"x": int(sx), "y": int(sy), "w": int(w), "h": int(h)},
            "sourceSize": {"w": int(cell_w), "h": int(cell_h)},
            "pivot": {"x": 0.5, "y": 0.5},
        }
    im = to_img(atlas)
    im.save(png_path, "PNG", optimize=True, compress_level=9)
    meta = {
        "app": "captain-marlow-atlas",
        "version": "1.0",
        "image": image_name,
        "format": "RGBA8888",
        "size": {"w": int(tw), "h": int(th)},
        "scale": "1",
    }
    with open(json_path, "w") as f:
        json.dump({"frames": frames_json, "meta": meta}, f, separators=(",", ":"))
    return os.path.getsize(png_path), tw, th


def contact_sheet(frames: dict, path, cols=10, label_h=18, bg=(24, 20, 28, 255), cell_scale=None):
    """frames name -> rgba (already in uniform cells or tight)."""
    if not frames:
        return
    names = list(frames.keys())
    sample = frames[names[0]]
    ch, cw = sample.shape[:2]
    if cell_scale and cell_scale != 1:
        nw, nh = int(cw * cell_scale), int(ch * cell_scale)
        scaled = {k: np.array(to_img(v).resize((nw, nh), Image.Resampling.LANCZOS)) for k, v in frames.items()}
        frames = scaled
        ch, cw = nh, nw
    cols = min(cols, len(names))
    rows = math.ceil(len(names) / cols)
    W = cols * (cw + 4) + 4
    H = rows * (ch + label_h + 4) + 4
    canvas = Image.new("RGBA", (W, H), bg)
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
    except Exception:
        font = ImageFont.load_default()
    for i, name in enumerate(names):
        r, c = divmod(i, cols)
        x = 4 + c * (cw + 4)
        y = 4 + r * (ch + label_h + 4)
        # checker
        tile = 8
        for yy in range(0, ch, tile):
            for xx in range(0, cw, tile):
                if (xx // tile + yy // tile) % 2 == 0:
                    draw.rectangle([x + xx, y + yy, x + min(xx + tile, cw), y + min(yy + tile, ch)], fill=(40, 36, 48, 255))
        fr = to_img(frames[name])
        canvas.alpha_composite(fr, (x, y))
        draw.text((x + 2, y + ch + 1), name, fill=(240, 220, 160, 255), font=font)
    canvas.convert("RGB").save(path, "PNG", optimize=True)
    return path


def quality_notes(name, rgba, torso_x, feet_y):
    notes = []
    a = rgba[:, :, 3]
    h, w = a.shape
    if a.max() < 80:
        notes.append("nearly empty / very faint")
    if a[a > 20].size < 80:
        notes.append("tiny sprite / few opaque pixels")
    # leftover white blob
    rgb = rgba[:, :, :3]
    white = (a > 40) & (rgb[:, :, 0] > 240) & (rgb[:, :, 1] > 240) & (rgb[:, :, 2] > 240)
    if white.mean() > 0.04:
        notes.append("possible leftover white background")
    # hard jagged edge
    if h < 40 or w < 30:
        notes.append("very small source frame (will look soft when upscaled)")
    return notes
