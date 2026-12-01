import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8123/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':844,'height':390}, is_mobile=True, has_touch=True)).new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL+'?level=2'); await pg.wait_for_timeout(2500)
        for i in range(3):
            await pg.evaluate('PG.scene.hero.inv=0; PG.scene.hero.damage(999, 0)'); await pg.wait_for_timeout(3500)
            print(await pg.evaluate('PG.state()'))
        # pit fall
        print('ERRORS', errs); await b.close()
asyncio.run(main())
