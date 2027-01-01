# Weather Cleaner Screen Saver

A screen saver for Home Assistant that turns your weather into a live scene, with a little person who comes along and tidies it up.

Leave a tablet alone for a few minutes and it fades in over whatever dashboard is open. Tap, and you are back where you were.

[![A dragon drying the rain, a snowman melting, bin day, a sleeping cat and fireworks](images/demo.webp)](https://cdn.jsdelivr.net/gh/rainman149/weather-cleaner-screen-saver@main/images/video.mp4)

*[Watch the full video](https://cdn.jsdelivr.net/gh/rainman149/weather-cleaner-screen-saver@main/images/video.mp4) (1 minute, no sound)*

| Rain | Snow |
| --- | --- |
| ![A dragon drying the rain off the screen](images/rain.png) | ![A dog digging through snow towards a snowman](images/snow.png) |
| **Bin day** | **A nap on your panels** |
| ![A fox wheeling out the green bin](images/bins.png) | ![A cat asleep on top of a panel](images/cat.png) |
| **Thunderstorms** | **Wind** |
| ![A robot jumping at lightning](images/storm.png) | ![A dog chasing leaves](images/wind.png) |
| **Sunny** | **Clear night** |
| ![Sunbathing in a deckchair](images/sunny.png) | ![A dragon toasting a marshmallow](images/night.png) |
| **Thaw** | **New Year** |
| ![A snowman melting in the sun](images/thaw.png) | ![Fireworks and a sparkler](images/fireworks.png) |

- **Rain** runs down misted glass until someone in a yellow raincoat squeegees it clear.
- **Snow** builds into drifts until they get shovelled.
- **Wind** brings leaves, and a leaf blower. Rain and wind together give you both.
- **Snow and wind together** make a blizzard. **Thunderstorms** bring lightning, in slow, well-spaced flashes that can be switched off.
- **Fog** rolls in, and someone comes looking with a lantern.
- **Dry days** are for sunbathing in a deckchair, polishing the screen or stargazing. Birds and aeroplanes fly over, with the odd surprise: a hot air balloon, an owl, some bats or, in December, Santa's sleigh. When daytime rain stops, there is a rainbow.
- **They notice things**: thunder makes them jump, and they wave at passing planes.
- **They bring news from home**: someone wheels out the right bin the evening before, carries in the washing when it's finished, or welcomes people back by name.
- **Panels along the bottom** for who's home, your next event, bin day, what's playing or any sensor. The cat likes to sleep on them.
- **A snowman** hops in when it snows, adds to the drifts, and melts down to his hat when it stops.
- **Fireworks** on New Year's Eve and Bonfire Night, or any date you choose, with sparklers.
- **Eleven cleaners** to choose from, or a random one each visit.
- The sky follows the sun: dawn, day, dusk and night.
- It eases off by itself on slower tablets, and rests between visits in calm weather.

It is one JavaScript file with no other cards or libraries needed, and it makes no network requests of its own.

> **A hobby project.** It is shared as it is, in the hope that others enjoy it. Reports and ideas are welcome, but fixes come when there is time for them.
>
> **Made with AI.** The idea and the testing at home are mine. The code and these instructions were written with Claude, an AI assistant.

## Install

### Marketplace (Home Assistant 2026.11 or later)

The Marketplace is what HACS became when it was built into Home Assistant. Adding a project by its link needs a connected GitHub account.

1. Go to **Settings > Marketplace** and choose **Add from link**.
2. Paste `https://github.com/rainman149/weather-cleaner-screen-saver`.
3. Install **Weather Cleaner Screen Saver** and reload your browser.

### HACS (earlier versions)

1. In HACS, open the three-dot menu and choose **Custom repositories**.
2. Add `https://github.com/rainman149/weather-cleaner-screen-saver` with the type **Dashboard**.
3. Install **Weather Cleaner Screen Saver** and reload your browser.

### By hand

1. Copy `dist/weather-cleaner-screen-saver.js` into `config/www/`.
2. In **Settings > Dashboards > three-dot menu > Resources**, add `/local/weather-cleaner-screen-saver.js` as a **JavaScript module**.
3. Reload your browser.

## Set up the screen saver

1. On any dashboard, add a card and search for **Weather Cleaner Screen Saver**. Pick your weather entity, save it, and press **Done** to finish editing.
2. **Turn it on for each device.** Open that dashboard on every tablet or computer that should have the screen saver, and press **Turn on for this device** on the card. Adding the card doesn't start it by itself.
3. Leave the screen alone. It starts after 5 minutes, which you can change on the card.

It then covers every dashboard on that device, not just the one with the setup card. Devices where you haven't turned it on, such as phones, are left alone.

### It isn't starting?

- **No switch on the card?** You have probably added the **Weather Cleaner Card**, which only shows the scene on a dashboard. Add the one called **Weather Cleaner Screen Saver**.
- **Still editing the dashboard?** It waits until you press **Done**.
- **Does the screen switch off first?** Make the device's own sleep time longer than the screen saver's.
- **Using a kiosk app?** Its own screen saver may be starting first. See [below](#already-using-a-kiosk-app).

![The settings page](images/settings.png)

### Changing the settings

Everything is on the card, and changes save as you make them. The preview at the top lets you try each kind of weather without affecting your other devices.

- **All devices** changes the shared settings. They are saved in the dashboard, so only admins can change them, and every device picks them up the next time its screen saver starts.
- **Just this device** keeps your choices on the device you are using, on top of the shared settings. Anyone can do this.

### Panels and news from home

Both are further down the card, and each starts with a row of buttons to add one.

![Adding panels and news from home](images/settings-news.png)

- **Panels along the bottom** show who's home, your next calendar event, bin day, what's playing or any sensor. Up to four fit.
- **Bring news from home** sends someone on when something happens. Choose what sets it off, change the words if you like, and press **Try it** to see it in the preview.

| News | Starts when | What they do |
| --- | --- | --- |
| Bin day | Bins are due: from 4pm the day before until noon on the day | Wheels out a bin in the right colour |
| Washing finished | Your machine's sensor turns on, or says it has finished. For one that is on while washing, enter `off` | Carries in a basket of washing |
| Parcel delivered | Your sensor turns on, or counts above 0 | Carries in a box |
| Someone gets home | A person arrives home | Waves, with a welcome sign |
| Music playing | A player is playing | Dances |
| Hold up a sign | Anything you choose | Holds up a sign with your words |

Bin day and signs are repeated on every other visit while they last, as is dancing. The rest happen once. News from up to ten minutes before the screen saver starts is still told.

Bin day understands calendars, and sensors holding a date, a number of days or words like "Tomorrow". Add one for each bin and it picks the next.

You only need one of these cards. Delete it and the screen saver switches off everywhere. You can also use Home Assistant's own card editor, or YAML. If your dashboards are in YAML files, change the shared settings there.

```yaml
type: custom:weather-cleaner-screensaver
entity: weather.home
start_after: 5
wake_entities:
  - binary_sensor.doorbell
```

| Setting | Default | What it does |
| --- | --- | --- |
| `start_after` | `5` | Minutes without a touch before it starts |
| `wake_entities` | none | Closes the screen saver when one of these turns on, rings or fires |

All the [scene settings](#scene-settings) below work here too, except `height`.

### What it can't do

- It only runs while Home Assistant is open on the screen, and not over other apps.
- After a page reload, it needs a dashboard to have been opened before it can start.
- It can't dim or switch off the screen, or stop the device going to sleep. Use the device's settings or a kiosk app for that.
- Clearing the browser's data switches it off on that device, along with that device's own settings, so turn it on again.

### Already using a kiosk app?

If your kiosk app has its own screen saver that can show a dashboard, use the card below on a full-screen view and point the app at it. Use one or the other, not both.

## Use it as a card

To put the scene on a dashboard, add a card and search for **Weather Cleaner Card**. For a full-screen view, use a **Panel** view and set the height:

```yaml
type: custom:weather-cleaner-card
entity: weather.home
height: 100vh
```

`100vh` suits kiosk mode, where the Home Assistant header is hidden. With the header showing, use `calc(100vh - 56px)`.

## Panels and news in YAML

These work in the screen saver and in the card.

```yaml
panels:
  - show: people
  - show: event
    entity: calendar.family
  - show: bins
    entities:
      - sensor.green_bin
      - sensor.black_bin
  - show: entity
    entity: sensor.solar_power
    title: Solar
reactions:
  - do: bins
    entities:
      - sensor.green_bin
      - sensor.black_bin
  - do: laundry
    entity: binary_sensor.washing_machine
    when: "off"
  - do: sign
    entity: sensor.freezer_temperature
    when: "> -10"
    text: The freezer is warming up
```

`show` can be `people`, `event`, `bins`, `playing` or `entity`. `do` can be `bins`, `laundry`, `parcel`, `welcome`, `dance` or `sign`. `when` is the state to wait for, or a number to go above or below, and needs quotes around `on` and `off`. In `text`, `{name}` and `{state}` are filled in for you. `colour` sets the bin: `green`, `brown`, `blue`, `black`, `grey`, `red`, `purple` or `yellow`.

## Scene settings

| Setting | Default | What it does |
| --- | --- | --- |
| `entity` | required | Your weather entity |
| `height` | fills its space | Any CSS height, such as `100vh` or `400px` |
| `panels` | none | Panels along the bottom, [as above](#panels-and-news-in-yaml) |
| `reactions` | none | News from home, [as above](#panels-and-news-in-yaml) |
| `cards` | none | Any Home Assistant cards to show along the bottom (YAML only) |
| `show_clock` | `true` | Show the time |
| `show_date` | `true` | Show the date |
| `show_weather` | `true` | Show the temperature and condition |
| `cleaner` | `true` | Show the little person |
| `dry` | `true` | Let them visit when there is nothing to clean |
| `flyovers` | `true` | Birds, aeroplanes, rainbows and other things in the sky |
| `lightning` | `true` | Lightning flashes in thunderstorms |
| `snowman` | `true` | A snowman while it snows, who melts afterwards |
| `fireworks` | `new_year`, `bonfire_night` | Evenings with fireworks, when it is dark and dry. Also `fourth_of_july`, or any date as `"MM-DD"` |
| `visit_min` | `5` | Shortest time between visits, in minutes |
| `visit_max` | `10` | Longest time between visits, in minutes |
| `intensity` | `1` | Amount of weather, from `0.3` to `2` |
| `wind_threshold` | 20 mph | Wind speed that brings leaves, in your weather entity's own unit |
| `sun_entity` | `sun.sun` | Used for the time of day |
| `demo` | `off` | Show a scene whatever the weather: `cycle`, `rain`, `pour`, `storm`, `snow`, `blizzard`, `sleet`, `fog`, `wind`, `rainbow`, `sun`, `polish`, `stars`, `thaw` or `fireworks` |
| `show_fps` | `false` | Show the measured speed, for testing a device |

### Who comes to clean

![Little person, robot, penguin, fox, bear, cat, dog, dragon, Santa, Easter Bunny and ghost](images/characters.png)

| Setting | Default | What it does |
| --- | --- | --- |
| `character` | `person` | `person`, `robot`, `penguin`, `fox`, `bear`, `cat`, `dog`, `dragon`, `santa`, `bunny`, `ghost` or `random` |
| `random_from` | the first five | Which characters `random` picks from |
| `seasonal` | `true` | Seasonal guests take every other visit |
| `skin`, `hair`, `raincoat`, `winter_coat`, `jumper` | | Colours for the little person, such as `"#ffc61a"` |

The seasonal guests are Santa from 1 to 26 December, the Easter Bunny from a week before Easter to Easter Monday, and a ghost from 24 to 31 October. Demo mode leaves them out.

```yaml
type: custom:weather-cleaner-screensaver
entity: weather.home
character: random
random_from:
  - fox
  - penguin
  - robot
```

### Visits

Someone turns up 15 to 30 seconds after the screen saver starts. After that, visits are `visit_min` to `visit_max` minutes apart.

## Using the scene in your own card

`window.WeatherCleaner` gives other custom cards the weather and the cleaner:

```js
const options = await WeatherCleaner.settings(hass, 'my-dashboard'); // follow the setup card on that dashboard, or null
const scene = WeatherCleaner.create(options || {});
scene.attach(wrapper, content);            // weather goes behind and in front of content
scene.set('snowy', 12, 'mph', false);      // condition, wind and unit, and whether it is night
scene.stop();                              // call when your card is removed
```

## Good to know

- The scene follows what your weather entity says. Most are forecasts that update about once an hour, so it can be raining on screen and dry outside.
- If your device asks for reduced motion, the card shows a still scene.

## Developing

There is no build step. `dist/weather-cleaner-screen-saver.js` is the source.

- Open `demo/index.html` in a browser to try every kind of weather, or `demo/screensaver.html` for the screen saver. Neither needs Home Assistant.
- Run `python tests/smoke.py` to check them all. The top of that file says what to install.

## Say thanks

This is free and always will be. If it made you smile, you can [buy me a coffee](https://paypal.me/chrishill).

## Licence

[MIT](LICENSE)
