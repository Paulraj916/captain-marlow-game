#!/usr/bin/env python3
"""Verify enemy/boss facing: velocity sign matches visual facing, and they turn toward the hero."""
import asyncio, sys, os
from playwright.async_api import async_playwright
from hero_and_falls import run_hero_facing, run_fall_tests

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8123/'
SHOTS = '/workspace/pirate-game/screenshots/'
os.makedirs(SHOTS, exist_ok=True)
LAUNCH = dict(executable_path='/usr/bin/google-chrome',
              args=['--headless=new', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'])

ENEMY_TYPES = ['redcoat', 'thug', 'smuggler', 'cultist', 'drowned', 'skeleton', 'ghost']
BOSS_TYPES = ['harrow', 'zuela', 'grimm', 'mortlock']
FACES_RIGHT = {t: False for t in ENEMY_TYPES}
FACES_RIGHT.update({t: True for t in BOSS_TYPES})

# JS helpers (not f-strings)
SETUP = r'''() => {
  const s = PG.scene;
  if (!s || !s.hero) return null;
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
  s.hero.inv = 99; s.hero.hp = s.hero.maxHp;
  s.hero.sp.setPosition(mid + 220, gy - 100).setVelocity(0, 0);
  if (s.boss && s.boss.sp && s.boss.sp.body) {
    s.boss.active = false; s.boss.dead = true;
    s.boss.sp.setVisible(false);
    s.boss.sp.body.enable = false;
    s.boss.sp.x = -2000;
  }
  return { x0, x1, gy, mid, w: x1 - x0 };
}'''

def spawn_enemy_js(typ):
    return '''() => {
      const s = PG.scene;
      let span = s.L.ground[0];
      for (const g of s.L.ground) { if ((g[1]-g[0]) >= 700 && g[0] < 2000) { span = g; break; } }
      const [x0, x1, gy] = span;
      const mid = Math.round((x0 + x1) / 2);
      (s.enemies || []).forEach(e => { e.dead = true; if (e.sp && e.sp.active) { try { e.sp.destroy(); } catch (err) {} } });
      s.enemies = [];
      const e = s.summon(%r, mid, true);
      e.cd = 9; e.pause = 0; e._test = true;
      Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
      return { type: e.type, tex: e.c.tex, x: e.sp.x, y: e.sp.y, dead: e.dead };
    }''' % typ

def spawn_boss_js(typ):
    return '''() => {
      const s = PG.scene;
      let span = s.L.ground[0];
      for (const g of s.L.ground) { if ((g[1]-g[0]) >= 700 && g[0] < 2000) { span = g; break; } }
      const [x0, x1, gy] = span;
      const mid = Math.round((x0 + x1) / 2);
      (s.enemies || []).forEach(e => { e.dead = true; if (e.sp && e.sp.active) { try { e.sp.destroy(); } catch (err) {} } });
      s.enemies = [];
      const b = new Ent.Boss(s, %r, mid, gy - 180, s.L.boss || {}, [x0 + 80, x1 - 80]);
      s.physics.add.collider(b.sp, s.solids);
      b.active = true; b.inv = 9; b.dead = false; b._test = true;
      s.enemies.push(b);
      Ctl.left = Ctl.right = Ctl.jump = Ctl.attack = Ctl.shoot = false;
      return { type: b.type, tex: b.c.tex, x: b.sp.x, y: b.sp.y, dead: b.dead };
    }''' % typ

PLACE_HERO = r'''(side) => {
  const s = PG.scene;
  let span = s.L.ground[0];
  for (const g of s.L.ground) { if ((g[1]-g[0]) >= 700 && g[0] < 2000) { span = g; break; } }
  const [x0, x1, gy] = span;
  const mid = Math.round((x0 + x1) / 2);
  const e = (s.enemies || []).find(en => en._test && en.sp);
  const ex = e ? e.sp.x : mid;
  const hx = ex + (side === 'right' ? 220 : -220);
  s.hero.sp.setPosition(Math.max(x0+40, Math.min(x1-40, hx)), gy - 100).setVelocity(0, 0);
  s.hero.face = side === 'right' ? -1 : 1;
  Ctl.left = Ctl.right = false;
  if (e && e.walk) { e.active = true; e.dead = false; e.faceHero && e.faceHero(); e.q = [e.walk(2.5, 70)]; e.sp.setVelocity(0, e.sp.body ? e.sp.body.velocity.y : 0); }
  return { hx: s.hero.sp.x, ex, gy };
}'''

SAMPLE = r'''() => {
  const s = PG.scene;
  const h = s.hero;
  const e = (s.enemies || []).find(en => en._test && en.sp && !en.dead);
  if (!e || !e.sp) return { missing: true, n: (s.enemies||[]).length };
  const vx = e.sp.body ? e.sp.body.velocity.x : 0;
  const tex = (e.c && e.c.tex) || e.type;
  return {
    type: e.type, tex, face: e.face, flipX: !!e.sp.flipX, vx: Math.round(vx),
    ex: Math.round(e.sp.x), hx: Math.round(h.sp.x),
    adx: Math.round(Math.abs(h.sp.x - e.sp.x)),
    aware: !h.dead && Math.abs(h.sp.x - e.sp.x) < 400 && Math.abs(((h.sp.body && h.sp.body.bottom) || 0) - ((e.sp.body && e.sp.body.bottom) || 0)) < 130,
    anim: e.sp.anims && e.sp.anims.currentAnim && e.sp.anims.currentAnim.key,
    atk: !!e.atk, grounded: !!(e.sp.body && (e.sp.body.blocked.down || e.sp.body.touching.down)),
    y: Math.round(e.sp.y)
  };
}'''

def visual_dir(sample, typ):
    if FACES_RIGHT[typ]:
        return -1 if sample['flipX'] else 1
    return 1 if sample['flipX'] else -1

def check_sample(typ, side, sample, want_motion=True):
    issues = []
    if not sample or sample.get('missing'):
        return [f'{typ} {side}: no sample {sample}']
    vdir = visual_dir(sample, typ)
    toward = 1 if sample['hx'] > sample['ex'] else -1
    if sample.get('face') != toward:
        issues.append(f"{typ} {side}: face={sample['face']} expected {toward} (toward hero) {sample}")
    if vdir != toward:
        issues.append(f"{typ} {side}: visualDir={vdir} flipX={sample['flipX']} expected toward {toward} {sample}")
    # When still closing, velocity must match visual facing / toward the hero.
    # Inside attack range they may stop or overshoot a step; facing toward the hero is enough.
    in_range = sample['adx'] <= 90
    if want_motion and abs(sample['vx']) >= 8 and not in_range:
        sgn = 1 if sample['vx'] > 0 else -1
        if sgn != vdir:
            issues.append(f"{typ} {side}: vx={sample['vx']} does not match visualDir={vdir} (moonwalk) {sample}")
        if sgn != toward:
            issues.append(f"{typ} {side}: vx={sample['vx']} not toward hero ({toward}) {sample}")
    elif want_motion and abs(sample['vx']) < 8 and sample['adx'] > 160:
        issues.append(f"{typ} {side}: not moving toward hero (vx={sample['vx']} adx={sample['adx']} grounded={sample.get('grounded')} y={sample.get('y')}) {sample}")
    return issues


async def run():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        ctx = await b.new_context(viewport={'width': 1366, 'height': 768}, device_scale_factor=1)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: print('PAGEERROR', e))
        await page.goto(URL + '?level=1&god=1', wait_until='domcontentloaded')
        await page.wait_for_function('() => window.PG && PG.scene && PG.scene.hero', timeout=20000)
        await page.wait_for_timeout(2200)
        setup = await page.evaluate(SETUP)
        print('SETUP', setup)
        await page.screenshot(path=SHOTS + 'facing_setup.png')

        for typ in ENEMY_TYPES:
            await page.evaluate(SETUP)
            spawned = await page.evaluate(spawn_enemy_js(typ))
            print('SPAWN', typ, spawned)
            await page.evaluate(PLACE_HERO, 'right')
            await page.wait_for_timeout(900)
            right = await page.evaluate(SAMPLE)
            print('ENEMY', typ, 'hero-right', right)
            fails += check_sample(typ, 'hero-right', right, want_motion=True)
            await page.screenshot(path=SHOTS + f'facing_{typ}_right.png')

            await page.evaluate(PLACE_HERO, 'left')
            await page.wait_for_timeout(900)
            left = await page.evaluate(SAMPLE)
            print('ENEMY', typ, 'hero-left', left)
            fails += check_sample(typ, 'hero-left', left, want_motion=True)
            await page.screenshot(path=SHOTS + f'facing_{typ}_left.png')
            if right and left and not right.get('missing') and not left.get('missing'):
                if visual_dir(right, typ) == visual_dir(left, typ):
                    fails.append(f"{typ}: did not turn toward the hero when he swapped sides (R={right} L={left})")

        for typ in BOSS_TYPES:
            await page.evaluate(SETUP)
            spawned = await page.evaluate(spawn_boss_js(typ))
            print('SPAWN BOSS', typ, spawned)
            await page.evaluate(PLACE_HERO, 'right')
            await page.wait_for_timeout(1100)
            right = await page.evaluate(SAMPLE)
            print('BOSS', typ, 'hero-right', right)
            fails += check_sample(typ, 'boss-hero-right', right, want_motion=True)
            await page.screenshot(path=SHOTS + f'facing_boss_{typ}_right.png')

            await page.evaluate(PLACE_HERO, 'left')
            await page.wait_for_timeout(1100)
            left = await page.evaluate(SAMPLE)
            print('BOSS', typ, 'hero-left', left)
            fails += check_sample(typ, 'boss-hero-left', left, want_motion=True)
            await page.screenshot(path=SHOTS + f'facing_boss_{typ}_left.png')
            if right and left and not right.get('missing') and not left.get('missing'):
                if visual_dir(right, typ) == visual_dir(left, typ):
                    fails.append(f"{typ} boss: did not turn toward the hero (R={right} L={left})")

        await ctx.close()

        ctx = await b.new_context(viewport={'width': 1366, 'height': 768}, device_scale_factor=1)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: print('PAGEERROR', e))
        await page.goto(URL + '?level=1', wait_until='domcontentloaded')
        await page.wait_for_function('() => window.PG && PG.scene && PG.scene.hero', timeout=20000)
        await page.wait_for_timeout(1800)
        fails += await run_hero_facing(page)
        fails += await run_fall_tests(page, b, URL)
        await ctx.close()
        await b.close()

    print('---- RESULTS ----')
    if fails:
        print(f'FAIL {len(fails)}')
        for f in fails:
            print(' -', f)
        return 1
    print('PASS enemies, bosses, hero states (pixel-checked), and pit-fall respawns')
    return 0

if __name__ == '__main__':
    sys.exit(asyncio.run(run()))
