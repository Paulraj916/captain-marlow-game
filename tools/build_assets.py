#!/usr/bin/env python3
"""Extract hero/enemy/boss atlases, UI, HUD, and screens from source_art."""
import sys, os, json, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlaslib import *
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
import cv2

NOTES = []  # (frame_name, note)

def note(name, msg):
    NOTES.append((name, msg))
    print(f"  [QA] {name}: {msg}")


def rgba_over_white_or_alpha(path, mode="auto"):
    a = load_rgba(path)
    # If almost no transparency, treat as white/light bg
    if mode == "white" or (mode == "auto" and a[:, :, 3].mean() > 200):
        rgb = a[:, :, :3]
        al = alpha_from_white(rgb, lo=16, hi=52)
        out = np.dstack([rgb, al])
        out = unmultiply_white(out)
        out = defringe(out)
        return out
    out = close_alpha(a, haze=8)
    out = defringe(out)
    return out


# ---------------- Hero ----------------
HERO_LAYOUT = [
    # (y0, y1, groups: list of (anim, count))
    (7, 210, [("idle", 6), ("run", 8)]),
    (236, 457, [("jump", 4), ("attack", 6), ("shoot", 5)]),
    (489, 693, [("hurt", 3), ("death", 6)]),
]


def extract_row_frames(rgba, mask, y0, y1, groups, tag, min_w=6):
    """Return list of (name, crop_rgba) for one row, using column gaps + expected counts."""
    col, fg = col_occupancy(mask, y0, y1, t=0.035)
    # dilate occupancy so thin swords/flashes join their body column
    fg2 = cv2.dilate(fg.astype(np.uint8).reshape(1, -1), np.ones((1, 7), np.uint8)).ravel() > 0
    cl = clusters_from_col(fg2, min_w=min_w)
    if cl:
        widths = [b - a for a, b in cl]
        med = sorted(widths)[len(widths)//2]
        # drop divider crumbs and dust (relative to typical frame width)
        floor = max(min_w, int(med * 0.22), 12)
        cl = [(a, b) for a, b in cl if (b - a) >= floor]
    total = sum(n for _, n in groups)
    # If we can see large gaps between groups, split first
    # Use the N-1 widest interior gaps as group boundaries when we have about the right number
    # Simpler: take the full span and allocate by expected counts after fit_count per-group
    # Find group splits: the largest gaps among clusters, or by relative x if clusters are messy.
    frames = []
    if len(cl) >= total:
        # merge extra tiny ones into neighbours via fit_count on the whole row, then slice groups
        cln = fit_count(cl, col, total, min_w=min_w)
        i = 0
        for anim, n in groups:
            for k in range(n):
                if i >= len(cln):
                    note(f"{tag}-{anim}{k}", "missing frame")
                    break
                a, b = cln[i]; i += 1
                box = _tight_box(mask, y0, y1, a, b)
                crop = _crop_rgba(rgba, box, pad=3)
                frames.append((f"{anim}{k}", crop))
        return frames

    # Too few clusters: try to split the row into group x-ranges using the largest gaps,
    # then fit_count inside each group.
    if not cl:
        note(tag, "no clusters in row")
        return frames
    # If we have about as many clusters as groups, they may be merged groups — split each by count
    # Build gap list
    span0, span1 = cl[0][0], cl[-1][1]
    # Candidate group boundaries: biggest gaps between clusters
    gaps = []
    for i in range(len(cl) - 1):
        gaps.append((cl[i + 1][0] - cl[i][1], cl[i][1], cl[i + 1][0], i))
    gaps.sort(reverse=True)
    n_groups = len(groups)
    # pick n_groups-1 widest gaps, in x order, as splits — but only if gap is reasonably large
    if len(cl) >= n_groups and len(gaps) >= n_groups - 1:
        split_idx = sorted([g[3] for g in gaps[: n_groups - 1]])
        ranges = []
        start = 0
        for si in split_idx:
            ranges.append(cl[start:si + 1])
            start = si + 1
        ranges.append(cl[start:])
        if len(ranges) == n_groups:
            for (anim, n), sub in zip(groups, ranges):
                x0, x1 = sub[0][0], sub[-1][1]
                sub_cl = [(a, b) for a, b in sub]
                parts = fit_count(sub_cl, col, n, min_w=max(4, min_w - 2))
                for k, (a, b) in enumerate(parts):
                    box = _tight_box(mask, y0, y1, a, b)
                    crop = _crop_rgba(rgba, box, pad=3)
                    frames.append((f"{anim}{k}", crop))
            return frames

    # Fallback: even split of the content span into `total` slots, then refine
    parts = split_wide_cluster(col, span0, span1, total)
    i = 0
    for anim, n in groups:
        for k in range(n):
            a, b = parts[i]; i += 1
            box = _tight_box(mask, y0, y1, a, b)
            crop = _crop_rgba(rgba, box, pad=3)
            frames.append((f"{anim}{k}", crop))
    return frames


def _tight_box(mask, y0, y1, x0, x1):
    x0 = max(0, x0); x1 = min(mask.shape[1], x1)
    y0 = max(0, y0); y1 = min(mask.shape[0], y1)
    sub = mask[y0:y1, x0:x1]
    ys, xs = np.where(sub > 0)
    if len(xs) == 0:
        return {"x": x0, "y": y0, "w": max(1, x1 - x0), "h": max(1, y1 - y0)}
    return {"x": int(x0 + xs.min()), "y": int(y0 + ys.min()),
            "w": int(xs.max() - xs.min() + 1), "h": int(ys.max() - ys.min() + 1)}


def _crop_rgba(rgba, box, pad=3):
    h, w = rgba.shape[:2]
    x0 = max(0, box["x"] - pad); y0 = max(0, box["y"] - pad)
    x1 = min(w, box["x"] + box["w"] + pad); y1 = min(h, box["y"] + box["h"] + pad)
    return rgba[y0:y1, x0:x1].copy()

def _is_fragment(crop, med_area):
    area = int((crop[:, :, 3] > 40).sum())
    h, w = crop.shape[:2]
    return area < med_area * 0.22 or (h * w > 0 and area < 180)


def merge_fragments(named, rgba, boxes, tag):
    """named: list of (name, crop); boxes aligned. Merge tiny flashes/weapons into neighbour."""
    if not named:
        return named
    areas = [int((c[:, :, 3] > 40).sum()) for _, c in named]
    med = sorted(areas)[len(areas)//2] or 1
    drop = set()
    for i, ((n, c), area) in enumerate(zip(named, areas)):
        if not _is_fragment(c, med):
            continue
        # nearest non-fragment neighbour
        cand = []
        for j, ((n2, c2), a2) in enumerate(zip(named, areas)):
            if i == j or j in drop or _is_fragment(c2, med):
                continue
            dx = abs((boxes[i]["x"] + boxes[i]["w"]/2) - (boxes[j]["x"] + boxes[j]["w"]/2))
            cand.append((dx, j))
        if not cand:
            continue
        j = min(cand)[1]
        # union boxes and re-crop into j; if this is a muzzle flash, keep both poses via composite later
        u = {
            "x": min(boxes[i]["x"], boxes[j]["x"]),
            "y": min(boxes[i]["y"], boxes[j]["y"]),
            "w": max(boxes[i]["x"]+boxes[i]["w"], boxes[j]["x"]+boxes[j]["w"]) - min(boxes[i]["x"], boxes[j]["x"]),
            "h": max(boxes[i]["y"]+boxes[i]["h"], boxes[j]["y"]+boxes[j]["h"]) - min(boxes[i]["y"], boxes[j]["y"]),
        }
        # For a flash/spark named shoot*, build a composite frame replacing the fragment,
        # and leave the neighbour as-is if we can.
        is_fx = (named[i][0].startswith("shoot") or area < med * 0.12)
        if named[i][0].startswith("shoot") or "shoot" in named[j][0]:
            comp = _crop_rgba(rgba, u, pad=3)
            named[i] = (named[i][0], comp)
            boxes[i] = u
            # don't drop — this becomes the flash frame (body+flash)
            continue
        # otherwise swallow fragment into neighbour and drop fragment
        named[j] = (named[j][0], _crop_rgba(rgba, u, pad=3))
        boxes[j] = u
        drop.add(i)
        print(f"    merge fragment {named[i][0]} -> {named[j][0]}")
    out = [named[i] for i in range(len(named)) if i not in drop]
    return out


def extract_row_frames_banded(rgba, mask, y0, y1, groups, xbands, tag, min_w=6):
    """Split a row using known x-bands for each animation group, then fit counts."""
    col, fg = col_occupancy(mask, y0, y1, t=0.035)
    fg2 = cv2.dilate(fg.astype(np.uint8).reshape(1, -1), np.ones((1, 9), np.uint8)).ravel() > 0
    frames, boxes = [], []
    for anim, n in groups:
        x0, x1 = xbands[anim]
        x0 = max(0, x0); x1 = min(len(col), x1)
        sub_fg = fg2.copy(); sub_fg[:x0] = False; sub_fg[x1:] = False
        cl = clusters_from_col(sub_fg, min_w=min_w)
        if cl:
            widths = [b - a for a, b in cl]
            med = sorted(widths)[len(widths)//2]
            floor = max(min_w, int(med * 0.20), 10)
            cl = [(a, b) for a, b in cl if (b - a) >= floor]
        parts = fit_count(cl, col, n, min_w=max(4, min_w - 2)) if cl else []
        if len(parts) < n and cl:
            # just use what we have
            parts = cl
        for k, (a, b) in enumerate(parts[:n]):
            box = _tight_box(mask, y0, y1, a, b)
            crop = _crop_rgba(rgba, box, pad=3)
            frames.append((f"{anim}{k}", crop))
            boxes.append(box)
        if len(parts) < n:
            note(tag, f"{anim}: wanted {n} got {len(parts)}")
    frames = merge_fragments(frames, rgba, boxes, tag)
    return frames



def pad_anim_frames(named_crops, groups=None):
    """Reindex each anim group 0..n-1 and duplicate the last frame if short."""
    from collections import OrderedDict
    buckets = OrderedDict()
    for n, c in named_crops:
        k = ''.join(ch for ch in n if ch.isalpha())
        buckets.setdefault(k, []).append(c)
    out = []
    want = {"idle": 4, "run": 6, "attack": 5, "hurt": 2, "death": 5,
            "jump": 4, "shoot": 5, "special": 6}
    if groups:
        want.update(dict(groups))
    for k, arr in buckets.items():
        need = max(want.get(k, len(arr)), len(arr))
        while len(arr) < need and arr:
            arr.append(arr[-1].copy())
        for i, c in enumerate(arr):
            out.append((f"{k}{i}", c))
    return out


def build_character_atlas(tex_key, named_crops, out_name, min_stand=160, upscale_to=None, pad=10):
    """Align crops into uniform cells, pack atlas, return meta + cells."""
    groups_guess = None
    # infer wanted counts from names already present + standard sheet layouts
    std = {"idle": None, "run": None, "attack": None, "hurt": None, "death": None,
           "jump": 4, "shoot": 5, "special": 6}
    named_crops = pad_anim_frames(named_crops, groups_guess)
    processed = []
    geoms = []
    for name, crop in named_crops:
        crop = defringe(close_alpha(crop, haze=8))
        tx, fy, minx, miny, maxx, maxy = torso_and_feet(crop)
        stand_h = max(1, fy - miny)
        geoms.append((name, crop, tx, fy, minx, miny, maxx, maxy, stand_h))

    stand_heights = [g[8] for g in geoms if not g[0].startswith("death") and not g[0].startswith("hurt")]
    if not stand_heights:
        stand_heights = [g[8] for g in geoms]
    med_h = float(np.median(stand_heights)) if stand_heights else 64
    factor = 1.0
    if upscale_to is not None:
        factor = upscale_to / med_h
    elif med_h < min_stand:
        factor = min_stand / med_h
    factor = min(max(factor, 1.0), 3.5)
    if factor > 1.05:
        print(f"  upscale {tex_key} x{factor:.2f} (stand {med_h:.0f}px -> {med_h*factor:.0f}px)")
        newg = []
        for name, crop, tx, fy, minx, miny, maxx, maxy, stand_h in geoms:
            crop2 = upscale_rgba(crop, factor)
            tx, fy, minx, miny, maxx, maxy = torso_and_feet(crop2)
            newg.append((name, crop2, tx, fy, minx, miny, maxx, maxy, fy - miny))
        geoms = newg
        med_h = float(np.median([g[8] for g in geoms if not g[0].startswith("death")]))

    # cell size: enough for all swings / death sprawls
    lefts, rights, ups = [], [], []
    death_span = 0
    for name, crop, tx, fy, minx, miny, maxx, maxy, stand_h in geoms:
        lefts.append(tx - minx)
        rights.append(maxx - tx)
        ups.append(fy - miny)
        if name.startswith("death") or name.startswith("special"):
            death_span = max(death_span, (tx - minx), (maxx - tx))
    def pctl(arr, p=92):
        a=sorted(arr)
        return a[min(len(a)-1, int(round((p/100)*(len(a)-1))))]
    span = max(pctl(lefts), pctl(rights), death_span)
    cell_w = int(math.ceil(span * 2 + pad * 2))
    cell_h = int(math.ceil(pctl(ups, 98) + pad * 2 + 6))
    # if something still won't fit, widen
    for name, crop, tx, fy, minx, miny, maxx, maxy, stand_h in geoms:
        need = int(max(tx-minx, maxx-tx)*2 + pad*2)
        if need > cell_w and (name.startswith("death") or name.startswith("special") or name.startswith("attack")):
            cell_w = need
    # even
    if cell_w % 2: cell_w += 1
    if cell_h % 2: cell_h += 1
    feet_at = cell_h - pad
    print(f"  {tex_key} cell {cell_w}x{cell_h} feet_at={feet_at} stand≈{med_h:.0f}")

    cells = {}
    for name, crop, tx, fy, minx, miny, maxx, maxy, stand_h in geoms:
        cell = place_in_cell(crop, tx, fy, cell_w, cell_h, feet_at)
        cells[name] = cell
        q = quality_notes(f"{tex_key}-{name}", crop, tx, fy)
        for m in q:
            note(f"{tex_key}-{name}", m)
        # occupancy
        if (cell[:, :, 3] > 20).mean() < 0.02:
            note(f"{tex_key}-{name}", "almost empty cell")

    png = OUT_ATLAS / f"{out_name}.png"
    js = OUT_ATLAS / f"{out_name}.json"
    size, tw, th = pack_atlas(cells, png, js, f"{out_name}.png", cell_w, cell_h)
    print(f"  packed {out_name}: {tw}x{th}  {size/1024:.1f} KB  {len(cells)} frames")

    # body box from idle0 (or first idle)
    idle = cells["idle0"] if "idle0" in cells else list(cells.values())[0]
    bw, bh, ox, oy = body_from_idle(idle, feet_at, cell_w, cell_h)
    # flash frame for shoot
    flash = detect_flash(cells)
    meta = {
        "cellW": cell_w, "cellH": cell_h, "feetY": feet_at,
        "bodyW": bw, "bodyH": bh, "bodyOx": ox, "bodyOy": oy,
        "standH": int(med_h), "flashFrame": flash,
        "frames": {k: None for k in cells.keys()},  # names only
    }
    return meta, cells


def body_from_idle(idle, feet_at, cell_w, cell_h):
    a = idle[:, :, 3]
    m = (a >= 80).astype(np.uint8)
    # torso band
    y0 = int(feet_at - (feet_at * 0.78))
    y1 = feet_at - 2
    y0 = max(0, y0)
    band = m[y0:y1, :]
    ys, xs = np.where(band > 0)
    if len(xs) == 0:
        bw, bh = 28, int(cell_h * 0.62)
        ox = (cell_w - bw) // 2
        oy = feet_at - bh
        return bw, bh, ox, oy
    # 20-80 percentile width to ignore coat flares a bit
    x_lo = int(np.percentile(xs, 18))
    x_hi = int(np.percentile(xs, 82))
    bw = max(22, x_hi - x_lo)
    bh = max(40, y1 - y0)
    # slightly inset
    bw = int(bw * 0.72)
    bh = int(bh * 0.92)
    ox = (cell_w - bw) // 2
    oy = feet_at - bh
    return int(bw), int(bh), int(ox), int(oy)


def detect_flash(cells):
    best, best_s = 0, 0
    for name, cell in cells.items():
        if not name.startswith("shoot") and not name.startswith("attack"):
            continue
        if not name.startswith("shoot"):
            continue
        rgb, a = cell[:, :, :3], cell[:, :, 3]
        r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
        flash = (a > 80) & (r > 200) & (g > 70) & (b < 90)
        s = int(flash.sum())
        idx = int(name.replace("shoot", "") or 0)
        if s > best_s:
            best_s, best = s, idx
    return best


def extract_hero():
    print("=== HERO ===")
    rgba = rgba_over_white_or_alpha(SRC / "hero_animation_frames.png", mode="alpha")
    mask = mask_from_alpha(rgba, t=36)
    mask = punch_thin_lines(mask, min_len=50, max_thick=3)
    mask = morph_close(mask, 7, 7)
    save(DBG / "hero_work_mask.png", mask * 255)
    crops = []
    for y0, y1, groups in HERO_LAYOUT:
        part = extract_row_frames(rgba, mask, y0, y1, groups, "hero")
        print(f"  row {y0}-{y1}: " + ", ".join(n for n, _ in part))
        crops.extend(part)
    # also extract front portrait from character sheet
    sheet = rgba_over_white_or_alpha(SRC / "hero_character_sheet.png", mode="alpha")
    sm = morph_close(mask_from_alpha(sheet, t=30), 7, 7)
    labels, boxes = components(sm, min_area=2000)
    boxes = merge_boxes(boxes, gap=8)
    boxes.sort(key=lambda b: b["x"])
    print(f"  character sheet figures: {len(boxes)}")
    if len(boxes) >= 2:
        # middle is front
        front = boxes[1] if len(boxes) >= 3 else boxes[0]
        portrait = _crop_rgba(sheet, front, pad=8)
        Image.fromarray(portrait).save(OUT_SCREENS / "p_hero.png", "PNG", optimize=True)
        # bust crop for HUD optional
        h = portrait.shape[0]
        bust = portrait[: int(h * 0.55)]
        Image.fromarray(bust).save(OUT_UI / "p_hero_bust.png", "PNG", optimize=True)
    meta, cells = build_character_atlas("hero", crops, "hero", min_stand=180)
    contact_sheet(cells, SHOTS / "hero_v2_contact_sheet.png", cols=8, cell_scale=0.7)
    contact_sheet(cells, DBG / "hero_contact.png", cols=8, cell_scale=0.7)
    return meta


# ---------------- Enemies ----------------
ENEMY_ROWS = [
    # name, y0, y1
    ("redcoat", 6, 109),
    ("thug", 127, 226),
    ("smuggler", 245, 338),
    ("cultist", 351, 450),
    ("drowned", 462, 553),
    ("skeleton", 564, 662),
    ("ghost", 677, 768),
]
ENEMY_GROUPS = [("idle", 4), ("run", 6), ("attack", 5), ("hurt", 2), ("death", 5)]
# Shared column bands (the 7 rows are a grid). Tuned from occupancy across rows.
ENEMY_XBANDS = {
    "idle": (0, 375),
    "run": (375, 915),
    "attack": (915, 1408),
    "hurt": (1408, 1558),
    "death": (1558, 2048),
}


def extract_enemies():
    print("=== ENEMIES ===")
    raw = load_rgba(SRC / "enemies_animation_frames.png")
    # Most of the sheet is already transparent; ghost needs softer alpha.
    base = close_alpha(raw, haze=6)
    # For ghost row, rebuild alpha from colour distance so the glow remains
    ghost_y0, ghost_y1 = 677, 768
    ghost = base[ghost_y0:ghost_y1].copy()
    # glow pixels may have mid alpha already; lift faint teal
    rgb = ghost[:, :, :3].astype(np.int16)
    al = ghost[:, :, 3].astype(np.int16)
    teal = (rgb[:, :, 1] > 80) & (rgb[:, :, 2] > 80) & (rgb[:, :, 2] >= rgb[:, :, 0] - 10)
    # boost alpha of teal/glow that isn't pure black
    lum = rgb.mean(2)
    glow = teal | ((lum > 20) & (al > 4) & ((rgb.max(2) - rgb.min(2)) > 15))
    al = np.where(glow, np.maximum(al, np.clip(lum * 1.6, 0, 230)), al)
    # still drop near-zero haze
    al = np.where(al < 10, 0, al)
    ghost[:, :, 3] = np.clip(al, 0, 255).astype(np.uint8)
    base[ghost_y0:ghost_y1] = ghost
    rgba = defringe(base)

    # masks: higher threshold for layout, keep soft pixels in crops
    mask = mask_from_alpha(rgba, t=70)
    # ghost mask softer
    mask[ghost_y0:ghost_y1] = (rgba[ghost_y0:ghost_y1, :, 3] >= 28).astype(np.uint8)
    mask = punch_thin_lines(mask, min_len=40, max_thick=3)
    mask = morph_close(mask, 5, 5)
    save(DBG / "enemy_work_mask.png", mask * 255)

    all_meta = {}
    all_cells_preview = {}
    for name, y0, y1 in ENEMY_ROWS:
        print(f" -- {name}")
        crops = extract_row_frames_banded(rgba, mask, y0, y1, ENEMY_GROUPS, ENEMY_XBANDS, name, min_w=8)
        print("    " + ", ".join(n for n, _ in crops))
        if len(crops) != 22:
            note(name, f"expected 22 frames, got {len(crops)}")
        # ghost: don't defringe too hard (already in crop path)
        meta, cells = build_character_atlas(name, crops, name, min_stand=160)
        all_meta[name] = meta
        for k, v in cells.items():
            all_cells_preview[f"{name}-{k}"] = v
        contact_sheet(cells, DBG / f"enemy_{name}_contact.png", cols=8, cell_scale=0.55)
    # combined contact (scaled down)
    contact_sheet(all_cells_preview, SHOTS / "enemies_v2_contact_sheet.png", cols=11, cell_scale=0.4)
    return all_meta


# ---------------- Bosses ----------------
BOSS_V2_ROWS = [
    ("harrow", 8, 250),
    ("zuela", 257, 494),
    ("grimm", 501, 749),
    ("mortlock", 760, 1014),
]
BOSS_GROUPS = [("idle", 4), ("run", 6), ("attack", 6), ("special", 6), ("hurt", 2), ("death", 8)]


def extract_bosses():
    from extract_bosses_v3 import extract_bosses_v3, patch_sprite_meta, TARGETS
    print("=== BOSSES (delegating to v3 sheet) ===")
    bosses = extract_bosses_v3()
    return bosses
    print("=== BOSSES v2 (white) ===")  # noqa: unreachable, kept as reference
    raw = load_rgba(SRC / "bosses_sheet_v2_white.png")
    rgb = raw[:, :, :3]
    # stricter paper key, but keep coloured glow (green hex, cyan ghost)
    al = alpha_from_white(rgb, lo=28, hi=72)
    # boost saturated glow that the distance key might have weakened
    sat = rgb.max(2).astype(np.int16) - rgb.min(2).astype(np.int16)
    glow = (sat > 28) & (al < 200)
    # teal / lime
    teal = (rgb[:, :, 1].astype(int) > 80) & (rgb[:, :, 2].astype(int) > 90)
    lime = (rgb[:, :, 1].astype(int) > 110) & (rgb[:, :, 0].astype(int) < 200)
    al = np.where(glow & (teal | lime), np.maximum(al, np.clip(sat * 2, 0, 230).astype(np.uint8)), al)
    rgba = unmultiply_white(np.dstack([rgb, al]))
    rgba = defringe(rgba, white_lum=220, edge_a=180)
    mask = (rgba[:, :, 3] >= 60).astype(np.uint8)
    mask = punch_thin_lines(mask, min_len=50, max_thick=3)
    save(DBG / "boss_v2_work_mask.png", mask * 255)

    # baseline = darkest high-density horizontal line in the lower part of each row
    lum = rgb.astype(np.int16).mean(2)
    satv = rgb.max(2).astype(np.int16) - rgb.min(2).astype(np.int16)
    dark = ((lum < 150) & (satv < 90)).astype(np.uint8)
    row_dark = dark.mean(1)

    all_meta, preview = {}, {}
    ship_crop = None
    for name, y0, y1 in BOSS_V2_ROWS:
        print(f" -- {name} y{y0}-{y1}")
        lo = y0 + int((y1 - y0) * 0.55)
        band = row_dark[lo:y1]
        if band.size:
            base_y = lo + int(np.argmax(band))
        else:
            base_y = y0 + int((y1 - y0) * 0.82)
        lab = max(y0 + 40, base_y + 3)
        print(f"    baseline y={base_y} crop_to={lab}")
        col, fg = col_occupancy(mask, y0, lab, t=0.05)
        cl = clusters_from_col(fg, min_w=8)
        frame_x0 = int(mask.shape[1] * 0.28)
        if len(cl) >= 3:
            early = []
            for i in range(min(5, len(cl) - 1)):
                early.append((cl[i + 1][0] - cl[i][1], cl[i + 1][0], i))
            early.sort(reverse=True)
            # prefer a gap that starts after x~280 (after portraits)
            cands = [e for e in early if e[1] > 280]
            # pick the first large gap that sits after the portraits (~x 300-700)
            portrait_gaps = [e for e in early if 300 < e[1] < 750 and e[0] > 20]
            if portrait_gaps:
                # the leftmost of those large gaps
                portrait_gaps.sort(key=lambda e: e[1])
                frame_x0 = portrait_gaps[0][1] - 2
            elif cands and cands[0][1] < 750:
                frame_x0 = cands[0][1] - 2
            else:
                frame_x0 = 430
        print(f"    frames start x={frame_x0}")
        rowmask = mask.copy()
        rowmask[:, :frame_x0] = 0
        rowmask[lab:, :] = 0
        rowmask[:y0, :] = 0
        crops = extract_row_frames(rgba, rowmask, y0, lab, BOSS_GROUPS, name, min_w=4)
        print("    " + ", ".join(n for n, _ in crops) + f"  ({len(crops)})")
        if len(crops) != 32:
            note(name, f"expected 32 frames, got {len(crops)}")
        if name == "mortlock":
            for n, c in crops:
                if n.startswith("special") and c.shape[1] > 70:
                    if ship_crop is None or c.shape[1] * c.shape[0] > ship_crop.shape[0] * ship_crop.shape[1]:
                        ship_crop = c
        meta, cells = build_character_atlas(name, crops, name, min_stand=180)
        all_meta[name] = meta
        for k, v in cells.items():
            preview[f"{name}-{k}"] = v
        contact_sheet(cells, DBG / f"boss_{name}_contact.png", cols=8, cell_scale=0.5)

    if ship_crop is not None:
        ship = defringe(close_alpha(ship_crop, 8))
        ys, xs = np.where(ship[:, :, 3] > 20)
        if len(xs):
            ship = ship[ys.min():ys.max()+1, xs.min():xs.max()+1]
        Image.fromarray(ship).save(OUT_UI / "mortlock_ship.png", "PNG", optimize=True)
        print(f"  saved mortlock ship {ship.shape[1]}x{ship.shape[0]}")

    contact_sheet(preview, SHOTS / "bosses_v2_contact_sheet.png", cols=10, cell_scale=0.35)
    return all_meta


def extract_components_on_alpha(rgba, min_area=400, merge_gap=6):
    mask = mask_from_alpha(rgba, t=24)
    mask = morph_close(mask, 5, 5)
    _, boxes = components(mask, min_area=min_area)
    boxes = merge_boxes(boxes, gap=merge_gap)
    return boxes


def extract_ui():
    print("=== TOUCH BUTTONS ===")
    btn = defringe(close_alpha(load_rgba(SRC / "touch_buttons.png"), 8))
    h, w = btn.shape[:2]
    cut = int(h * 0.78)
    work = btn.copy(); work[cut:, :, 3] = 0
    gray = cv2.cvtColor(work[:, :, :3], cv2.COLOR_RGB2GRAY)
    gray[work[:, :, 3] < 40] = 0
    circles = cv2.HoughCircles(gray, cv2.HOUGH_GRADIENT, dp=1.2, minDist=160,
                               param1=70, param2=22, minRadius=88, maxRadius=120)
    pts = []
    if circles is not None:
        for cx, cy, r in circles[0]:
            if ((200 <= cy <= 290) or (500 <= cy <= 590)) and 88 <= r <= 120:
                pts.append((float(cx), float(cy), float(r)))
    # NMS + two rows of 8
    pts.sort(key=lambda p: p[1])
    names_n = ["left", "right", "jump", "attack", "shoot", "pause", "sound", "soundoff"]
    ui_frames = {}
    if len(pts) >= 8:
        # split rows by y gap
        ys = [p[1] for p in pts]
        # two clusters
        import statistics
        mid_y = (min(ys) + max(ys)) / 2
        row1 = sorted([p for p in pts if p[1] < mid_y], key=lambda p: p[0])
        row2 = sorted([p for p in pts if p[1] >= mid_y], key=lambda p: p[0])
        # unique by x (nms 80px)
        def uniq(row):
            out = []
            for p in row:
                if not out or abs(p[0] - out[-1][0]) > 80:
                    out.append(p)
            return out[:8]
        row1, row2 = uniq(row1), uniq(row2)
        print(f"  hough rows {len(row1)} + {len(row2)}")
        # if a row is short, invent from spacing
        def fill_row(row, fallback_y, fallback_r):
            if len(row) >= 8:
                return row[:8]
            if len(row) >= 2:
                xs = [p[0] for p in row]
                spacing = sorted(xs[i+1]-xs[i] for i in range(len(xs)-1))[len(xs)//2]
                x0 = xs[0]
                # maybe first is not x0 of 8
            # even 8 from full width
            xs_all = [w*(i+0.5)/8 for i in range(8)]
            used = []
            for i, tx in enumerate(xs_all):
                near = min(row, key=lambda p: abs(p[0]-tx), default=None) if row else None
                if near and abs(near[0]-tx) < 90 and near not in used:
                    used.append(near)
                    yield near
                else:
                    yield (tx, fallback_y, fallback_r)
        r0 = row1[0][2] if row1 else 105
        y1 = row1[0][1] if row1 else 235
        y2 = row2[0][1] if row2 else 535
        r1 = list(fill_row(row1, y1, r0)) if len(row1) != 8 else row1
        r2 = list(fill_row(row2, y2, r0)) if len(row2) != 8 else row2
        allp = list(r1) + list(r2)
        names = ["btn-" + n for n in names_n] + ["btn-" + n + "-press" for n in names_n]
        for i, (cx, cy, r) in enumerate(allp[:16]):
            # include hanging ribbon
            box = {"x": int(cx-r-16), "y": int(cy-r-16), "w": int(2*r+32), "h": int(2*r+48)}
            crop = defringe(_crop_rgba(btn, box, pad=0))
            # tight crop
            ys, xs = np.where(crop[:, :, 3] > 20)
            if len(xs):
                crop = crop[max(0,ys.min()-2):ys.max()+3, max(0,xs.min()-2):xs.max()+3]
            ui_frames[names[i]] = crop
            print(f"    {names[i]} {crop.shape[1]}x{crop.shape[0]} @({cx:.0f},{cy:.0f},r{r:.0f})")
    else:
        note("buttons", f"hough only found {len(pts)} circles")

    print("=== JOYSTICK ===")
    joy = defringe(close_alpha(load_rgba(SRC / "joystick.png"), 8))
    jboxes = extract_components_on_alpha(joy, min_area=1500, merge_gap=2)
    jboxes.sort(key=lambda b: -b["area"])
    if len(jboxes) >= 2:
        base, knob = jboxes[0], jboxes[1]
        ui_frames["joystick-base"] = defringe(_crop_rgba(joy, base, pad=2))
        ui_frames["joystick-knob"] = defringe(_crop_rgba(joy, knob, pad=2))
        print(f"  base {base['w']}x{base['h']} knob {knob['w']}x{knob['h']}")
    else:
        note("joystick", f"expected 2 parts, got {len(jboxes)}")

    print("=== HUD ===")
    hud = defringe(close_alpha(load_rgba(SRC / "hud.png"), 8))
    mask = (hud[:, :, 3] >= 60).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask, 8)
    hboxes = []
    for i in range(1, n):
        x, y, bw, bh, area = (int(st[i][0]), int(st[i][1]), int(st[i][2]), int(st[i][3]), int(st[i][4]))
        if area > 1500:
            hboxes.append({"x": x, "y": y, "w": bw, "h": bh, "area": area})
    hboxes.sort(key=lambda b: (b["y"], b["x"]))
    print(f"  hud parts: {len(hboxes)}")
    for i, b in enumerate(hboxes):
        print(f"    #{i} x{b['x']} y{b['y']} {b['w']}x{b['h']}")

    classified = {}
    remaining = list(hboxes)
    def take(pred, key):
        cands = [b for b in remaining if pred(b)]
        if not cands:
            return None
        # prefer the most specific (e.g. first match in y,x order)
        b = cands[0]
        remaining.remove(b)
        classified[key] = b
        return b
    # boss bar: widest
    take(lambda b: b["w"] == max(x["w"] for x in hboxes), "hud-boss")
    # player hp: top-left, wide
    take(lambda b: b["y"] < 120 and b["x"] < 200 and b["w"] > 500, "hud-hp")
    # right column by y
    rightish = [b for b in remaining if b["x"] > hud.shape[1] * 0.55]
    rightish.sort(key=lambda b: b["y"])
    for k, b in zip(["hud-gold", "hud-ammo", "hud-lives"], rightish):
        remaining.remove(b)
        classified[k] = b
    plaques = sorted(remaining, key=lambda b: (b["y"] // 80, b["x"]))
    for i, b in enumerate(plaques[:5]):
        classified[f"plaque{i}"] = b

    fill_meta = {}
    for key, b in classified.items():
        crop = defringe(_crop_rgba(hud, b, pad=2))
        if key in ("hud-hp", "hud-boss"):
            crop, finfo = split_health_bar(crop, key)
            fill_meta[key] = finfo
        ui_frames[key] = crop
        print(f"    used {key} {crop.shape[1]}x{crop.shape[0]}")

    def fit_wh(im, max_w, max_h):
        h, w = im.shape[:2]
        sc = min(max_w / max(w, 1), max_h / max(h, 1), 1.0)
        if sc < 0.98:
            nw, nh = max(1, int(round(w * sc))), max(1, int(round(h * sc)))
            im = np.array(Image.fromarray(im).resize((nw, nh), Image.Resampling.LANCZOS))
        return im
    limits = {
        "joystick-base": (256, 256), "joystick-knob": (110, 110),
        "hud-hp": (520, 160), "hud-boss": (640, 220),
        "hud-gold": (220, 80), "hud-ammo": (220, 80), "hud-lives": (220, 110),
    }
    ui_cells = {}
    for k, im in ui_frames.items():
        if k.startswith("btn-"):
            im = fit_wh(im, 148, 168)
        elif k.startswith("plaque"):
            im = fit_wh(im, 380, 160)
        elif k in limits:
            im = fit_wh(im, *limits[k])
        h, w = im.shape[:2]
        cell = np.zeros((h + 4, w + 4, 4), dtype=np.uint8)
        cell[2:2 + h, 2:2 + w] = im
        ui_cells[k] = cell
    pack_ui_atlas(ui_cells, OUT_ATLAS / "ui.png", OUT_ATLAS / "ui.json")
    contact_sheet(ui_cells, DBG / "ui_contact.png", cols=6, cell_scale=0.22)
    return fill_meta, {k: {"w": v.shape[1], "h": v.shape[0]} for k, v in ui_cells.items()}


def split_health_bar(crop, key):
    """Replace red fill with a dark trough; return (frame, fill_info)."""
    r, g, b, a = crop[:, :, 0], crop[:, :, 1], crop[:, :, 2], crop[:, :, 3]
    red = (r > 130) & (g < 90) & (b < 80) & (a > 80)
    frame = crop.copy()
    fill_info = {"x": 0, "y": 0, "w": 0, "h": 0}
    if red.sum() < 40:
        note(key, "could not find red fill")
        return frame, fill_info
    ys, xs = np.where(red)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    # expand to the right for player bar (partial fill) — walk through the dark trough
    # sample trough colour from a red-adjacent dark pixel, or from the right of the slot
    # look right of x1 for a dark recessed slot of similar y
    h, w = crop.shape[:2]
    # scan right along mid y for dark pixels still inside the bar
    midy = (y0 + y1) // 2
    x_end = x1
    for x in range(x1, min(w - 2, x1 + 400)):
        pix = crop[midy, x]
        if pix[3] < 40:
            break
        # still inside a dark recess or residual red
        if pix[0] < 90 and pix[1] < 80 and pix[2] < 80:
            x_end = x + 1
            continue
        if pix[0] > 130 and pix[1] < 90:
            x_end = x + 1
            continue
        # gold/wood frame — stop
        break
    x1_full = max(x1, x_end)
    # trough colour
    trough = np.array([42, 12, 12, 255], dtype=np.uint8)
    # sample from empty part if any
    if x1_full > x1 + 8:
        samp = crop[y0:y1, x1 + 2:x1_full]
        dark = samp[(samp[:, :, 0] < 80) & (samp[:, :, 3] > 80)]
        if len(dark) > 10:
            trough = np.median(dark, axis=0).astype(np.uint8)
    # paint all red pixels + the extended slot mid with trough (keep non-red decorative drips below)
    # only replace inside the bar rectangle, and only red (leave dripping blood if outside the slot)
    slot = frame[y0:y1, x0:x1_full]
    reds = (slot[:, :, 0] > 130) & (slot[:, :, 1] < 90) & (slot[:, :, 2] < 80) & (slot[:, :, 3] > 80)
    slot[reds] = trough
    frame[y0:y1, x0:x1_full] = slot
    # fill texture: rounded red bar the full slot size
    fw, fh = x1_full - x0, y1 - y0
    fill = np.zeros((fh, fw, 4), dtype=np.uint8)
    # use existing red pixels as a 9-slice-ish colour
    red_pix = crop[red]
    color = np.median(red_pix, axis=0).astype(np.uint8) if len(red_pix) else np.array([190, 20, 20, 255], dtype=np.uint8)
    # draw a rounded rect
    fill_im = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    d = ImageDraw.Draw(fill_im)
    rad = max(3, fh // 2 - 1)
    d.rounded_rectangle([0, 0, fw - 1, fh - 1], radius=rad, fill=tuple(int(c) for c in color))
    fill = np.array(fill_im)
    # save fill as its own ui frame via a side channel — store pixels in fill_info by writing a file
    Image.fromarray(fill).save(OUT_UI / f"{key}-fill.png", "PNG", optimize=True)
    fill_info = {"x": x0, "y": y0, "w": fw, "h": fh, "img": f"assets/ui/{key}-fill.png"}
    return frame, fill_info


def pack_ui_atlas(cells, png_path, json_path):
    """Pack frames that have different source sizes (UI)."""
    items = []
    for name, cell in cells.items():
        trim, sx, sy = trim_info(cell, pad=0)
        items.append((name, cell, trim, sx, sy))
    items.sort(key=lambda t: -t[2].shape[0] * t[2].shape[1])
    pad = 2
    area = sum(t[2].shape[0] * t[2].shape[1] for t in items) * 1.3
    side = 256
    while side * side < area and side < 4096:
        side *= 2

    def try_pack(W, H):
        x = pad; y = pad; row_h = 0
        placed = {}
        for name, cell, trim, sx, sy in items:
            th, tw = trim.shape[:2]
            if tw + 2 * pad > W or th + 2 * pad > H:
                return None
            if x + tw + pad > W:
                y += row_h + pad; x = pad; row_h = 0
            if y + th + pad > H:
                return None
            placed[name] = (x, y, tw, th, sx, sy, cell, trim)
            x += tw + pad
            row_h = max(row_h, th)
        return placed, y + row_h + pad

    placed = None
    for W in (side, min(side * 2, 4096), 4096):
        r = try_pack(W, side if side >= 1024 else W)
        if r:
            placed, used_h = r
            used_w = W
            break
        r = try_pack(W, min(W * 2, 4096))
        if r:
            placed, used_h = r
            used_w = W
            break
    if not placed:
        raise RuntimeError("UI atlas pack failed")
    th = int(math.ceil(used_h / 4) * 4)
    atlas = np.zeros((th, used_w, 4), dtype=np.uint8)
    frames_json = {}
    for name, (x, y, w, h, sx, sy, cell, trim) in placed.items():
        atlas[y:y + h, x:x + w] = trim
        ch, cw = cell.shape[:2]
        frames_json[name] = {
            "frame": {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
            "rotated": False,
            "trimmed": True,
            "spriteSourceSize": {"x": int(sx), "y": int(sy), "w": int(w), "h": int(h)},
            "sourceSize": {"w": int(cw), "h": int(ch)},
        }
    Image.fromarray(atlas).save(png_path, "PNG", optimize=True, compress_level=9)
    with open(json_path, "w") as f:
        json.dump({"frames": frames_json, "meta": {
            "app": "captain-marlow-atlas", "version": "1.0", "image": "ui.png",
            "format": "RGBA8888", "size": {"w": int(used_w), "h": int(th)}, "scale": "1"
        }}, f, separators=(",", ":"))
    print(f"  UI atlas {used_w}x{th} {os.path.getsize(png_path)/1024:.1f} KB  {len(frames_json)} frames")


# ---------------- Screens & portraits ----------------
def compress_screen(src, dest_stem, width=1536, q=82):
    im = Image.open(src).convert("RGB")
    w, h = im.size
    if w > width:
        h = int(round(h * width / w)); w = width
        im = im.resize((w, h), Image.Resampling.LANCZOS)
    webp = OUT_SCREENS / f"{dest_stem}.webp"
    jpg = OUT_SCREENS / f"{dest_stem}.jpg"
    im.save(webp, "WEBP", quality=q, method=6)
    im.save(jpg, "JPEG", quality=q, optimize=True)
    print(f"  {dest_stem}: {w}x{h}  webp {os.path.getsize(webp)/1024:.0f}KB  jpg {os.path.getsize(jpg)/1024:.0f}KB")
    return f"assets/screens/{dest_stem}.webp"


def extract_screens():
    print("=== SCREENS & PORTRAITS ===")
    mapping = {
        "screen_title.png": "title",
        "screen_level_complete.png": "level_complete",
        "screen_game_over.png": "game_over",
        "screen_victory.png": "victory",
        "portrait_harrow.png": "p_harrow",
        "portrait_zuela.png": "p_zuela",
        "portrait_grimm.png": "p_grimm",
        "portrait_mortlock.png": "p_mortlock",
    }
    paths = {}
    for src, stem in mapping.items():
        w = 1024 if stem.startswith("p_") else 1536
        q = 84 if stem.startswith("p_") else 82
        paths[stem] = compress_screen(SRC / src, stem, width=w, q=q)
    return paths


def write_meta(hero, enemies, bosses, fill_meta, ui_sizes):
    # scales so hero stand height displays at ~128 px
    def scale_for(meta, target):
        return round(target / max(1, meta["standH"]), 4)

    hero_scale = scale_for(hero, 128)
    # enemies slightly smaller
    out = {
        "hero": {**{k: v for k, v in hero.items() if k != "frames"}, "scale": hero_scale,
                 "anims": _anim_list(hero)},
    }
    for name, m in enemies.items():
        out[name] = {**{k: v for k, v in m.items() if k != "frames"},
                     "scale": scale_for(m, 118), "anims": _anim_list(m)}
    # bosses larger; Grimm biggest
    targets = {"harrow": 168, "zuela": 168, "grimm": 210, "mortlock": 186}
    for name, m in bosses.items():
        out[name] = {**{k: v for k, v in m.items() if k != "frames"},
                     "scale": scale_for(m, targets.get(name, 180)), "anims": _anim_list(m)}
    out["_ui"] = {"fills": fill_meta, "sizes": ui_sizes}
    js = Path("/workspace/pirate-game/public/js/sprite_meta.js")
    js.write_text("window.SPRITE_META = " + json.dumps(out, indent=2) + ";\n")
    print("wrote", js)
    # QA report
    qa = Path("/workspace/pirate-game/tools/qa_notes.json")
    qa.write_text(json.dumps(NOTES, indent=2))
    print(f"QA notes: {len(NOTES)}")
    return out


def _anim_list(meta):
    names = list(meta.get("frames", {}).keys())
    groups = {}
    for n in names:
        k = "".join(c for c in n if c.isalpha() or c == "-")
        groups.setdefault(k, 0)
        groups[k] += 1
    return groups


def main():
    hero = extract_hero()
    enemies = extract_enemies()
    bosses = extract_bosses()
    fill_meta, ui_sizes = extract_ui()
    extract_screens()
    write_meta(hero, enemies, bosses, fill_meta, ui_sizes)
    print("DONE")
    if NOTES:
        print("---- QA ----")
        for n, m in NOTES:
            print(f"  {n}: {m}")


if __name__ == "__main__":
    main()
