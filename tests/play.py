import asyncio, sys, json
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8123/'
SHOTS = 'screenshots/'
VW, VH = 844, 390
async def touch_hold(cdp, x, y, ms, pg):
    await cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
    await pg.wait_for_timeout(ms)
    await cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width':VW,'height':VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        cdp = await ctx.new_cdp_session(pg)
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        GW = await pg.evaluate('GAME_W'); k = min(VW/GW, VH/540); ox=(VW-GW*k)/2; oy=(VH-540*k)/2
        P = lambda x,y: (ox+x*k, oy+y*k)
        async def tap(x,y): await touch_hold(cdp, *P(x,y), 80, pg)
        await tap(190, 390); await pg.wait_for_timeout(900); print('after title', await pg.evaluate('PG.state()'))
        await tap(500,300); await pg.wait_for_timeout(300); await tap(500,300); await pg.wait_for_timeout(900)
        print('after story', await pg.evaluate('PG.state()'))
        await pg.wait_for_timeout(500); await tap(500,300); await pg.wait_for_timeout(1500)
        s0 = await pg.evaluate('PG.state()'); print('in game', s0)
        await touch_hold(cdp, *P(200, 460), 1500, pg)   # hold RIGHT button
        s1 = await pg.evaluate('PG.state()'); print('after hold right', s1)
        assert s1['x'] > s0['x'] + 150, 'touch right failed'
        await tap(GW-82, 420); await pg.wait_for_timeout(200)  # jump
        await tap(GW-200, 465); await pg.wait_for_timeout(300)  # attack
        await tap(GW-150, 335); await pg.wait_for_timeout(400)  # shoot
        s2 = await pg.evaluate('PG.state()'); print('after jump/attack/shoot', s2)
        assert s2['ammo'] < s1['ammo'], 'shoot failed'
        # walk into first enemies & fight using touch for a few seconds
        for i in range(6):
            await touch_hold(cdp, *P(200, 460), 400, pg); await tap(GW-200, 465); await pg.wait_for_timeout(250)
        await pg.screenshot(path=SHOTS+'01_gameplay_port_royal.png')
        print('fight', await pg.evaluate('PG.state()'))
        # keyboard check
        await pg.keyboard.down('ArrowRight'); await pg.wait_for_timeout(500); await pg.keyboard.up('ArrowRight')
        print('kbd', await pg.evaluate('PG.state()'))
        print('ERRORS', errs); await b.close()
asyncio.run(main())
