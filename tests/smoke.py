"""Opens the demo page and checks the card in every kind of weather.

    pip install playwright && playwright install chromium
    python tests/smoke.py [folder for screenshots]
"""
import pathlib, sys
from datetime import datetime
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
    ("storm", "lightning-rainy", 5, 30, True), ("blizzard", "snowy", 40, 30, True), ("fog", "fog", 3, 30, True), ("fog-at-night", "fog", 3, -20, True), ("windy", "windy", 0, 30, True), ("calm", "cloudy", 5, 30, False), ("sunny", "sunny", 5, 30, False), ("clear", "clear-night", 5, -20, False),
]

def characters(page):
    page.goto(PAGE + "?state=cloudy")
    names = page.evaluate("Object.keys(WeatherCleaner.names)")
    assert len(names) == 11, names
    # every character in every outfit draws, and no two look the same
    seen = page.evaluate("""() => Object.keys(WeatherCleaner.names).flatMap(n => ['wet', 'snow', 'wind', 'sun', 'polish', 'stars', 'fog'].map(j => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 320; const g = c.getContext('2d');
      g.translate(20, -490); WeatherCleaner.portrait(g, n, j); return c.toDataURL() }))""")
    assert len(set(seen)) == 77 and min(map(len, seen)) > 5000
    for i, name in enumerate(names + ["random"]):
        scene = ["rain", "snow", "wind", "sun", "polish", "stars"][i % 6]
        page.evaluate("([c, d]) => { const x = document.querySelector('weather-cleaner-card'); x.setConfig({entity: 'weather.demo', height: '100%', character: c, demo: d}); x._scene.send() }", [name, scene])
        page.wait_for_timeout(700 if i % 6 < 3 else 3500)  # dry days: they have to walk on first
        assert sum(page.evaluate(PAINTED)) > 0, name
    print("ok  every character")

    days = {"2026-12-01": "santa", "2026-12-26": "santa", "2026-12-27": None, "2026-10-24": "ghost", "2026-10-31": "ghost", "2026-11-01": None,
            "2026-04-05": "bunny", "2026-04-06": "bunny", "2026-04-07": None, "2027-03-21": "bunny", "2027-03-20": None, "2028-04-16": "bunny", "2026-07-01": None}
    for day, who in days.items():
        y, m, d = map(int, day.split("-"))
        assert page.evaluate("([y, m, d]) => WeatherCleaner.guest(new Date(y, m - 1, d))", [y, m, d]) == who, day
    print("ok  seasonal dates")

    for bad in ["character:'unicorn'", "random_from:['unicorn']", "fireworks:['easter']", "fireworks:['13-40']", "random_from:'fox'", "skin:'blue'"]:
        assert page.evaluate("c => { try { document.createElement('weather-cleaner-card').setConfig((0,eval)('({entity:\"weather.x\",'+c+'})')); return false } catch (e) { return true } }", bad), bad
    print("ok  wrong character settings are refused")

    form = page.evaluate("""() => ['weather-cleaner-card', 'weather-cleaner-screensaver'].map(n => { const f = customElements.get(n).getConfigForm();
      const pick = f.schema.flatMap(x => x.schema || [x]).find(x => x.name === 'character').selector.select;
      const flat = f.schema.flatMap(x => x.schema || [x]); return [pick.options.length, pick.options.every(x => x.label && x.image.src.startsWith('data:image/png') && x.image.src.length > 2000), flat.every(x => f.computeLabel(x))] })""")
    assert form == [[12, True, True], [12, True, True]], form
    print("ok  settings form has pictures and labels")

    follow = """async setup => { const hass = {callWS: async m => ({asked: m.url_path, views: [{sections: [{cards: setup ? [{type: 'custom:weather-cleaner-screensaver', entity: 'weather.x', ...setup}] : []}]}]})};
      return WeatherCleaner.settings(hass, 'my-page') }"""
    got = page.evaluate(follow, {"character": "random", "random_from": ["fox"], "visit_min": 3, "demo": "snow", "seasonal": False})
    assert (got["character"], got["random_from"], got["visits"], got["demo"], got["seasonal"]) == ("random", ["fox"], [3, 10], "snow", False), got
    assert page.evaluate(follow, {})["demo"] is False and page.evaluate(follow, None) is None
    print("ok  other cards can follow the setup card")

def screensaver(browser, errors):
    # fireworks on their evenings only, and the snowman's thaw
    ink = "() => card.shadowRoot.querySelectorAll('canvas').length && [...card.shadowRoot.querySelectorAll('canvas')].reduce((n, c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 40) if (d[i]) n++; return n }, 0)"
    def evening(when, cond="clear-night", config="{}", seconds=40):
        page = browser.new_page(viewport={"width": 1280, "height": 1066}); page.on("pageerror", lambda e: errors.append(str(e))); page.clock.install(time=when)
        page.goto(f"{PAGE}?state={cond}&sun={-20 if cond == 'clear-night' else 30}&visit=60")
        page.evaluate(f"card.setConfig({{ ...card._config, cleaner: false, flyovers: false, demo: 'off', ...{config} }})")
        seen = []
        for _ in range(seconds): page.clock.run_for(1000); seen.append(page.evaluate(ink) > 0)
        return page, seen
    for when, config, busy in [(datetime(2026, 12, 31, 20), "{}", True), (datetime(2027, 1, 1, 0, 4), "{}", True), (datetime(2026, 11, 5, 19), "{}", True), (datetime(2026, 7, 4, 22), "{}", False), (datetime(2026, 7, 4, 22), "{ fireworks: ['fourth_of_july'] }", True),
                               (datetime(2026, 7, 14, 22), "{ fireworks: ['07-14'] }", True), (datetime(2026, 12, 31, 20), "{ fireworks: [] }", False), (datetime(2026, 12, 30, 20), "{}", False), (datetime(2027, 1, 1, 2), "{}", False)]:
        page, seen = evening(when, config=config); assert any(seen) == busy, f"fireworks at {when} with {config}: {seen}"; page.close()
    page, seen = evening(datetime(2026, 12, 31, 20), seconds=60); assert not all(seen[10:]), "a display never rests"; page.close()
    print("ok  fireworks on the right evenings")

    page, seen = evening(datetime(2027, 1, 9, 12), cond="snowy", seconds=25)
    page.select_option("[name=state]", "partlycloudy"); page.evaluate("card.setConfig({ ...card._config, cleaner: false, flyovers: false })")
    seen = []
    for _ in range(30): page.clock.run_for(1000); seen.append(page.evaluate(ink))
    assert seen[1] > 0 and seen[1] > seen[14] > 0 and seen[-1] == 0, f"the snowman did not melt away: {seen}"; page.close()
    page, seen = evening(datetime(2027, 1, 9, 12), cond="snowy", config="{ snowman: false }", seconds=25)
    page.select_option("[name=state]", "partlycloudy"); page.clock.run_for(1500); assert page.evaluate(ink) == 0, "a snowman that was switched off"; page.close()
    print("ok  the snowman melts when it stops snowing")

    # panels along the bottom, and news from home
    page = browser.new_page(viewport={"width": 1280, "height": 1066}); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time=datetime(2027, 1, 1, 17, 0)); page.goto(f"{PAGE}?state=cloudy&visit=60")
    page.evaluate("""() => {
      const st = (id, state, name, a, ago) => [id, { entity_id: id, state, last_changed: new Date(Date.now() - (ago ?? 9e6)).toISOString(), attributes: { friendly_name: name, ...a } }];
      const all = Object.fromEntries([st('person.sam', 'home', 'Sam Green'), st('person.robin', 'not_home', '<b>Robin'), st('calendar.family', 'off', 'Family', { message: '<img src=x onerror=boom()>', start_time: '2027-01-02 14:30:00' }),
        st('sensor.green_bin', '1', 'Home Bins Green Days until collection'), st('sensor.brown_bin', '2027-01-02', 'Brown bin'), st('sensor.black_bin', 'in 8 days', 'Black bin'), st('sensor.food', '03/01/2027', 'Food waste collection'),
        st('binary_sensor.washer', 'on', 'Washer'), st('media_player.tv', 'paused', 'TV'), st('sensor.freezer', '-18', 'Freezer')]);
      window.news = []; window.home = (id, state) => { if (id) all[id] = { ...all[id], state, last_changed: new Date().toISOString() }; return { ...card.hass, states: { ...card.hass.states, ...all } } };
      const open = config => { card.setConfig({ ...card._config, demo: 'off', cards: undefined, ...config }); const s = card._scene, a = s.act; s.act = (x, now) => { news.push(x.text); a(x, now) } };
      window.open9 = open; card.hass = home(); open({});
    }""")
    bins = "['sensor.green_bin', 'sensor.brown_bin', 'sensor.black_bin']"
    page.evaluate(f"open9({{ panels: [{{ show: 'event', entity: 'calendar.family' }}, {{ show: 'people' }}, {{ show: 'bins', entities: {bins} }}, {{ show: 'playing', entity: 'media_player.tv' }}] }})")
    text = lambda: page.evaluate("[...card.shadowRoot.querySelectorAll('.panel')].map(e => e.textContent)")
    got = text(); assert len(got) == 3, f"a player that is not playing still has a panel: {got}"
    assert got[0].endswith("Tomorrow at 14:30") and "<img" in got[0] and not page.evaluate("card.shadowRoot.querySelectorAll('.panel img').length"), got[0]
    assert "Sam" in got[1] and "Robin" not in got[1] and got[2] == "BinsGreen and brown binsTomorrow", got
    page.evaluate("card.hass = home('person.robin', 'home')"); assert "<b>Robin" in text()[1], "the panel did not follow a change"
    page.evaluate("card.hass = home('person.sam', 'not_home'); card.hass = home('person.robin', 'away')"); assert "Nobody home" in text()[1]
    page.evaluate("open9({ panels: [{ show: 'bins', entity: 'sensor.food' }] })"); assert text() == ["BinsFood waste binSunday"], text()
    print("ok  panels")

    page.evaluate(f"""open9({{ panels: undefined, reactions: [{{ do: 'laundry', entity: 'binary_sensor.washer', when: 'off' }}, {{ do: 'welcome', entity: 'person.sam' }}, {{ do: 'sign', entity: 'sensor.freezer', when: '> -10', text: '{{name}} is at {{state}}' }}] }})""")
    for change in ["('person.sam', 'unavailable')", "('person.sam', 'home')", "('binary_sensor.washer', 'unavailable')", "('binary_sensor.washer', 'off')"]: page.evaluate(f"card.hass = home{change}")
    assert page.evaluate("news") == [], "news after a sensor was only out of reach"
    for change in ["('binary_sensor.washer', 'on')", "('binary_sensor.washer', 'off')", "('person.sam', 'not_home')", "('person.sam', 'home')", "('sensor.freezer', '-12')", "('sensor.freezer', '-9')", "('sensor.freezer', '-8')"]: page.evaluate(f"card.hass = home{change}")
    assert page.evaluate("news") == ["The washing is done", "Welcome home, Sam!", "Freezer is at -9"], page.evaluate("news")
    again = "() => { news.length = 0; const c = card; c.remove(); document.getElementById('stage').append(c); c.hass = home(); return news }"
    page.clock.run_for(8000); assert len(page.evaluate(again)) == 3, "news cut short was not told again"
    page.clock.run_for(90000)
    page.evaluate("() => { news.length = 0; const c = card; c.remove(); document.getElementById('stage').append(c); c.hass = home() }"); assert page.evaluate("news") == [], "old news told again"
    for bad in ["{ panels: 'people' }", "{ panels: [{ show: 'nope' }] }", "{ reactions: [{ do: 'nope' }] }"]:
        assert page.evaluate(f"() => {{ try {{ open9({bad}); return false }} catch (e) {{ return true }} }}"), f"accepted {bad}"
    print("ok  news from home")

    saver = (ROOT / "demo" / "screensaver.html").as_uri() + "?after=0.05"  # starts after 3 seconds
    context = browser.new_context(viewport={"width": 1280, "height": 800}, has_touch=True)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(saver)
    showing = lambda: page.evaluate("() => [...document.querySelectorAll('dialog')].some(d => d.querySelector('weather-cleaner-card') && !d.leaving)")
    taps = lambda: page.inner_text("#tap").split()[-1]
    wait = page.wait_for_timeout

    wait(5500); assert not showing(), "started on a device where it is off"
    setup = lambda i: page.locator("weather-cleaner-screensaver " + i)
    assert setup("#ask").is_visible() and not setup("#on").is_visible(), "does not ask to be switched on"
    setup("#no").tap(); assert not setup("#ask").is_visible() and setup("#on").is_visible(), "keeps asking after a no"
    page.reload(); assert not setup("#ask").is_visible(), "asks again after a reload"
    page.evaluate("localStorage.clear()"); page.reload()
    setup("#yes").tap(); assert setup("#on").is_checked() and not setup("#ask").is_visible(), "the button does not switch it on"
    wait(5500); assert showing(), "did not start"
    if OUT: page.screenshot(path=OUT / "screensaver.png")
    print("ok  starts only where it is switched on")

    box = page.locator("#tap").bounding_box()
    page.touchscreen.tap(box["x"] + 20, box["y"] + 20)
    wait(900); assert not showing() and taps() == "0", "the closing tap reached the dashboard"
    page.touchscreen.tap(box["x"] + 20, box["y"] + 20)
    wait(100); assert taps() == "1", "dashboard does not respond afterwards"
    print("ok  a tap closes it and goes no further")

    page.reload(); wait(6000); assert showing(), "forgot it was on after a reload"
    page.keyboard.press("a"); wait(900); assert not showing()
    print("ok  remembered after a reload, closes on a key")

    page.click("#open"); wait(6000); assert showing()
    top = page.evaluate("() => document.elementFromPoint(640, 400).closest('dialog').id")
    assert top != "dlg", "an open dialog sits on top"
    page.touchscreen.tap(640, 400); wait(900); assert not showing()
    page.evaluate("() => document.getElementById('dlg').close()")
    print("ok  covers an open dialog")

    wait(5500); assert showing()
    page.evaluate("() => demo.ring()"); wait(1800); assert not showing()
    wait(2500); assert not showing(), "came back while the doorbell was ringing"
    print("ok  the doorbell closes it")

    page.evaluate("() => { demo.page.views[0].sections[0].cards[0].show_clock = false }")
    wait(6000); assert page.evaluate("() => document.querySelector('dialog weather-cleaner-card')._config.show_clock") is False
    print("ok  picks up changed settings")

    page.touchscreen.tap(640, 400); wait(500)
    page.evaluate("() => { demo.page.views = [] }"); wait(6000)
    assert not showing() and not page.evaluate("() => JSON.parse(localStorage['weather-cleaner-screensaver']).on")
    print("ok  switches off when the setup card is deleted")

    page.reload(); page.tap("weather-cleaner-screensaver #full"); wait(900); assert showing()
    page.mouse.click(300, 300); wait(900); assert not showing()
    print("ok  preview")

    # the settings page: for all devices it saves to the dashboard, for one device it stays in the browser
    page.reload(); page.wait_for_timeout(300)
    stored = lambda: page.evaluate("() => demo.page.views[0].sections[0].cards[0]")
    own = lambda: page.evaluate("() => JSON.parse(localStorage['weather-cleaner-screensaver-own'] || '{}')")
    q = lambda s: page.locator("weather-cleaner-screensaver " + s)
    q("[data-who=fox]").click(); q("[data-k=visits][data-i='3']").click(); q("[data-flag=seasonal]").uncheck(); wait(1600)
    s = stored()
    assert (s["character"], s["visit_min"], s["visit_max"], s["seasonal"]) == ("fox", 15, 30, False), s
    assert s["wake_entities"] == ["binary_sensor.doorbell"] and own() == {}
    q("[data-scope=this]").click(); q("[data-who=bear]").click(); wait(1200)
    assert own() == {"character": "bear"} and stored()["character"] == "fox"
    used = page.evaluate("() => WeatherCleaner.settings(document.querySelector('home-assistant').hass, 'x')")
    assert used["character"] == "bear" and used["visits"] == [15, 30], used
    q("#forget").click(); assert own() == {}
    print("ok  settings for all devices and for one device")

    page.evaluate("() => { demo.admin = false; set('off'); const s = document.querySelector('weather-cleaner-screensaver'); s.hass = document.querySelector('home-assistant').hass; s._sync() }")
    assert q("[data-scope=all]").is_disabled()
    q("[data-who=robot]").click(); wait(1200)
    assert own() == {"character": "robot"} and stored()["character"] == "fox", "someone who is not an admin changed the shared settings"
    print("ok  only admins change shared settings")
    context.close()

def skies(browser, errors):
    """Birds and planes come and go, sleep in between, and lightning never strobes."""
    page = browser.new_page(viewport={"width": 960, "height": 800})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()

    def watch(query, seconds):
        page.goto(f"{PAGE}?{query}&visit=60")
        return [sum(page.evaluate(PAINTED)) > 0 for _ in range(seconds) if page.clock.run_for(1000) is None]

    sky = "() => { const c = document.querySelector('weather-cleaner-card'); c.setConfig({entity: 'weather.demo', height: '100%', cleaner: false}); c.hass = c.hass }"
    for state, sun in [("sunny", 30), ("clear-night", -20)]:
        page.goto(f"{PAGE}?state={state}&sun={sun}&visit=60&fly=1"); page.evaluate(sky)
        on = []
        for _ in range(180):
            page.clock.run_for(1000); on.append(sum(page.evaluate(PAINTED)) > 0)
        assert any(on[:14]), f"nothing in the {state} sky soon after opening"
        assert not all(on) and on.count(False) > 20, f"{state} sky never rests"
        assert any(on[on.index(True) + on[on.index(True):].index(False):]), f"nothing else came in the {state} sky"
    assert not any(watch("state=sunny", 14)), "birds and planes can not be switched off"
    print("ok  birds and planes")

    # a rainbow for five minutes when the rain stops by day, but not at night, in fog, or when switched off
    turn = "([s, e]) => { const c = document.querySelector('weather-cleaner-card'), h = c.hass, w = h.states['weather.demo'], n = h.states['sun.sun']; c.hass = { ...h, states: { ...h.states, 'weather.demo': { ...w, state: s }, 'sun.sun': { ...n, state: e > 0 ? 'above_horizon' : 'below_horizon', attributes: { ...n.attributes, elevation: e } } } } }"
    bow = "() => [...document.querySelector('weather-cleaner-card').shadowRoot.querySelectorAll('canvas')].some(c => c.style.transition && c.style.opacity === '1')"
    for after, sun, fly, want in [("cloudy", 30, 1, True), ("sunny", 30, 1, True), ("cloudy", -20, 1, False), ("fog", 30, 1, False), ("snowy", 30, 1, False), ("cloudy", 30, 0, False)]:
        page.goto(f"{PAGE}?state=rainy&sun={sun}&visit=60{'&fly=1' if fly else ''}"); page.clock.run_for(3000)
        assert not page.evaluate(bow), "rainbow in the rain"
        page.evaluate(turn, [after, sun]); page.clock.run_for(2000)
        assert page.evaluate(bow) == want, (after, sun, fly)
        if want:
            page.clock.run_for(240000); assert page.evaluate(bow), "rainbow left early"
            page.clock.run_for(70000); assert not page.evaluate(bow), "rainbow never left"
    print("ok  rainbow after rain")

    # fog is moved by the browser: three layers that come and go, with nothing drawn between visits
    layers = "() => [...document.querySelector('weather-cleaner-card').shadowRoot.querySelectorAll('div')].filter(d => d.style.transition.includes('opacity') && +d.style.opacity > 0).length"
    page.goto(f"{PAGE}?state=fog&visit=60&fly=1"); page.clock.run_for(8000)
    assert page.evaluate(layers) == 3 and sum(page.evaluate(PAINTED)) == 0, "fog"
    page.evaluate("() => { window.beats = 0; const f = requestAnimationFrame; window.requestAnimationFrame = c => { beats++; return f(c) } }"); page.clock.run_for(5000)
    assert page.evaluate("beats") == 0, "fog keeps the drawing loop busy"
    page.clock.run_for(22000); assert sum(page.evaluate(PAINTED)) > 0, "nobody came in the fog"
    page.evaluate(turn, ["cloudy", 30]); page.clock.run_for(6000)
    assert page.evaluate(layers) == 0, "fog never lifted"
    print("ok  fog")

    # brightness of one spot, 30 times a second for a minute: count how often it jumps up
    page.goto(f"{PAGE}?demo=storm&state=cloudy&visit=60")
    level = "() => { const c = document.querySelector('weather-cleaner-card').shadowRoot.querySelector('canvas'), d = c.getContext('2d').getImageData(0, c.height * .2 | 0, c.width, 1).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 20; return n / c.width }"
    lit, starts = False, []
    for i in range(1800):
        page.clock.run_for(33); now = page.evaluate(level) > .3
        if now and not lit: starts.append(i / 30)
        lit = now
    gaps = [b - a for a, b in zip(starts, starts[1:])]
    assert len(starts) >= 4 and min(gaps) > 3, starts
    page.evaluate("() => { const c = document.querySelector('weather-cleaner-card'); c.setConfig({entity: 'weather.demo', height: '100%', demo: 'storm', lightning: false}); c.hass = c.hass }")
    for _ in range(300):
        page.clock.run_for(66); assert page.evaluate(level) < .3, "lightning can not be switched off"
    print("ok  lightning is slow and can be switched off")
    page.close()

def visits(browser):
    """Someone comes soon after every opening, and a new sky does not restart the wait."""
    page = browser.new_page(viewport={"width": 640, "height": 400})
    page.clock.install()
    page.goto(f"{PAGE}?state=cloudy&visit=60")
    page.evaluate("() => { const c = document.querySelector('weather-cleaner-card'); window.card = c; window.home = c.parentNode }")

    def first(limit, every=None):
        for t in range(1, limit + 1):
            page.clock.run_for(1000)
            if every and t % 5 == 0:
                page.evaluate(every)
            if sum(page.evaluate(PAINTED)) > 0:
                return t

    for _ in range(3):
        page.evaluate("() => { card.remove() }")
        page.clock.run_for(1000)
        page.evaluate("() => { home.appendChild(card) }")
        t = first(40)
        assert t and t >= 10, f"first visit after {t} seconds"
        page.clock.run_for(60000)
    # closed in the middle of a visit: they come back almost at once and start again
    page.evaluate("() => { card.remove(); home.appendChild(card) }")
    assert first(40); page.clock.run_for(5000)
    page.evaluate("() => { card.remove() }"); page.clock.run_for(1000); page.evaluate("() => { home.appendChild(card) }")
    t = first(40)
    assert t and t <= 6, f"back after {t} seconds"
    page.clock.run_for(60000)
    page.evaluate("() => { card.remove(); home.appendChild(card) }")
    sky = "() => { const h = card.hass, w = h.states['weather.demo']; window.flip = !window.flip; card.hass = { ...h, states: { ...h.states, 'weather.demo': { ...w, state: flip ? 'partlycloudy' : 'cloudy' } } } }"
    assert first(40, sky), "a changing sky keeps putting the visit off"
    print("ok  someone comes soon after every opening")
    page.close()

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 1000})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for name, state, wind, sun, busy in CASES:
            page.goto(f"{PAGE}?state={state}&wind={wind}&sun={sun}&visit={0.05 if busy else 5}&cards=3")
            page.wait_for_timeout(9000 if busy else 1500)
            painted = page.evaluate(PAINTED)
            assert page.evaluate("() => document.querySelector('weather-cleaner-card').shadowRoot.querySelector('canvas').width") > 400, 'scene has no size'
            assert (sum(painted) > 0) == busy, (name, painted)
            if OUT:
                page.locator("weather-cleaner-card").screenshot(path=OUT / f"{name}.png")
            print("ok ", name)

        # dry days: nothing is drawn until someone drops by, and it all stops again once they have gone
        for name, state, sun in [("sunbathing", "sunny", 30), ("polishing", "cloudy", 30), ("stargazing", "clear-night", -20)]:
            page.goto(f"{PAGE}?state={state}&sun={sun}&visit=0.04")
            page.wait_for_timeout(700)
            assert sum(page.evaluate(PAINTED)) == 0, name
            page.wait_for_timeout(9000)
            assert sum(page.evaluate(PAINTED)) > 0, name
            if OUT:
                page.locator("weather-cleaner-card").screenshot(path=OUT / f"{name}.png")
        page.evaluate("() => { window.drawn = 0; const f = window.requestAnimationFrame; window.requestAnimationFrame = g => { window.drawn++; return f(g) } }")
        page.evaluate("() => { const c = document.querySelector('weather-cleaner-card'); c.setConfig({entity: 'weather.demo', height: '100%', dry: false, visit_min: .02, visit_max: .02}); c.hass = c.hass }")
        page.wait_for_timeout(500); page.evaluate("window.drawn = 0"); page.wait_for_timeout(3000)
        assert sum(page.evaluate(PAINTED)) == 0 and page.evaluate("window.drawn") == 0, "dry-day visits can not be switched off, or it keeps running"
        print("ok  dry days")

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
        skies(browser, errors)
        visits(browser)
        characters(page)
        screensaver(browser, errors)
        browser.close()
        assert not errors, errors

main()
