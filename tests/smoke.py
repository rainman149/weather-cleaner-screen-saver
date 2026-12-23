"""Opens the demo page and checks the card in every kind of weather.

    pip install playwright && playwright install chromium
    python tests/smoke.py [folder for screenshots]
"""
import pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / "demo" / "index.html").as_uri()
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

# counts painted pixels on the back and front weather canvases
PAINTED = """() => [...document.querySelector('weather-cleaner-card').shadowRoot.querySelectorAll('canvas')].map(c => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n })"""

CASES = [  # name, condition, wind in mph, sun, should anything be painted
    ("rain", "rainy", 5, 30, True), ("pour", "pouring", 5, -20, True), ("snow", "snowy", 5, 30, True),
    ("sleet", "snowy-rainy", 5, 3, True), ("wind", "partlycloudy", 28, 30, True), ("wet-and-windy", "rainy", 28, 30, True),
    ("windy", "windy", 0, 30, True), ("calm", "cloudy", 5, 30, False), ("sunny", "sunny", 5, 30, False), ("clear", "clear-night", 5, -20, False),
]

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 1000})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for name, state, wind, sun, busy in CASES:
            page.goto(f"{PAGE}?state={state}&wind={wind}&sun={sun}&visit=0.05&cards=3")
            page.wait_for_timeout(9000 if busy else 1500)
            painted = page.evaluate(PAINTED)
            assert page.evaluate("() => document.querySelector('weather-cleaner-card').shadowRoot.querySelector('canvas').width") > 400, 'scene has no size'
            assert (sum(painted) > 0) == busy, (name, painted)
            if OUT:
                page.locator("weather-cleaner-card").screenshot(path=OUT / f"{name}.png")
            print("ok ", name)

        # weather that stops leaves a clean screen, and weather that starts again comes back
        page.goto(f"{PAGE}?state=snowy")
        page.wait_for_timeout(800)
        page.select_option("[name=state]", "sunny"); page.wait_for_timeout(500)
        assert sum(page.evaluate(PAINTED)) == 0
        page.select_option("[name=state]", "rainy"); page.wait_for_timeout(800)
        assert sum(page.evaluate(PAINTED)) > 0
        print("ok  weather changes")

        # removed and put back, as Home Assistant does when you change view
        page.evaluate("() => { const c = document.querySelector('weather-cleaner-card'), s = c.parentNode; c.remove(); s.appendChild(c) }")
        page.wait_for_timeout(800)
        a = page.evaluate("() => { const c=document.querySelector('weather-cleaner-card').shadowRoot.querySelector('canvas'); return c.toDataURL().length + c.toDataURL() }")
        page.wait_for_timeout(400)
        b = page.evaluate("() => { const c=document.querySelector('weather-cleaner-card').shadowRoot.querySelector('canvas'); return c.toDataURL().length + c.toDataURL() }")
        assert a != b, "stopped moving after being re-attached"
        print("ok  re-attached")

        for bad in ["{}", "{entity:'light.x'}", "{entity:'weather.x',demo:'nope'}", "{entity:'weather.x',visit_min:0}", "{entity:'weather.x',cards:{}}"]:
            threw = page.evaluate("c => { try { document.createElement('weather-cleaner-card').setConfig((0,eval)('('+c+')')); return false } catch (e) { return true } }", bad)
            assert threw, bad
        print("ok  wrong settings are refused")

        for w, h in [(400, 700), (800, 1300), (960, 480)]:
            page.set_viewport_size({"width": w, "height": h})
            page.goto(f"{PAGE}?state=snowy&visit=0.05"); page.wait_for_timeout(1500)
            assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth"), (w, h)
            if OUT:
                page.locator("weather-cleaner-card").screenshot(path=OUT / f"size-{w}x{h}.png")
        print("ok  screen sizes")
        browser.close()
        assert not errors, errors

main()
