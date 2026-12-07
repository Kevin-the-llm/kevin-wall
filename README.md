# Kevin wall

A kitchen wall for [Kevin](https://github.com/kevin-the-llm): a
[MagicMirror²](https://magicmirror.builders/) module for a 1920 x 1080 screen,
made for a Raspberry Pi. The left third is "today first": Kevin on his hill
with a speech bubble, the date, the weather, today's events in big letters and
what comes next. The right side has one to-do card per person and a
three-week calendar.

The wall needs no credentials and no Kevin server. Its events come from
MagicMirror's stock `calendar` module; the weather and the to-do cards come
from an optional JSON file that you provide. The speech bubble is built from
fixed sentences in the module, so it can only say what the calendar and the
weather show. Anyone in the kitchen can read the wall, so give it nothing
private.

## Install

1. Install MagicMirror² on the Pi.
2. Copy the module:

   ```sh
   cp -r MMM-KevinWall ~/MagicMirror/modules/
   ```

3. In `~/MagicMirror/config/config.js`, keep the stock `calendar` module as
   the event source (with no `position`, it draws nothing) and add this one:

   ```js
   {
     module: "calendar",
     config: {
       broadcastPastEvents: true,
       calendars: [{ url: "https://example.com/family.ics", color: "#3b82f6" }]
     }
   },
   {
     module: "MMM-KevinWall",
     position: "fullscreen_above",
     config: {
       dataUrl: "modules/MMM-KevinWall/wall.json",
       colors: { sam: "#3b82f6", alex: "#ec4899" }
     }
   }
   ```

After a change to the module's files, reload the page. A change to
`node_helper.js` runs on the server side, so it needs a MagicMirror restart.

## Weather and to-dos

`dataUrl` points to a JSON file that the browser on the Pi can fetch. Leave it
empty for a calendar-only wall. On a failed fetch the last good copy stays on
screen, with a small "offline" note. Something on your side writes the file,
for example a cron job that reads your weather service and to-do lists:

```json
{
  "weather": {
    "today": { "high": 71, "low": 54 },
    "hours": [
      { "label": "9 AM", "temp": 60, "icon": "partly-cloudy" },
      { "label": "12 PM", "temp": 68, "icon": "sunny" }
    ]
  },
  "todos": [
    {
      "owner": "sam",
      "name": "Sam",
      "total": 5,
      "items": [{ "text": "Return library books", "due": "Fri" }, "Call the dentist"]
    }
  ]
}
```

`icon` is one of `sunny`, `clear-night`, `partly-cloudy`,
`partly-cloudy-night`, `cloudy`, `showers`, `rain`, `thunderstorm`, `snow`,
`sleet`, `hail`, `fog` and `windy`. A to-do card takes its colour from
`colors[owner]`, or else from its place in `columnColors`.

## Everyday events

An event at the same hours on most weekdays (school, work) is drawn as one
thin line under the day, not as a bar. The module finds these by counting.
`usual` gives them a short name or a colour:

```js
usual: [{ match: "^Lincoln Elementary", label: "School", color: "#f59e0b" }]
```

An all-day event that matches `noSchool` (default: "break" or "no school")
replaces that line with "No school".

## Kevin moves

`kevin-stage.js` draws Kevin, his hill and his sky on a canvas with the rules
of the Kevin app: the sky follows the clock and the weather, he blinks and
sways, and every half minute he plays a short show. A holiday adds shows of
its own from 14 days before it. A birthday on the calendar today (an event
with "birthday" or "b-day" in its title) adds a cake, balloons and confetti,
on that day only. He says the first word of the title when it is a name:
"Sam's Birthday" gives "Happy birthday, Sam!".

The Pi has no fan, so the module can go down a step by itself. `motion` sets
the most that he moves:

| `motion` | What you see |
| --- | --- |
| `"always"` (default) | He moves all the time, at `fps` (30) frames a second. |
| `"calm"` | A still picture. He blinks, and he waves one time a minute. |
| `"off"` | A still picture. |

`node_helper.js` reads the temperature of the Pi every 20 seconds. At
`hotAt` (70 C) the wall goes down to "calm", at `stopAt` (78 C) to "off", and
it goes back up at `coolAt` (62 C) or less. If the browser draws less than
half of the frames for 30 seconds, the wall is "calm" for `slowRest` (30)
minutes. While he moves less than `motion` asks for, a small note at the
bottom left says "Kevin rests" with the temperature.

## The Pi

`pi/setup-pi-hardening.sh` lets unattended-upgrades install the Raspberry Pi
archive's updates too (kernel, firmware, the kiosk's Chromium), and turns off
rpcbind. Run it on the Pi with `sudo`.

`pi/hide-cursor.py` hides the mouse pointer. `cursor: none` in CSS is not
enough: it only applies once the pointer moves, and with no mouse plugged in
it never does. The script installs an invisible pointer theme and selects it
for labwc. Run it on the Pi as the kiosk user, then reload labwc:

```sh
python3 pi/hide-cursor.py
labwc --reconfigure
```

`--undo` and the same reload bring the pointer back.

## Development

`scripts/check.sh` runs every check a pull request must pass: the JavaScript
parses, the stage rules pass `tests/stage.test.js` (Node.js 20 or newer), and
the Pi scripts parse.

To try a change without touching the real wall, start a second MagicMirror
on another port with its own config:

```sh
MM_CONFIG_FILE=config/config-test.js MM_PORT=8096 node serveronly
```

## License

Apache-2.0. The Nunito font is under the SIL Open Font License
(`MMM-KevinWall/Nunito-OFL.txt`).
