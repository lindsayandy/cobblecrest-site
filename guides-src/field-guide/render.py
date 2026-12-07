# Rebuild the Field Guide PDF from field-guide.html.
# Run from the repo root:
#   python3 guides-src/field-guide/render.py
#   python3 tools/add_notice.py /tmp/fg-body.pdf "Cobblecrest Field Guide" src/static/guides/cobblecrest-field-guide.pdf /tmp/fg-notice.pdf
import asyncio, pathlib
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page()
        await pg.goto((HERE / "field-guide.html").as_uri())
        await pg.wait_for_load_state("networkidle")
        await pg.pdf(path="/tmp/fg-body.pdf", format="Letter", print_background=True, prefer_css_page_size=True,
            display_header_footer=True, header_template="<div></div>",
            footer_template='<div style="width:100%;font-size:9pt;color:#555;text-align:center;font-family:serif;"><span class="pageNumber"></span></div>')
        await b.close()
asyncio.run(main())
