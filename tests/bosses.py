import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8123/'
BOT = """
() => { window.__bot = setInterval(() => { const s = PG.scene; if (!s || !s.sys.isActive() || !s.boss) return;
  const b = s.boss, h = s.hero; const dx = b.sp.x - h.sp.x; Ctl.left = dx < -70; Ctl.right = dx > 70;
  Ctl.attack = Math.abs(dx) < 120 && !Ctl.attack; Ctl.jump = Math.random() < 0.03; Ctl.shoot = Math.abs(dx) > 250 && h.ammo > 0 && Math.random() < 0.05; }, 60); }
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ok = True
        for lv in range(1, 5):
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'{URL}?level={lv}&god=1'); await pg.wait_for_timeout(2500)
            if lv == 1:
                await pg.evaluate("PG.scene.hero.sp.setPosition(PG.scene.L.width/2, 300)"); await pg.wait_for_timeout(1200)
                await pg.screenshot(path='screenshots/02_level1_midlevel.png')
            await pg.evaluate('PG.warpToArena()'); await pg.evaluate(BOT)
            shot = False; t = 0; res = None
            while t < 120:
                await pg.wait_for_timeout(1000); t += 1
                st = await pg.evaluate('PG.state()')
                if not shot and st.get('bossActive') and st.get('bossHp', 99) < st.get('bossHp', 99) + 1 and t > 4 and lv in (3, 4):
                    await pg.screenshot(path=f'screenshots/0{lv}_boss_fight_level{lv}.png'); shot = True
                if 'LevelDone' in st['scene'] or 'Victory' in st['scene']:
                    res = st['scene']; break
            if lv == 4 and res:
                await pg.wait_for_timeout(1200); await pg.screenshot(path='screenshots/05_victory.png')
            print('level', lv, 'result', res, 'time', t, 's', 'errors', errs)
            ok = ok and bool(res) and not errs
            await pg.close()
        print('ALL OK' if ok else 'FAIL'); await b.close()
asyncio.run(main())
