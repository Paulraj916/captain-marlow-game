import asyncio, sys, os
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8123/'
SHOTS = '/workspace/pirate-game/screenshots/'
os.makedirs(SHOTS, exist_ok=True)
LAUNCH = dict(executable_path='/usr/bin/google-chrome',
              args=['--headless=new','--use-gl=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])

PLACE = '''() => {
  const s = PG.scene; if (!s) return null;
  const target = Math.min(Math.round(s.L.width * 0.38), 1700);
  let x = target, y = 400;
  for (const [x0, x1, gy] of s.L.ground) {
    if (x1 - x0 > 200 && x0 <= target && target <= x1) { x = Math.max(x0 + 80, Math.min(target, x1 - 80)); y = gy - 8; break; }
  }
  s.hero.sp.setPosition(x, y - 40).setVelocity(0, 0);
  return { x, y };
}'''

PULSE = '''() => {
  if (window.__bot) clearInterval(window.__bot);
  let t = 0;
  window.__bot = setInterval(() => {
    const s = PG.scene; if (!s || !s.sys.isActive() || !s.hero || s.over) return;
    const h = s.hero;
    const b = s.boss && !s.boss.dead && s.boss.active ? s.boss : null;
    if (b) {
      const dx = b.sp.x - h.sp.x;
      Ctl.left = dx < -80; Ctl.right = dx > 80;
      Ctl.jump = (t % 18) === 0;
      Ctl.attack = (t % 8) < 2;
      Ctl.shoot = false;
    } else {
      Ctl.right = true; Ctl.left = false; Ctl.attack = (t % 10) < 2; Ctl.jump = (t % 20) === 0;
    }
    t++;
  }, 80);
}'''

async def page_of(ctx, url):
    pg = await ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type=='error' and errs.append('CON '+m.text))
    await pg.goto(url, wait_until='domcontentloaded')
    await pg.wait_for_function('() => window.PG && PG.game && PG.game.scene', timeout=15000)
    await pg.wait_for_timeout(2200)
    return pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)

        # DESKTOP title
        ctx = await b.new_context(viewport={'width':1366,'height':768}, device_scale_factor=1, has_touch=False, is_mobile=False)
        pg, errs = await page_of(ctx, URL)
        st = await pg.evaluate('''() => ({
            scenes: PG.game.scene.getScenes(true).map(s=>s.sys.settings.key),
            touchUI: PG.touchUI, w: GAME_W,
            hint: [...document.querySelectorAll("canvas")].length
        })''')
        print('DESKTOP TITLE', st, 'errs', errs)
        await pg.screenshot(path=SHOTS+'v2_title.png')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(700)
        print('after enter', await pg.evaluate('PG.game.scene.getScenes(true).map(s=>s.sys.settings.key)'))
        await pg.keyboard.press('KeyP')  # should not be pause on story
        await ctx.close()

        # MOBILE title
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg, errs = await page_of(ctx, URL+'?touch=1')
        print('MOBILE TITLE', await pg.evaluate('({scenes:PG.game.scene.getScenes(true).map(s=>s.sys.settings.key), touchUI:PG.touchUI, w:GAME_W})'), errs)
        await pg.screenshot(path=SHOTS+'v2_title_mobile.png')
        await ctx.close()

        # L1 gameplay + hero poses + HUD + touch
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg, errs = await page_of(ctx, URL+'?level=1&god=1&touch=1')
        print('L1', await pg.evaluate('PG.state()'), await pg.evaluate('''() => {
            const ui = PG.game.scene.getScene('UI');
            return { btns: ui && ui.btns && Object.keys(ui.btns), pause: !!(ui&&ui.pauseBtn), deskHint: !!(ui&&ui.deskHint) };
        }'''))
        await pg.evaluate(PLACE); await pg.wait_for_timeout(400)
        await pg.screenshot(path=SHOTS+'v2_hud_touch_l1.png')

        await pg.evaluate("() => { const h=PG.scene.hero; h.sp.setVelocity(0,0); h.atkT=0; h.shootT=0; h.sp.play('hero-idle', true); }")
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=SHOTS+'hero_v2_idle.png')

        await pg.evaluate("() => { const h=PG.scene.hero; h.face=1; h.sp.flipX=false; h.sp.setVelocity(240,0); h.sp.play('hero-run', true); }")
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS+'hero_v2_run.png')
        await pg.evaluate("() => { PG.scene.hero.sp.setVelocity(0,0); }")

        await pg.evaluate("() => { const h=PG.scene.hero; h.sp.setVelocity(0,0); h.atkT=0.42; h.sp.play('hero-attack'); }")
        await pg.wait_for_timeout(140)
        await pg.screenshot(path=SHOTS+'hero_v2_slash.png')
        await pg.wait_for_timeout(300)

        await pg.evaluate("() => { const h=PG.scene.hero; h.sp.setVelocity(0,0); h.shootT=0.36; h.sp.play('hero-shoot'); }")
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=SHOTS+'hero_v2_pistol.png')

        x0 = (await pg.evaluate('PG.state()'))['x']
        await pg.keyboard.down('ArrowRight'); await pg.wait_for_timeout(700); await pg.keyboard.up('ArrowRight')
        x1 = (await pg.evaluate('PG.state()'))['x']
        print('moved', x0, '->', x1, 'L1 errs', errs)
        await ctx.close()

        for lv, name in [(1,'port'),(2,'jungle'),(3,'cove'),(4,'ghost')]:
            ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg, errs = await page_of(ctx, URL+f'?level={lv}&god=1&touch=1')
            print('place', lv, await pg.evaluate(PLACE))
            await pg.wait_for_timeout(700)
            await pg.screenshot(path=SHOTS+f'v2_level{lv}_{name}.png')
            print(f'level {lv}', await pg.evaluate('PG.state()'), 'errs', errs)
            await ctx.close()

        # boss intro (Grimm, level index 2) — stop Title first
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg, errs = await page_of(ctx, URL+'?touch=1')
        await pg.evaluate("() => { PG.game.scene.stop('Title'); PG.game.scene.start('LevelIntro', {level: 2}); }")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=SHOTS+'v2_boss_intro.png')
        print('INTRO', await pg.evaluate('PG.game.scene.getScenes(true).map(s=>s.sys.settings.key)'), errs)
        await ctx.close()

        # boss fight (Grimm)
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg, errs = await page_of(ctx, URL+'?level=3&god=1&touch=1')
        await pg.evaluate('PG.warpToArena()'); await pg.evaluate(PULSE)
        shot=False
        for t in range(20):
            await pg.wait_for_timeout(1000)
            st = await pg.evaluate('PG.state()')
            if st.get('arena') and st.get('bossActive') and t >= 2 and not shot:
                await pg.screenshot(path=SHOTS+'v2_boss_fight.png'); shot=True
                print('BOSS3', st)
                break
        print('BOSS3 errs', errs)
        await ctx.close()

        # victory via pulsing + finish him
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg, errs = await page_of(ctx, URL+'?level=4&god=1&touch=1')
        await pg.evaluate('PG.warpToArena()'); await pg.evaluate(PULSE)
        # let the fight start, then finish the boss so we can capture Victory
        for t in range(8):
            await pg.wait_for_timeout(1000)
            st = await pg.evaluate('PG.state()')
            if st.get('bossActive'): break
        print('pre-kill', st)
        await pg.wait_for_timeout(1500)
        await pg.evaluate('''() => {
          const s = PG.scene;
          if (s && s.boss && !s.boss.dead) { s.boss.inv = 0; s.boss.damage(9999, s.hero.sp.x); }
        }''')
        for t in range(12):
            await pg.wait_for_timeout(500)
            st = await pg.evaluate('PG.state()')
            if 'Victory' in st['scene'] or 'LevelDone' in st['scene']:
                break
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=SHOTS+'v2_victory.png')
        print('VICTORY', st, 'errs', errs)
        await ctx.close()

        # desktop game: no touch, keyboard moves
        ctx = await b.new_context(viewport={'width':1366,'height':768}, device_scale_factor=1, has_touch=False, is_mobile=False)
        pg, errs = await page_of(ctx, URL+'?level=1&god=1')
        info = await pg.evaluate('''() => {
            const ui = PG.game.scene.getScene('UI');
            return { touchUI: PG.touchUI, btns: ui && ui.btns ? Object.keys(ui.btns) : [],
                     layerVis: ui && ui.touchLayer && ui.touchLayer.visible, deskHint: !!(ui && ui.deskHint),
                     scenes: PG.game.scene.getScenes(true).map(s=>s.sys.settings.key), w: GAME_W };
        }''')
        print('DESKTOP GAME', info, 'errs', errs)
        await pg.keyboard.down('ArrowRight'); await pg.wait_for_timeout(700); await pg.keyboard.up('ArrowRight')
        await pg.keyboard.press('KeyJ')
        print('desktop moved', await pg.evaluate('PG.state()'))
        # pause should show kbd hint
        await pg.keyboard.press('KeyP'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=SHOTS+'v2_desktop_pause.png')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS+'v2_desktop_game.png')
        await ctx.close()
        await b.close()

asyncio.run(main())
