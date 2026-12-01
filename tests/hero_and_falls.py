#!/usr/bin/env python3
"""Hero facing (pixel-checked vs atlas art) and pit-fall respawn tests."""
import io, json, os
from pathlib import Path
from PIL import Image
import numpy as np

SHOTS = os.environ.get('PG_SHOTS', '/workspace/pirate-game/screenshots/')
os.makedirs(SHOTS, exist_ok=True)
HERO_ATLAS = Path('/workspace/pirate-game/public/assets/atlas/hero.png')
HERO_JSON = Path('/workspace/pirate-game/public/assets/atlas/hero.json')
_HERO_SHEET = None
_HERO_FRAMES = None

def hero_frames():
    global _HERO_SHEET, _HERO_FRAMES
    if _HERO_FRAMES is None:
        _HERO_FRAMES = json.loads(HERO_JSON.read_text())['frames']
        _HERO_SHEET = Image.open(HERO_ATLAS).convert('RGBA')
    return _HERO_FRAMES

def hero_frame(name):
    hero_frames()
    fr = _HERO_FRAMES[name]['frame']
    return _HERO_SHEET.crop((fr['x'], fr['y'], fr['x'] + fr['w'], fr['y'] + fr['h']))

def isolate_sprite(with_hero, without_hero):
    a = np.array(with_hero.convert('RGBA'))
    b = np.array(without_hero.convert('RGBA'))
    if a.shape != b.shape:
        return with_hero, 0
    d = np.abs(a[:, :, :3].astype(np.int16) - b[:, :, :3].astype(np.int16)).sum(axis=2)
    mask = d > 28
    out = np.zeros_like(a)
    out[mask] = a[mask]
    out[:, :, 3] = np.where(mask, 255, 0).astype(np.uint8)
    return Image.fromarray(out), int(mask.sum())

def mae_masked(crop, frame):
    fw, fh = frame.size
    cw, ch = crop.size
    scale = min(cw / max(1, fw), ch / max(1, fh)) * 0.92
    nw, nh = max(1, int(fw * scale)), max(1, int(fh * scale))
    fr = frame.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    canvas.paste(fr, ((cw - nw) // 2, max(0, ch - nh - 8)), fr)
    a = np.array(crop.convert('RGBA'), dtype=np.int16)
    b = np.array(canvas, dtype=np.int16)
    mask = (b[:, :, 3] > 80) & (a[:, :, 3] > 40)
    if int(mask.sum()) < 80:
        mask = b[:, :, 3] > 80
    if int(mask.sum()) < 80:
        return 999.0
    diff = np.abs(a[:, :, :3] - b[:, :, :3])
    return float(diff[mask].mean())

def visual_faces_right(crop, frame_name):
    """True if the screenshot matches unflipped (right-facing) hero art better than flipped art."""
    fr = hero_frame(frame_name)
    unflipped = mae_masked(crop, fr)
    flipped = mae_masked(crop, fr.transpose(Image.FLIP_LEFT_RIGHT))
    return unflipped < flipped, unflipped, flipped

RESUME = r'''() => {
  const s = PG.scene;
  if (!s) return false;
  try {
    if (s.sys.isPaused()) s.scene.resume();
    const ui = s.scene.get('UI');
    if (ui && ui.pauseC && ui.togglePause) ui.togglePause();
    if (s.time) s.time.paused = false;
    if (s.physics && s.physics.world) s.physics.world.resume();
    if (s.anims && s.anims.resumeAll) s.anims.resumeAll();
  } catch (e) {}
  return true;
}'''

SETUP = r'''() => {
  const s = PG.scene;
  if (!s || !s.hero) return null;
  try {
    if (s.sys.isPaused()) s.scene.resume();
    const ui = s.scene.get('UI');
    if (ui && ui.pauseC && ui.togglePause) ui.togglePause();
    if (s.time) s.time.paused = false;
    if (s.physics && s.physics.world) s.physics.world.resume();
  } catch (e) {}
  Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
  let span = s.L.ground[0];
  for (const g of s.L.ground) { if ((g[1]-g[0]) >= 700 && g[0] < 2000) { span = g; break; } }
  const [x0, x1, gy] = span;
  const mid = Math.round((x0 + x1) / 2);
  (s.enemies || []).forEach(e => {
    e.dead = true;
    if (e.sp && e.sp.active) { try { e.sp.destroy(); } catch (err) {} }
  });
  s.enemies = [];
  if (s.shots) { (s.shots || []).forEach(sh => { if (sh && sh.destroy) sh.destroy(); }); s.shots = []; }
  s.hero.inv = 0; s.hero.hp = s.hero.maxHp; s.hero.dead = false;
  s.hero.sp.setVisible(true).setAlpha(1).setPosition(mid, gy - 100).setVelocity(0, 0);
  if (s.boss && s.boss.sp && s.boss.sp.body) {
    s.boss.active = false; s.boss.dead = true;
    s.boss.sp.setVisible(false);
    s.boss.sp.body.enable = false;
    s.boss.sp.x = -2000;
  }
  s.cameras.main.stopFollow();
  s.cameras.main.centerOn(mid, 300);
  return { x0, x1, gy, mid, w: x1 - x0 };
}'''

HERO_POSE = r'''(spec) => {
  const s = PG.scene, h = s.hero, sp = h.sp;
  Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
  s.god = false; s.over = false; s._pitFall = false;
  h.dead = false; h.inv = 0; h.hurtT = 0; h.atkT = 0; h.shootT = 0; h.lock = 0;
  h.prev = { jump: false, attack: false, shoot: false };
  if (sp.body) { sp.body.enable = true; sp.body.allowGravity = true; }
  let span = s.L.ground[0];
  for (const g of s.L.ground) { if ((g[1]-g[0]) >= 700 && g[0] < 2000) { span = g; break; } }
  const [x0, x1, gy] = span;
  const mid = Math.round((x0 + x1) / 2);
  (s.enemies || []).forEach(e => { e.dead = true; if (e.sp && e.sp.active) { try { e.sp.destroy(); } catch (err) {} } });
  s.enemies = [];
  if (s.boss && s.boss.sp && s.boss.sp.body) { s.boss.active = false; s.boss.dead = true; s.boss.sp.setVisible(false); s.boss.sp.body.enable = false; s.boss.sp.x = -2000; }
  const face = spec.side === 'right' ? 1 : -1;
  h.face = face;
  const x = mid;
  const y = gy - 100;
  sp.setVisible(true).setAlpha(1).setPosition(x, y).setVelocity(0, 0);
  s.cameras.main.stopFollow();
  s.cameras.main.centerOn(x, 300);
  const st = spec.state;
  if (st === 'run') {
    Ctl.right = face > 0; Ctl.left = face < 0;
    sp.setVelocityX(face * 240);
    sp.play('hero-run', true);
  } else if (st === 'idle') {
    sp.setVelocity(0, 0);
    sp.play('hero-idle', true);
  } else if (st === 'jump') {
    Ctl.right = face > 0; Ctl.left = face < 0;
    sp.setVelocity(face * 80, -420);
    sp.anims.stop(); sp.setFrame('jump1');
  } else if (st === 'fall') {
    Ctl.right = face > 0; Ctl.left = face < 0;
    sp.setPosition(x, gy - 160).setVelocity(face * 40, 200);
    sp.anims.stop(); sp.setFrame('jump3');
  } else if (st === 'sword') {
    h.atkT = 0.4; h.swing = (h.swing || 0) + 1;
    sp.play('hero-attack');
  } else if (st === 'pistol') {
    h.ammo = 6; h.shootT = -0.2; h._shot = false; h.atkT = 0; h.lock = 0;
    Ctl.shoot = true;
  } else if (st === 'hurt') {
    h.hurtT = 0.4; h.inv = 0;
    sp.play('hero-hurt', true);
  }
  return { x, y, gy, face: h.face, flipX: !!sp.flipX, frame: sp.frame && sp.frame.name };
}'''

FREEZE_CENTER = r'''() => {
  const s = PG.scene, h = s.hero, sp = h.sp;
  Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
  if (sp.body) sp.setVelocity(0, 0);
  s.cameras.main.stopFollow();
  s.cameras.main.centerOn(sp.x, Math.min(300, sp.y - 40));
  return { x: sp.x, y: sp.y };
}'''

HERO_INFO = r'''() => {
  const s = PG.scene, h = s.hero, sp = h.sp, cam = s.cameras.main;
  const canvas = s.game.canvas;
  const r = canvas.getBoundingClientRect();
  const sx = r.width / (typeof GAME_W === 'number' ? GAME_W : (window.GAME_W || r.width));
  const sy = r.height / 540;
  const scrX = r.left + (sp.x - cam.scrollX) * sx;
  const scrY = r.top + (sp.y - cam.scrollY) * sy;
  return {
    face: h.face, flipX: !!sp.flipX,
    vx: Math.round(sp.body ? sp.body.velocity.x : 0),
    vy: Math.round(sp.body ? sp.body.velocity.y : 0),
    x: Math.round(sp.x), y: Math.round(sp.y),
    frame: (sp.frame && (sp.frame.name || sp.frame.textureFrame)) || '',
    anim: sp.anims && sp.anims.currentAnim && sp.anims.currentAnim.key,
    scrX, scrY, sx, sy, cw: r.width, ch: r.height, left: r.left, top: r.top,
    dead: !!h.dead, hp: h.hp
  };
}'''

SHOT_CHECK = r'''() => {
  const s = PG.scene, h = s.hero;
  const last = (s.shots || []).filter(sh => sh.owner === 'hero').slice(-1)[0];
  return {
    face: h.face,
    shotVx: last ? last.vx : null,
    shotX: last ? last.img.x : null,
    heroX: h.sp.x
  };
}'''

STRIKE_BOX = r'''() => {
  const h = PG.scene.hero, f = h.face;
  const x0 = f > 0 ? h.sp.x - 5 : h.sp.x - 96, x1 = f > 0 ? h.sp.x + 96 : h.sp.x + 5;
  const mid = (x0 + x1) / 2;
  return { face: f, mid, heroX: h.sp.x, onFacingSide: f > 0 ? mid > h.sp.x : mid < h.sp.x };
}'''

async def crop_hero(page, info, path=None, pad=110):
    vp = page.viewport_size or {'width': 1366, 'height': 768}
    w, h = vp['width'], vp['height']
    box = {
        'x': min(w - 20, max(0, info['scrX'] - pad)),
        'y': min(h - 20, max(0, info['scrY'] - pad - 30)),
        'width': pad * 2,
        'height': pad * 2 + 20,
    }
    box['width'] = min(box['width'], w - box['x'])
    box['height'] = min(box['height'], h - box['y'])
    raw = await page.screenshot(clip=box)
    im = Image.open(io.BytesIO(raw)).convert('RGBA')
    if path:
        im.save(path)
    return im

async def isolated_crop(page, info, path):
    with_h = await crop_hero(page, info)
    await page.evaluate('() => { if (PG.scene && PG.scene.hero) PG.scene.hero.sp.setVisible(false); }')
    await page.wait_for_timeout(40)
    without = await crop_hero(page, info)
    await page.evaluate('() => { if (PG.scene && PG.scene.hero) PG.scene.hero.sp.setVisible(true).setAlpha(1); }')
    iso, n = isolate_sprite(with_h, without)
    if n < 80:
        iso = with_h
    iso.save(path)
    return iso, n

async def run_hero_facing(page):
    fails = []
    frames = {
        'idle': 'idle0', 'run': 'run2', 'jump': 'jump1', 'fall': 'jump3',
        'sword': 'attack2', 'pistol': 'shoot2', 'hurt': 'hurt0',
    }
    wait_ms = {'idle': 280, 'run': 420, 'jump': 180, 'fall': 160, 'sword': 240, 'pistol': 320, 'hurt': 200}
    known = hero_frames()
    for state, fr in frames.items():
        for side in ('right', 'left'):
            await page.evaluate(SETUP)
            await page.evaluate(HERO_POSE, {'state': state, 'side': side})
            await page.wait_for_timeout(wait_ms[state])
            info = await page.evaluate(HERO_INFO)
            print('HERO', state, side, {k: info[k] for k in ('face', 'flipX', 'vx', 'vy', 'frame', 'anim', 'x', 'y')})
            want_right = (side == 'right')
            if want_right and info['flipX']:
                fails.append(f'hero {state} {side}: flipX should be false (atlas faces right) {info}')
            if (not want_right) and (not info['flipX']):
                fails.append(f'hero {state} {side}: flipX should be true when facing left {info}')
            if state == 'run' and abs(info['vx']) >= 8:
                sgn = 1 if info['vx'] > 0 else -1
                if (sgn > 0) != want_right:
                    fails.append(f'hero {state} {side}: vx={info["vx"]} does not match side')
            if state == 'run':
                await page.screenshot(path=SHOTS + ('hero_facing_right.png' if side == 'right' else 'hero_facing_left.png'))
            await page.evaluate(FREEZE_CENTER)
            await page.wait_for_timeout(60)
            info = await page.evaluate(HERO_INFO)
            crop, pix = await isolated_crop(page, info, path=SHOTS + f'hero_pixel_{state}_{side}.png')
            fname = info['frame'] if info['frame'] in known else fr
            faces_right, u, fsc = visual_faces_right(crop, fname)
            margin = abs(u - fsc)
            print(f'  pixel {state} {side} unflippedMAE={u:.2f} flippedMAE={fsc:.2f} facesRight={faces_right} margin={margin:.2f} pix={pix} frame={fname}')
            # Only fail when the isolated sprite clearly prefers the wrong facing.
            if pix >= 80 and margin >= 3.0 and faces_right != want_right:
                fails.append(
                    f'hero {state} {side}: PIXEL facing is {"right" if faces_right else "left"} '
                    f'(unfl={u:.1f} fl={fsc:.1f}), expected {side}. frame={fname}'
                )
            if state == 'pistol':
                shot = await page.evaluate(SHOT_CHECK)
                print('  pistol shot', shot)
                if (info['face'] > 0) != want_right:
                    fails.append(f'hero pistol {side}: face={info["face"]} not on posed side')
                if shot['shotVx'] is None:
                    fails.append(f'hero pistol {side}: no bullet spawned {shot}')
                else:
                    if (shot['shotVx'] > 0) != want_right:
                        fails.append(f'hero pistol {side}: bullet vx={shot["shotVx"]} not on facing side {shot}')
                    if shot['shotX'] is not None and ((shot['shotX'] > shot['heroX']) != want_right):
                        fails.append(f'hero pistol {side}: bullet x={shot["shotX"]} not on facing side of hero {shot}')
            if state == 'sword':
                box = await page.evaluate(STRIKE_BOX)
                print('  sword box', box)
                if not box['onFacingSide']:
                    fails.append(f'hero sword {side}: hitbox not on facing side {box}')
    return fails

PIT_SETUP = r'''() => {
  const s = PG.scene;
  if (!s || !s.hero) return null;
  try {
    if (s.sys.isPaused()) s.scene.resume();
    const ui = s.scene.get('UI');
    if (ui && ui.pauseC && ui.togglePause) ui.togglePause();
    if (s.time) s.time.paused = false;
    if (s.physics && s.physics.world) s.physics.world.resume();
  } catch (e) {}
  s.god = false; s.over = false; s._pitFall = false; s._losing = false; s._fadingTo = false;
  s.registry.set('lives', 3);
  s.hero.hp = s.hero.maxHp; s.hero.dead = false; s.hero.inv = 0;
  if (s.hero.sp.body) { s.hero.sp.body.enable = true; s.hero.sp.body.allowGravity = true; }
  s.hero.sp.setVisible(true).setAlpha(1);
  Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
  return { lives: s.registry.get('lives'), level: s.levelIndex, paused: s.sys.isPaused() };
}'''

FIND_PIT = r'''() => {
  const s = PG.scene, g = s.L.ground;
  for (let i = 0; i < g.length - 1; i++) {
    const gap0 = g[i][1], gap1 = g[i + 1][0], gy = g[i][2];
    if (gap1 - gap0 >= 80 && g[i][1] < s.L.arena) {
      return { fromX: g[i][1] - 80, dropX: (gap0 + gap1) / 2, gy, gap0, gap1, nextX: g[i + 1][0] + 80, nextY: g[i + 1][2] };
    }
  }
  return { fromX: g[0][1] - 80, dropX: g[0][1] + 40, gy: g[0][2], gap0: g[0][1], gap1: g[0][1] + 120 };
}'''

DO_FALL = r'''(pit) => {
  const s = PG.scene, h = s.hero;
  try {
    if (s.sys.isPaused()) s.scene.resume();
    if (s.time) s.time.paused = false;
  } catch (e) {}
  s.god = false; s.over = false; s._pitFall = false; s._losing = false;
  h.dead = false; h.inv = 0; h.hp = h.maxHp;
  if (h.sp.body) { h.sp.body.enable = true; h.sp.body.allowGravity = true; }
  const lives = s.registry.get('lives');
  h.sp.setVisible(true).setAlpha(1).setPosition(pit.dropX, pit.gy - 40).setVelocity(0, 400);
  s.cameras.main.centerOn(pit.fromX || pit.dropX, 300);
  return { livesBefore: lives, y: h.sp.y, x: h.sp.x, paused: s.sys.isPaused() };
}'''

FALL_STATE = r'''() => {
  const s = PG.scene, h = s.hero;
  const scenes = PG.game.scene.getScenes(true).map(x => x.sys.settings.key);
  return {
    scenes, over: !!s.over, dead: !!h.dead, pit: !!s._pitFall, losing: !!s._losing,
    lives: s.registry.get('lives'), hp: h.hp,
    x: Math.round(h.sp.x), y: Math.round(h.sp.y),
    grav: !!(h.sp.body && h.sp.body.allowGravity),
    vy: Math.round(h.sp.body ? h.sp.body.velocity.y : 0),
    paused: s.sys.isPaused()
  };
}'''

RESPAWNED = r'''(expectLives) => {
  const s = PG.scene, h = s.hero;
  if (!s || !h) return false;
  return !h.dead && !s._pitFall && h.sp.y < 500 && s.registry.get('lives') === expectLives;
}'''

async def wait_respawn(page, expect_lives, timeout=5000):
    await page.wait_for_function(
        '''(expectLives) => {
          const s = PG.scene, h = s.hero;
          if (!s || !h) return false;
          return !h.dead && !s._pitFall && h.sp.y < 500 && s.registry.get('lives') === expectLives;
        }''',
        arg=expect_lives,
        timeout=timeout,
    )

async def run_fall_tests(page, browser, url):
    fails = []
    base = url if url.endswith('/') else url + '/'
    for lv in (1, 2, 3, 4):
        await page.goto(base + f'?level={lv}', wait_until='domcontentloaded')
        await page.wait_for_function('() => window.PG && PG.scene && PG.scene.hero', timeout=20000)
        await page.wait_for_timeout(1600)
        await page.evaluate(PIT_SETUP)
        pit = await page.evaluate(FIND_PIT)
        print(f'FALL L{lv} pit', pit)
        for n in range(2):
            before = await page.evaluate(DO_FALL, pit)
            try:
                await wait_respawn(page, 3 - (n + 1), timeout=4000)
            except Exception as e:
                st = await page.evaluate(FALL_STATE)
                fails.append(f'L{lv} fall {n + 1}: did not respawn in time {st} ({e})')
                print(f'  after fall {n + 1}', before, st)
                break
            st = await page.evaluate(FALL_STATE)
            print(f'  after fall {n + 1}', before, st)
            if st['over'] or 'GameOver' in (st['scenes'] or []):
                fails.append(f'L{lv} fall {n + 1}: Game Over too early {st}')
                break
            if st['dead'] or st['pit'] or st['y'] > 540:
                fails.append(f'L{lv} fall {n + 1}: still dead/in pit after respawn wait {st}')
            if st['lives'] != (3 - (n + 1)):
                fails.append(f'L{lv} fall {n + 1}: lives={st["lives"]} expected {3 - n - 1} {st}')
            if st['y'] > 500 or st['vy'] > 200:
                fails.append(f'L{lv} fall {n + 1}: not safely grounded y={st["y"]} vy={st["vy"]} {st}')
        await page.screenshot(path=SHOTS + f'fall_l{lv}_desktop.png')

        await page.evaluate(PIT_SETUP)
        await page.evaluate('''() => {
          const s = PG.scene;
          if (s.startBoss && !s.arenaOn) { try { s.startBoss(); } catch (e) {} }
          if (s.boss) { s.boss.active = true; s.boss.dead = false; if (s.boss.sp) s.boss.sp.setVisible(true); }
          s.registry.set('lives', 3);
          s.hero.dead = false; s.hero.hp = s.hero.maxHp; s._pitFall = false; s._losing = false; s.over = false;
        }''')
        await page.wait_for_timeout(400)
        await page.evaluate('''() => {
          const s = PG.scene, h = s.hero, a0 = s.L.arena;
          let gy = 470;
          for (const [x0, x1, y] of s.L.ground) if (x0 <= a0 + 200 && a0 + 200 <= x1) gy = y;
          h.sp.setPosition(a0 + 220, gy + 80).setVelocity(0, 500);
        }''')
        try:
            await wait_respawn(page, 2, timeout=4000)
        except Exception as e:
            st = await page.evaluate(FALL_STATE)
            fails.append(f'L{lv} boss-arena fall: did not respawn {st} ({e})')
            print(f'  boss-arena fall L{lv}', st)
        else:
            st = await page.evaluate(FALL_STATE)
            print(f'  boss-arena fall L{lv}', st)
            if st['dead'] or st['y'] > 540 or st['pit']:
                fails.append(f'L{lv} boss-arena fall: did not respawn {st}')
            if st['lives'] != 2:
                fails.append(f'L{lv} boss-arena fall: lives={st["lives"]} expected 2 {st}')
        await page.screenshot(path=SHOTS + f'fall_l{lv}_boss.png')

    mobile = await browser.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=1, has_touch=True, is_mobile=True)
    for lv in (1, 3):
        mpg = await mobile.new_page()
        mpg.on('pageerror', lambda e: print('PAGEERROR', e))
        await mpg.goto(base + f'?level={lv}&touch=1', wait_until='domcontentloaded')
        await mpg.wait_for_function('() => window.PG && PG.scene && PG.scene.hero', timeout=20000)
        await mpg.wait_for_timeout(2000)
        await mpg.evaluate(RESUME)
        await mpg.evaluate(PIT_SETUP)
        pit = await mpg.evaluate(FIND_PIT)
        await mpg.evaluate(DO_FALL, pit)
        try:
            await wait_respawn(mpg, 2, timeout=5000)
        except Exception as e:
            st = await mpg.evaluate(FALL_STATE)
            fails.append(f'mobile L{lv} fall: did not respawn {st} ({e})')
            print(f'FALL mobile L{lv}', st)
        else:
            st = await mpg.evaluate(FALL_STATE)
            print(f'FALL mobile L{lv}', st)
            if st['dead'] or st['y'] > 540 or st['lives'] != 2:
                fails.append(f'mobile L{lv} fall: {st}')
        await mpg.screenshot(path=SHOTS + f'fall_l{lv}_mobile.png')
        await mpg.close()
    await mobile.close()
    return fails
