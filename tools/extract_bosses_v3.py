#!/usr/bin/env python3
"""Extract boss atlases from bosses_sheet_v3.png (supersedes v2 white sheet)."""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
import cv2

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlaslib import (
    load_rgba, defringe, close_alpha, upscale_rgba, contact_sheet,
    pack_atlas, torso_and_feet, place_in_cell, save,
)
from build_assets import (
    build_character_atlas, split_wide_cluster, fit_count, clusters_from_col,
    col_occupancy, note, SRC, OUT_ATLAS, DBG, SHOTS,
)

OUT_SCREENS = Path("/workspace/pirate-game/public/assets/screens")
GROUPS = [("idle", 4), ("run", 6), ("attack", 6), ("special", 6), ("hurt", 2), ("death", 8)]
# Shared x-bands (after dropping the left hero figure + name banner).
XBANDS = {
    "idle": (220, 400),
    "run": (400, 625),
    "attack": (625, 865),
    "special": (865, 1115),
    "hurt": (1112, 1220),
    "death": (1220, 1536),
}
ROWS = [
    ("harrow", 0, 256),
    ("zuela", 256, 512),
    ("grimm", 512, 768),
    ("mortlock", 768, 1024),
]
TARGETS = {"harrow": 168, "zuela": 168, "grimm": 210, "mortlock": 186}


def body_mask(rgba):
    """Keep character + colourful FX; drop the soft grey token halo."""
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    al = rgba[:, :, 3].astype(np.int16)
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    lum = (r + g + b) // 3
    keep = (al >= 88) | ((sat > 36) & (al >= 26)) | ((lum > 155) & (al >= 40))
    # expand a little so anti-aliased character edges survive
    k = keep.astype(np.uint8)
    k = cv2.dilate(k, np.ones((3, 3), np.uint8))
    return k > 0


def strip_halo(rgba):
    keep = body_mask(rgba)
    out = rgba.copy()
    out[~keep, 3] = 0
    return defringe(close_alpha(out, haze=6))



def drop_edge_slivers(crop, min_frac=0.18):
    """Remove small components glued to the left/right edge (neighbour bleed)."""
    if crop.size == 0:
        return crop
    ink = (crop[:, :, 3] >= 50).astype(np.uint8)
    num, lab, stats, _ = cv2.connectedComponentsWithStats(ink, 8)
    if num <= 2:
        return crop
    areas = stats[1:, cv2.CC_STAT_AREA]
    main = 1 + int(np.argmax(areas))
    main_area = stats[main, cv2.CC_STAT_AREA]
    W = crop.shape[1]
    out = crop.copy()
    for i in range(1, num):
        if i == main:
            continue
        x, y, w, h, area = stats[i]
        touches_edge = x <= 1 or (x + w) >= W - 1
        if touches_edge and area < main_area * min_frac:
            out[lab == i, 3] = 0
    return out


def tight_crop(rgba, mask, y0, y1, x0, x1, pad=3):
    H, W = mask.shape
    x0 = max(0, x0 - pad)
    x1 = min(W, x1 + pad)
    y0 = max(0, y0 - pad)
    y1 = min(H, y1 + pad)
    sub = mask[y0:y1, x0:x1]
    ys, xs = np.where(sub)
    if len(xs) == 0:
        crop = rgba[y0:y1, x0:x1].copy()
        return strip_halo(crop)
    yy0, yy1 = ys.min(), ys.max() + 1
    xx0, xx1 = xs.min(), xs.max() + 1
    # pad after tight
    yy0 = max(0, y0 + yy0 - pad)
    yy1 = min(H, y0 + yy1 + pad)
    xx0 = max(0, x0 + xx0 - pad)
    xx1 = min(W, x0 + xx1 + pad)
    crop = strip_halo(rgba[yy0:yy1, xx0:xx1].copy())
    return drop_edge_slivers(crop)


def split_band(col, fg, x0, x1, n, min_w=8):
    """Split one animation group into n frame x-ranges."""
    sub = np.zeros_like(fg, dtype=bool)
    x0 = max(0, x0)
    x1 = min(len(fg), x1)
    sub[x0:x1] = fg[x0:x1]
    cl = clusters_from_col(sub, min_w=min_w)
    if cl:
        widths = [b - a for a, b in cl]
        med = sorted(widths)[len(widths) // 2]
        floor = max(min_w, int(med * 0.22), 6)
        cl = [(a, b) for a, b in cl if (b - a) >= floor]
    if len(cl) == n:
        return cl
    if cl:
        parts = fit_count(cl, col, n, min_w=max(4, min_w - 2))
        if len(parts) == n:
            return parts
    # even split of occupied span
    if cl:
        span0, span1 = cl[0][0], cl[-1][1]
    else:
        span0, span1 = x0, x1
    return split_wide_cluster(col, span0, span1, n)


def extract_large(rgba, mask, y0, y1, name):
    """Full-body figure at the left of the row (drop the name banner)."""
    band = mask[y0:y1, 0:210]
    ys, xs = np.where(band)
    if len(xs) == 0:
        return None
    xx0, xx1 = max(0, xs.min() - 2), min(210, xs.max() + 3)
    yy0, yy1 = y0 + max(0, ys.min() - 2), y0 + min(band.shape[0], ys.max() + 3)
    crop = strip_halo(rgba[yy0:yy1, xx0:xx1].copy())
    return crop


def punch_labels(rgba):
    """Zero out the gold name/group banners so they cannot leak into crops."""
    out = rgba.copy()
    r, g, b, al = [out[:, :, i].astype(np.int16) for i in range(4)]
    # gold border
    gold = (r > 140) & (g > 100) & (b < 140) & (r > g) & (g > b - 10) & (al > 30)
    # dark brown / burgundy banner fill
    brown = (r > 40) & (r < 140) & (g < 80) & (b < 60) & (r > g + 8) & (al > 30) & ((r - b) > 15)
    # cream/white label text on banners
    cream = (r > 160) & (g > 140) & (b > 90) & (al > 40) & ((r + g + b) > 420)
    lab = gold | brown | cream
    # only in the upper portion of each 256px row (banners live there)
    for row in range(4):
        y0, y1 = row * 256, row * 256 + 140
        # leave the left-side full-body figure alone (gold trim, brown coats)
        band = lab[y0:y1, 215:].astype(np.uint8)
        band = cv2.morphologyEx(band, cv2.MORPH_CLOSE, np.ones((5, 11), np.uint8))
        band = cv2.dilate(band, np.ones((7, 7), np.uint8))
        out[y0:y1, 215:][band > 0, 3] = 0
    return out


def char_y_band(body, y0, y1, x0=400):
    """Return (fy0, fy1) hugging the character strip, below the label band."""
    prof = body[y0:y1, x0:].mean(1)
    # smooth
    if len(prof) > 5:
        k = np.ones(5) / 5
        prof = np.convolve(prof, k, mode="same")
    thr = 0.08
    bands, on = [], False
    for i, v in enumerate(prof):
        if v > thr and not on:
            s = i
            on = True
        elif v <= thr and on:
            bands.append((s, i, i - s, float(prof[s:i].max())))
            on = False
    if on:
        bands.append((s, len(prof), len(prof) - s, float(prof[s:].max())))
    # prefer the lowest reasonably tall band (the actual figures)
    cands = [b for b in bands if b[2] >= 28]
    if not cands:
        cands = bands
    if not cands:
        return y0 + 120, y1 - 8
    # pick the band with the greatest max occupancy near the bottom
    cands.sort(key=lambda b: (b[0], -b[3]))
    best = cands[-1]
    fy0 = y0 + max(0, best[0] - 8)  # a little headroom for hats / FX
    fy1 = y0 + min(y1 - y0, best[1] + 6)
    return fy0, fy1


def extract_bosses_v3():
    print("=== BOSSES v3 ===")
    src = SRC / "bosses_sheet_v3.png"
    raw = close_alpha(load_rgba(src), haze=6)
    rgba = punch_labels(raw.copy())
    body = body_mask(rgba)
    body_raw = body_mask(raw)
    DBG.mkdir(parents=True, exist_ok=True)
    SHOTS.mkdir(parents=True, exist_ok=True)
    OUT_ATLAS.mkdir(parents=True, exist_ok=True)
    OUT_SCREENS.mkdir(parents=True, exist_ok=True)

    # debug overlay
    overlay = rgba.copy()
    all_meta, preview, larges = {}, {}, {}

    for name, y0, y1 in ROWS:
        print(f" -- {name} y{y0}-{y1}")
        fy0, fy1 = char_y_band(body, y0, y1, x0=400)
        print(f"    char band y {fy0}-{fy1} (rel {fy0-y0}-{fy1-y0})")
        col, fg = col_occupancy(body, fy0, fy1, t=0.04)
        # dilate a bit so swords/slashes join their body
        fg2 = cv2.dilate(fg.astype(np.uint8).reshape(1, -1), np.ones((1, 5), np.uint8)).ravel() > 0

        crops = []
        for anim, n in GROUPS:
            bx0, bx1 = XBANDS[anim]
            parts = split_band(col, fg2, bx0, bx1, n, min_w=8)
            if len(parts) != n:
                note(name, f"{anim}: wanted {n} got {len(parts)}")
            for k, (a, b) in enumerate(parts[:n]):
                crop = tight_crop(rgba, body, fy0, fy1, a, b, pad=3)
                crops.append((f"{anim}{k}", crop))
                # debug box
                cv2.rectangle(overlay, (a, fy0), (b, fy1), (0, 255, 80, 255), 1)

        print("    " + ", ".join(n for n, _ in crops) + f"  ({len(crops)})")
        if len(crops) != 32:
            note(name, f"expected 32 frames, got {len(crops)}")

        large = extract_large(raw, body_raw, y0, y1 - 4, name)
        if large is not None:
            larges[name] = large
            Image.fromarray(large).save(DBG / f"boss_v3_{name}_large.png")
            # webp reference for optional use (intro stays on painted square portraits)
            webp = OUT_SCREENS / f"boss_full_{name}.webp"
            Image.fromarray(large).save(webp, "WEBP", quality=86, method=6, exact=True)
            print(f"    large {large.shape[1]}x{large.shape[0]}  {webp.stat().st_size/1024:.0f} KB")

        # If a small idle is nearly empty, swap in a scaled large figure
        if large is not None:
            crops = maybe_boost_idle(crops, large)

        meta, cells = build_character_atlas(name, crops, name, min_stand=180)
        all_meta[name] = meta
        for k, v in cells.items():
            preview[f"{name}-{k}"] = v
        contact_sheet(cells, DBG / f"boss_v3_{name}_contact.png", cols=8, cell_scale=0.7)
        contact_sheet(cells, SHOTS / f"boss_v3_{name}_contact.png", cols=8, cell_scale=0.7)

    save(DBG / "boss_v3_boxes.png", overlay)
    contact_sheet(preview, SHOTS / "bosses_v3_contact_sheet.png", cols=10, cell_scale=0.55)
    contact_sheet(preview, DBG / "bosses_v3_contact_sheet.png", cols=10, cell_scale=0.55)
    print("wrote", SHOTS / "bosses_v3_contact_sheet.png")
    return all_meta


def maybe_boost_idle(crops, large):
    """If idle frames are tiny/empty compared to the large figure, keep small idles
    but the large figure is already saved separately. Always keep the 4 painted idles."""
    return crops


def patch_sprite_meta(bosses):
    js = Path("/workspace/pirate-game/public/js/sprite_meta.js")
    text = js.read_text()
    data = json.loads(text.replace("window.SPRITE_META = ", "").rstrip().rstrip(";").strip())

    def scale_for(meta, target):
        return round(target / max(1, meta["standH"]), 4)

    for name, m in bosses.items():
        entry = {k: v for k, v in m.items() if k != "frames"}
        entry["scale"] = scale_for(m, TARGETS.get(name, 180))
        # anim counts
        names = list(m.get("frames", {}).keys())
        groups = {}
        for n in names:
            k = "".join(c for c in n if c.isalpha() or c == "-")
            groups[k] = groups.get(k, 0) + 1
        entry["anims"] = groups
        data[name] = entry
        print(f"  meta {name}: standH={entry.get('standH')} scale={entry['scale']} "
              f"disp={entry.get('standH', 0)*entry['scale']:.1f} anims={groups}")
    js.write_text("window.SPRITE_META = " + json.dumps(data, indent=2) + ";\n")
    print("updated", js)


def main():
    bosses = extract_bosses_v3()
    patch_sprite_meta(bosses)
    print("DONE v3 bosses")
    return bosses


if __name__ == "__main__":
    main()
