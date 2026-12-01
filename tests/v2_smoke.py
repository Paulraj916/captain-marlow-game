import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8123/'
SHOTS = '/workspace/pirate-game/screenshots/'

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        # DESKTOP
        ctx = await b.new_context(viewport={'width':1366,'height':768}, device_scale_factor=1, has_touch=False, is_mobile=False)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('ERR '+str(e)))
        pg.on('console', lambda m: m.type=='error' and errs.append('CON '+m.text))
        await pg.goto(URL, wait_until='networkidle'); await pg.wait_for_timeout(3000)
        st = await pg.evaluate('({pg: PG.state(), touchUI: PG.touchUI, scenes: PG.game.scene.getScenes(true).map(s=>s.sys.settings.key)})')
        print('DESKTOP', st)
        # count ui textures of buttons on title? title has no touch. In game:
        await pg.screenshot(path=SHOTS+'v2_title_desktop.png')
        print('DESKTOP ERRORS', errs)
        await ctx.close()

        # MOBILE with ?touch=1 to force
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('ERR '+str(e)))
        pg.on('console', lambda m: m.type=='error' and errs.append('CON '+m.text))
        await pg.goto(URL+'?touch=1', wait_until='networkidle'); await pg.wait_for_timeout(2800)
        print('MOBILE TITLE', await pg.evaluate('({scenes: PG.game.scene.getScenes(true).map(s=>s.sys.settings.key), touchUI: PG.touchUI})'))
        await pg.screenshot(path=SHOTS+'v2_title_mobile.png')
        print('MOBILE TITLE ERRORS', errs)
        await ctx.close()

        # GAME level 1 god
        ctx = await b.new_context(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('ERR '+str(e)))
        pg.on('console', lambda m: m.type=='error' and errs.append('CON '+m.text))
        await pg.goto(URL+'?level=1&god=1&touch=1', wait_until='networkidle'); await pg.wait_for_timeout(3500)
        st = await pg.evaluate('PG.state()')
        print('GAME L1', st)
        print('GAME ERRORS', errs)
        await pg.screenshot(path=SHOTS+'v2_game_l1.png')
        await b.close()

asyncio.run(run())
