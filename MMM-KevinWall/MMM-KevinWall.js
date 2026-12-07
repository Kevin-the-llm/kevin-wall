/* MMM-KevinWall
 *
 * The whole kitchen wall as one module, in Kevin's colours. The left third is
 * "today first": Kevin on his hill with a speech bubble, the date, the weather,
 * today's events in big letters and what comes next. The right side has one
 * to-do card per person and a three-week calendar.
 *
 * DATA, two sources and no credentials:
 *  - `CALENDAR_EVENTS`, which the stock `calendar` module broadcasts. That
 *    module stays in config.js as the event provider; it draws nothing.
 *  - `dataUrl`, an optional JSON file that you provide (README.md, "Weather
 *    and to-dos"). It holds the weather and the to-do columns. On a failed
 *    fetch the last good copy stays on screen: a blank wall is worse than a
 *    stale one.
 *
 * MOTION: Kevin, his hill and his sky move with the rules of the Kevin app
 * (kevin-stage.js). `motion` picks how much:
 *   "always"  he moves all the time and plays his short shows;
 *   "calm"    a still picture; he blinks, and he waves one time a minute;
 *   "off"     a still picture.
 * The Pi has no fan. So the module watches the temperature and the frame
 * rate, and goes down one step by itself when the Pi is hot or slow.
 *
 * WORDS: the speech bubble is built here from fixed sentences. No model
 * writes it, so it can never say a thing the calendar does not show.
 *
 * PRIVACY: anyone in the kitchen reads this wall. It shows only what the two
 * sources send; nudges and other private things never come here.
 */
Module.register("MMM-KevinWall", {
  defaults: {
    // Empty: no weather and no to-do cards, only the calendar.
    dataUrl: "",
    updateInterval: 10 * 60 * 1000,
    weeks: 3,
    maxEventLines: 6,
    maxItemsPerList: 4,
    // To-do owner key -> colour, like { sam: "#3b82f6", alex: "#ec4899" }.
    colors: {},
    // A column with no colour above takes the one for its POSITION, so no
    // household name has to be written here.
    columnColors: ["#3b82f6", "#ec4899", "#22a55b", "#a855f7"],
    // Calendar colour -> [soft background, dark text] for an event bar.
    pastel: {
      "#3b82f6": ["#CFE2FF", "#1F3F78"],
      "#ec4899": ["#FFD3E2", "#8A2B55"],
      "#f59e0b": ["#FFE7B8", "#7A4B00"]
    },
    // An event at the same hours on most weekdays (school, work) is "usual".
    // It is drawn as one thin line under the day, not as a bar, so the real
    // events stand out. This is found by counting; `usual` only renames or
    // recolours a match: [{ match: "regex on the title", label, color }].
    usual: [],
    usualPerWeek: 2,
    // An all-day event that matches this means the usual line is replaced.
    noSchool: "\\b(break|no school)\\b",
    noSchoolText: "No school",
    // How much Kevin moves: "always", "calm" or "off" (see the top).
    motion: "always",
    fps: 30,
    // Degrees C. At hotAt the wall goes down to "calm", at stopAt to "off".
    // It goes back up when the Pi is at coolAt or less.
    hotAt: 70,
    stopAt: 78,
    coolAt: 62,
    // Minutes of "calm" after the Pi could not draw fast enough.
    slowRest: 30
  },

  start () {
    this.brief = null;
    this.events = [];
    this.stale = false;
    this.fetchBrief();
    setInterval(() => this.fetchBrief(), this.config.updateInterval);
    // The day, the greeting and "is on now" change without any new data.
    setInterval(() => this.updateDom(0), 5 * 60 * 1000);

    this.show = new KevinStage.Stage();
    this.heat = null;        // null, "calm" or "off": what the heat allows.
    this.temp = null;
    this.slowUntil = 0;
    this.slow = { frames: 0, time: 0, bad: 0 };
    this.burstEnd = 0;
    this.lastTs = 0;
    this.seconds = 0;
    this.now = "";
    this.sendSocketNotification("KW_WATCH", {});
    setInterval(() => this.second(), 1000);
  },

  getStyles () {
    return [this.file("MMM-KevinWall.css")];
  },

  getScripts () {
    return [this.file("kevin-stage.js")];
  },

  socketNotificationReceived (name, payload) {
    if (name !== "KW_TEMP" || !payload || typeof payload.c !== "number") return;
    const c = this.temp = payload.c, cfg = this.config;
    if (c >= cfg.stopAt) this.heat = "off";
    else if (c >= cfg.hotAt) this.heat = this.heat === "off" ? "off" : "calm";
    else if (c <= cfg.coolAt) this.heat = null;
  },

  notificationReceived (name, payload) {
    if (name !== "CALENDAR_EVENTS" || !Array.isArray(payload)) return;
    this.events = payload.map((e) => ({
      title: String(e.title || "").trim(),
      start: new Date(Number(e.startDate)),
      end: new Date(Number(e.endDate)),
      allDay: !!e.fullDayEvent,
      color: String(e.color || "").toLowerCase()
    })).filter((e) => e.title && !isNaN(e.start) && !isNaN(e.end));
    // The same event on two people's calendars is one event on the wall.
    const seen = {};
    this.events = this.events.filter((e) => {
      const k = e.title.toLowerCase() + "|" + e.start.getTime() + "|" + e.end.getTime();
      return seen[k] ? false : (seen[k] = true);
    });
    this.updateDom(0);
  },

  fetchBrief () {
    if (!this.config.dataUrl) return;
    fetch(this.config.dataUrl, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then((json) => {
        this.brief = json;
        this.stale = false;
        this.updateDom(0);
      })
      .catch((err) => {
        Log.warn("MMM-KevinWall fetch failed: " + err.message);
        this.stale = true;
        this.updateDom(0);
      });
  },

  // --- small helpers --------------------------------------------------------

  el (tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  },

  // Fixed drawings only. Never called with text from a calendar or a list.
  art (cls, svg) {
    const n = this.el("span", cls);
    n.innerHTML = svg;
    return n;
  },

  day (d, add) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (add || 0));
  },

  // "10:30", "3:15". With `short`, a full hour is "8".
  clock (d, short) {
    const h = d.getHours() % 12 || 12, m = d.getMinutes();
    return short && !m ? String(h) : h + ":" + String(m).padStart(2, "0");
  },

  // The first and last day an event touches. An all-day event ends at the
  // midnight after its last day, so one millisecond comes off the end.
  span (e) {
    const last = e.end > e.start ? new Date(e.end - 1) : e.start;
    return [this.day(e.start), this.day(last)];
  },

  onDay (e, d) {
    const s = this.span(e);
    return s[0] <= d && d <= s[1];
  },

  long (e) {
    const s = this.span(e);
    return s[1] > s[0];
  },

  tint (e) {
    return this.config.pastel[e.color] || ["#EFE3D6", "#4A3328"];
  },

  // --- which events are "usual" ---------------------------------------------

  // Sorts the events into the real ones and the usual ones (see `usual` in
  // defaults). A weekly event shows once a week and stays a real event; a
  // school day shows five times a week and becomes a thin line.
  sort (from, to) {
    const cfg = this.config, seen = {};
    const keyOf = (e) => e.title + "|" + this.clock(e.start) + "|" + this.clock(e.end);
    const timed = (e) => !e.allDay && !this.long(e);
    this.events.forEach((e) => {
      if (!timed(e) || e.start < from || e.start >= to) return;
      const wd = e.start.getDay();
      if (wd === 0 || wd === 6) return;
      (seen[keyOf(e)] = seen[keyOf(e)] || {})[this.day(e.start).getTime()] = 1;
    });
    const need = cfg.usualPerWeek * cfg.weeks;
    const usual = [], real = [];
    this.events.forEach((e) => {
      const hit = timed(e) && Object.keys(seen[keyOf(e)] || {}).length >= need;
      if (!hit) return real.push(e);
      // u.match comes from this mirror's own config.js, written by the owner.
      // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
      const rule = cfg.usual.find((u) => new RegExp(u.match, "i").test(e.title)) || {};
      usual.push({
        start: e.start,
        label: rule.label || e.title,
        color: rule.color || e.color || "#9aa0a6",
        hours: this.clock(e.start, true) + "-" + this.clock(e.end, true)
      });
    });
    real.sort((a, b) => a.start - b.start);
    return { usual, real };
  },

  // --- pictures -------------------------------------------------------------

  ICONS: {
    cake: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="9" rx="2" fill="currentColor"/><rect x="11" y="5" width="2" height="6" fill="currentColor"/><circle cx="12" cy="4" r="1.6" fill="#F0603F"/></svg>',
    leaf: '<svg viewBox="0 0 24 24"><path d="M12 3 Q21 12 12 21 Q3 12 12 3Z" fill="#E0862F"/></svg>',
    recycle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="12 5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 7 7 .6-5.4 4.6 1.8 7-6.4-4-6.4 4 1.8-7L2 9.6 9 9z" fill="#F2B544"/></svg>'
  },

  // True when the calendar has a birthday on this day. Kevin then plays his
  // birthday shows (kevin-stage.js). The answer is kept for one minute.
  birthdayOn (now) {
    const key = Math.floor(now.getTime() / 60000);
    if (this.bdayKey !== key || this.bdayOf !== this.events) {
      const today = this.day(now);
      this.bdayKey = key;
      this.bdayOf = this.events;
      const mine = this.events.filter((e) => this.BIRTHDAY.test(e.title) && this.onDay(e, today));
      this.bday = mine.length > 0;
      this.bdayName = this.birthdayNames(mine.map((e) => e.title));
    }
    return this.bday;
  },

  // Whose birthday it is: the FIRST word of the title, when the words
  // before "birthday" are a few plain words. "Sam's Birthday" and "Sam
  // Smith's birthday" -> "Sam"; "Mom's surprise birthday" -> "Mom". Null
  // when that word is not a name ("Happy Birthday Sam") or the title is
  // not that plain.
  birthdayName (title) {
    const m = /^([^]*?)(?:birthday|b-day)/i.exec(title);
    if (!m) return null;
    // "Grandma's 80th Birthday": the number is not a part of the name.
    const before = m[1].replace(/[\s\-–—:,]+$/u, "").replace(/\s+\d+(st|nd|rd|th)?$/i, "").trim();
    const words = before.split(/\s+/);
    if (!/^\p{L}[\p{L} .'’-]{0,23}$/u.test(before) || words.length > 3) return null;
    let n = words[0];
    if (/['’]s$/i.test(n)) n = n.slice(0, -2);            // Sam's
    else if (/s['’]$/i.test(n)) n = n.slice(0, -1);       // James'
    else if (words.length === 1 && /[^s]s$/i.test(n) && n.length > 3) n = n.slice(0, -1);   // "Chandas Birthday"
    const ok = /^\p{L}[\p{L}.'’-]{0,23}$/u.test(n) && !this.NOT_A_NAME.includes(n.toLowerCase());
    return ok ? n : null;
  },

  // First words that are not a name: "Happy Birthday Sam", "My Birthday".
  NOT_A_NAME: ("a an the my our your his her their its happy surprise big little " +
    "family kids kid work office team school church no").split(" "),

  // "Sam", "Sam and Alex", "Sam, Alex and Jo". More than three, or
  // none: null, and he says only "Happy birthday!".
  birthdayNames (titles) {
    const names = [];
    titles.forEach((t) => {
      const n = this.birthdayName(t);
      if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
    });
    if (!names.length || names.length > 3) return null;
    return names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  },

  BIRTHDAY: /birthday|b-day/i,

  // A small picture in front of an event title, chosen by a word in it.
  iconFor (title) {
    const t = title.toLowerCase();
    if (this.BIRTHDAY.test(t)) return this.ICONS.cake;
    if (/recycl/.test(t)) return this.ICONS.recycle;
    if (/\bbreak\b|vacation/.test(t)) return this.ICONS.leaf;
    if (/party|concert|recital|show\b|on ice/.test(t)) return this.ICONS.star;
    return null;
  },

  PICS: {
    turkey: '<svg viewBox="0 0 60 50" width="46" height="38"><g stroke-linecap="round" stroke-width="8"><path d="M22 28 L4 22" stroke="#C8472B"/><path d="M22 26 L8 10" stroke="#E0862F"/><path d="M24 24 L20 4" stroke="#E3B341"/><path d="M26 24 L34 6" stroke="#E0862F"/></g><ellipse cx="30" cy="32" rx="15" ry="12" fill="#8A5A3A"/><path d="M40 28 L46 14" stroke="#8A5A3A" stroke-width="6" stroke-linecap="round"/><circle cx="47" cy="12" r="5.5" fill="#8A5A3A"/><circle cx="48.5" cy="11" r="1.2" fill="#2A1A16"/><path d="M52 12 l6 2 -6 2z" fill="#E3B341"/><ellipse cx="51" cy="18" rx="1.8" ry="3.5" fill="#E5484D"/><path d="M27 43v5M34 43v5" stroke="#E0862F" stroke-width="2.5"/></svg>',
    tree: '<svg viewBox="0 0 40 50" width="34" height="42"><rect x="17" y="40" width="6" height="8" fill="#8A5A3A"/><path d="M20 4 L32 22 H26 L36 40 H4 L14 22 H8Z" fill="#3E9B5F"/><circle cx="20" cy="5" r="3.5" fill="#F2B544"/><circle cx="15" cy="30" r="2.2" fill="#E5484D"/><circle cx="26" cy="33" r="2.2" fill="#F2B544"/><circle cx="21" cy="20" r="2.2" fill="#fff"/></svg>',
    pumpkin: '<svg viewBox="0 0 44 40" width="42" height="38"><rect x="20" y="2" width="4" height="8" rx="2" fill="#5E8A3A"/><ellipse cx="13" cy="24" rx="11" ry="13" fill="#E0762F"/><ellipse cx="31" cy="24" rx="11" ry="13" fill="#E0762F"/><ellipse cx="22" cy="24" rx="10" ry="14" fill="#F0903F"/></svg>',
    heart: '<svg viewBox="0 0 40 36" width="38" height="34"><path d="M20 34 C2 22 2 6 12 4 C17 3 20 8 20 10 C20 8 23 3 28 4 C38 6 38 22 20 34Z" fill="#F0603F"/></svg>',
    firework: '<svg viewBox="0 0 40 40" width="38" height="38"><g stroke-width="4" stroke-linecap="round"><path d="M20 4v8M20 28v8M4 20h8M28 20h8" stroke="#E5484D"/><path d="M9 9l5 5M26 26l5 5M31 9l-5 5M14 26l-5 5" stroke="#3b82f6"/></g><circle cx="20" cy="20" r="4" fill="#F2B544"/></svg>',
    egg: '<svg viewBox="0 0 34 42" width="32" height="40"><path d="M17 3 C27 3 32 20 32 27 C32 36 25 40 17 40 C9 40 2 36 2 27 C2 20 7 3 17 3Z" fill="#CFE2FF"/><path d="M4 22 l5 -4 5 4 5 -4 5 4 6 -4" fill="none" stroke="#F0603F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="31" r="2.2" fill="#F2B544"/><circle cx="22" cy="31" r="2.2" fill="#3E9B5F"/></svg>',
    hat: '<svg viewBox="0 0 40 44" width="36" height="40"><path d="M20 6 L34 40 H6Z" fill="#a855f7"/><path d="M13 24 l14 4M10 32 l20 5" stroke="#FFD27A" stroke-width="3"/><circle cx="20" cy="6" r="5" fill="#F2B544"/></svg>'
  },

  // The few days that get a name and a small picture. All from the date.
  holiday (d) {
    const m = d.getMonth() + 1, n = d.getDate(), y = d.getFullYear();
    if (m === 1 && n === 1) return ["New Year", "hat"];
    if (m === 2 && n === 14) return ["Valentine's", "heart"];
    if (m === 7 && n === 4) return ["July 4th", "firework"];
    if (m === 10 && n === 31) return ["Halloween", "pumpkin"];
    if (m === 12 && n === 25) return ["Christmas", "tree"];
    if (m === 11 && d.getDay() === 4 && n >= 22 && n <= 28) return ["Thanksgiving", "turkey"];
    // Easter Sunday (the "anonymous Gregorian" rule).
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, g = Math.floor((8 * b + 13) / 25);
    const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const q = Math.floor((a + 11 * h + 19 * l) / 433);
    const em = Math.floor((h + l - 7 * q + 90) / 25), ed = (h + l - 7 * q + 33 * em + 19) % 32;
    if (m === em && n === ed) return ["Easter", "egg"];
    return null;
  },

  // --- the left side: today first -------------------------------------------

  SKY: {
    "sunny": "sunny", "clear-night": "clear", "partly-cloudy": "partly cloudy",
    "partly-cloudy-night": "partly cloudy", "cloudy": "cloudy", "showers": "rainy",
    "rain": "rainy", "thunderstorm": "stormy", "snow": "snowy", "sleet": "icy",
    "hail": "icy", "fog": "foggy", "windy": "windy"
  },

  short (s, n) {
    return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
  },

  // Kevin's two sentences. Fixed words; only the event and numbers change.
  say (now, real) {
    const today = this.day(now), h = now.getHours();
    const hello = h < 12 ? "Good morning!" : h < 17 ? "Good afternoon!" : "Good evening!";
    const mine = real.filter((e) => this.onDay(e, today));
    const timed = mine.filter((e) => !e.allDay && !this.long(e) && e.end > now);
    let plan;
    if (timed.length) {
      const e = timed[0], t = this.short(e.title, 26);
      plan = e.start > now ? t + " is at " + this.clock(e.start) + "." : t + " is on now.";
    } else if (h >= 17) {
      const next = real.filter((e) => this.onDay(e, this.day(today, 1)) && !this.long(e));
      plan = next.length
        ? "Tomorrow: " + this.short(next[0].title, 24) + (next[0].allDay ? "." : " at " + this.clock(next[0].start) + ".")
        : "Nothing on the calendar tomorrow.";
    } else {
      plan = mine.length ? "Nothing more today." : "Nothing on the calendar today.";
    }
    const wx = (this.brief && this.brief.weather) || {};
    const sky = this.SKY[((wx.hours || [])[0] || {}).icon];
    const t = wx.today || {};
    let air = "";
    if (sky && h >= 17 && typeof t.low === "number") air = "It is " + sky + ", and " + t.low + " tonight.";
    else if (sky && typeof t.high === "number") air = "It is " + sky + ", and " + t.high + " today.";
    return [hello + " " + plan, air];
  },

  // The words in the bubble: an act's own words, or the hello.
  bubble (say) {
    say.replaceChildren(...(this.show.say ? [this.show.say] : this.hello)
      .filter(Boolean).map((line) => this.el("div", "", line)));
  },

  canvas (cls, w, h) {
    const cv = this.el("canvas", cls), dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    return cv;
  },

  stage (now, real) {
    const stage = this.el("div", "KW-stage");
    stage.appendChild(this.canvas("KW-sky", 580, 430));
    this.hello = this.say(now, real);
    const say = this.el("div", "KW-say");
    this.bubble(say);
    stage.appendChild(say);
    return stage;
  },

  // --- motion ---------------------------------------------------------------

  // The word the stage knows for the weather now.
  weather () {
    const icon = ((((this.brief || {}).weather || {}).hours || [])[0] || {}).icon || "";
    return { "cloudy": "cloudy", "showers": "rain", "rain": "rain", "thunderstorm": "storm", "snow": "snow",
      "sleet": "snow", "hail": "snow", "fog": "fog", "windy": "wind" }[icon] || "clear";
  },

  // How much he moves now: what config asks for, less when the Pi is hot or slow.
  level () {
    const want = this.config.motion;
    if (want === "off" || this.heat === "off") return "off";
    if (want === "calm" || this.heat === "calm" || this.slowUntil > Date.now()) return "calm";
    return "always";
  },

  // MagicMirror makes new canvases when the page content changes.
  canvases () {
    if (!this.cv || !this.cv.isConnected) {
      this.cv = document.querySelector(".KW-stage canvas");
      this.g = this.cv ? this.cv.getContext("2d") : null;
    }
    if (!this.pk || !this.pk.isConnected) {
      this.pk = document.querySelector("canvas.KW-peek");
      this.pg = this.pk ? this.pk.getContext("2d") : null;
    }
    return !!this.g;
  },

  paint () {
    if (!this.canvases()) return;
    this.show.draw(this.g, 580, 430, new Date(), this.weather());
    if (this.pg) this.show.drawPeek(this.pg, 64);
    if (this.show.say !== this.said) {
      this.said = this.show.say;
      const say = document.querySelector(".KW-say");
      if (say) this.bubble(say);
    }
  },

  kick () {
    if (this.raf) return;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
  },

  frame (ts) {
    this.raf = null;
    const level = this.level();
    if (level === "always" || (level === "calm" && ts < this.burstEnd)) {
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    const dt = (ts - this.lastTs) / 1000;
    if (dt < 1 / this.config.fps - 0.004) return;
    this.lastTs = ts;
    const now = new Date();
    this.show.birthday = this.birthdayOn(now);
    this.show.birthdayName = this.bdayName;
    this.show.step(dt, now, this.weather(), level === "always");
    this.paint();
    if (level === "always") this.measure(dt);
  },

  // If the Pi draws less than half of the frames for 30 seconds, he rests.
  measure (dt) {
    const m = this.slow;
    m.frames++; m.time += dt;
    if (m.time < 10) return;
    m.bad = m.frames / m.time < this.config.fps * 0.5 ? m.bad + 1 : 0;
    m.frames = 0; m.time = 0;
    if (m.bad >= 3) {
      m.bad = 0;
      this.slowUntil = Date.now() + this.config.slowRest * 60 * 1000;
      Log.warn("MMM-KevinWall: the frame rate is low; calm for " + this.config.slowRest + " min");
    }
  },

  // Runs each second: starts and stops the motion, and does the calm moves.
  second () {
    const level = this.level(), p = this.show.pose, peek = this.show.peek;
    this.seconds++;
    if (level !== this.now) {
      this.now = level;
      // A still picture has open eyes; a moving one blinks by its own clock.
      p.blink = peek.blink = level === "always" ? null : false;
      if (level === "off") { p.settle("idle", 0, false); peek.settle("idle", 0, false); }
      this.updateDom(0);
      setTimeout(() => this.paint(), 200);
    }
    if (level === "always") return this.kick();
    if (this.seconds % 60 === 0) {
      // The sun moved. In "calm" he also waves one time.
      if (level === "calm") { this.show.asked = null; this.burstEnd = performance.now() + 2600; this.kick(); }
      else this.paint();
    } else if (level === "calm" && this.seconds % 4 === 0 && !this.raf) {
      p.blink = peek.blink = true;
      this.paint();
      setTimeout(() => { p.blink = peek.blink = false; this.paint(); }, 130);
    }
  },

  left (now, real) {
    const left = this.el("div", "KW-left");
    left.appendChild(this.stage(now, real));
    const pad = this.el("div", "KW-pad");
    const wx = (this.brief && this.brief.weather) || {};

    const date = this.el("div", "KW-date", now.toLocaleDateString("en-US",
      { weekday: "long", month: "long", day: "numeric" }));
    const t = wx.today || {};
    if (typeof t.high === "number" || typeof t.low === "number") {
      date.appendChild(this.el("small", "", [t.high, t.low].filter((v) => typeof v === "number")
        .map((v) => v + "°").join(" / ")));
    }
    pad.appendChild(date);

    const hours = (wx.hours || []).slice(0, 5);
    if (hours.length) {
      const card = this.el("div", "KW-card KW-hours");
      hours.forEach((hr) => {
        const s = this.el("span", "", hr.label || "");
        s.appendChild(this.el("b", "", typeof hr.temp === "number" ? hr.temp + "°" : "–"));
        card.appendChild(s);
      });
      pad.appendChild(card);
    }

    const today = this.day(now);
    const mine = real.filter((e) => this.onDay(e, today));
    // What fits under the stage: big rows for today, small rows for later.
    const big = Math.min(mine.length, 3), small = big <= 1 ? 5 : big === 2 ? 3 : 2;
    pad.appendChild(this.el("h3", "", "TODAY"));
    if (!mine.length) pad.appendChild(this.el("div", "KW-card KW-now none", "Nothing planned"));
    mine.slice(0, big).forEach((e, i) => {
      const row = this.el("div", "KW-card KW-now");
      if (!e.allDay && !this.long(e)) {
        const tm = this.el("span", "KW-tm", this.clock(e.start));
        tm.style.background = this.tint(e)[0];
        tm.style.color = this.tint(e)[1];
        row.appendChild(tm);
      }
      row.appendChild(this.el("span", "KW-t", e.title));
      if (i === big - 1 && mine.length > big) row.appendChild(this.el("span", "KW-more", "+" + (mine.length - big) + " more"));
      pad.appendChild(row);
    });

    // One row per later day. A thing of many days is named on its first day.
    const rows = [];
    for (let i = 1; i <= this.config.weeks * 7 + 7 && rows.length < small; i++) {
      const d = this.day(today, i);
      const names = real.filter((e) => this.span(e)[0].getTime() === d.getTime()).map((e) =>
        e.title + (this.long(e) ? " starts" : e.allDay ? "" : " " + this.clock(e.start)));
      if (!names.length) continue;
      rows.push([i < 7 ? d.toLocaleDateString("en-US", { weekday: "short" })
        : d.toLocaleDateString("en-US", { weekday: "short" }) + " " + d.getDate(), names.join(" · ")]);
    }
    if (rows.length) pad.appendChild(this.el("h3", "", "COMING UP"));
    rows.forEach((r) => {
      const row = this.el("div", "KW-card KW-next");
      row.appendChild(this.el("span", "KW-dy", r[0]));
      row.appendChild(this.el("span", "KW-t", r[1]));
      pad.appendChild(row);
    });
    left.appendChild(pad);
    return left;
  },

  // --- the right side: to-do cards and the calendar --------------------------

  lists () {
    const wrap = this.el("div", "KW-lists");
    ((this.brief && this.brief.todos) || []).forEach((list, n) => {
      const card = this.el("div", "KW-card KW-list");
      const color = this.config.colors[list.owner] || this.config.columnColors[n] || "#9aa0a6";
      const who = this.el("div", "KW-who");
      const dot = this.el("span", "KW-dot");
      dot.style.background = color;
      who.appendChild(dot);
      who.appendChild(this.el("span", "", String(list.name || "").toUpperCase()));
      const items = (list.items || []).slice(0, this.config.maxItemsPerList);
      const total = typeof list.total === "number" ? list.total : items.length;
      if (total > items.length) who.appendChild(this.el("span", "KW-more", "+" + (total - items.length) + " more"));
      card.appendChild(who);
      if (!items.length) card.appendChild(this.el("div", "KW-clear", "All clear"));
      items.forEach((it) => {
        const row = this.el("div", "KW-todo");
        const box = this.el("span", "KW-box");
        box.style.borderColor = color;
        row.appendChild(box);
        row.appendChild(this.el("span", "KW-t", typeof it === "string" ? it : it.text));
        if (it && it.due) row.appendChild(this.el("span", "KW-d", it.due));
        card.appendChild(row);
      });
      wrap.appendChild(card);
    });
    return wrap;
  },

  week (first, now, sorted, noSchool) {
    const cfg = this.config, today = this.day(now);
    const week = this.el("div", "KW-week");
    const last = this.day(first, 6);
    const over = [0, 0, 0, 0, 0, 0, 0];

    // Bars first, so each day knows how many did not fit.
    const bars = this.el("div", "KW-bars");
    const taken = [];
    sorted.real.filter((e) => this.span(e)[0] <= last && this.span(e)[1] >= first)
      .map((e) => {
        const s = this.span(e);
        const a = Math.max(0, Math.round((s[0] - first) / 864e5));
        const b = Math.min(6, Math.round((s[1] - first) / 864e5));
        return { e, a, b, whole: e.allDay || this.long(e) };
      })
      .sort((x, y) => (y.b - y.a) - (x.b - x.a) || y.whole - x.whole || x.e.start - y.e.start)
      .forEach((p) => {
        let slot = 0;
        const free = (s) => { for (let c = p.a; c <= p.b; c++) if ((taken[s] || [])[c]) return false; return true; };
        while (!free(slot)) slot++;
        if (slot >= cfg.maxEventLines) { for (let c = p.a; c <= p.b; c++) over[c]++; return; }
        taken[slot] = taken[slot] || [];
        for (let c = p.a; c <= p.b; c++) taken[slot][c] = 1;
        const bar = this.el("div", "KW-ev");
        bar.style.gridColumn = (p.a + 1) + " / span " + (p.b - p.a + 1);
        bar.style.gridRow = String(slot + 1);
        bar.style.background = this.tint(p.e)[0];
        bar.style.color = this.tint(p.e)[1];
        const icon = this.iconFor(p.e.title);
        if (icon) bar.appendChild(this.art("KW-ic", icon));
        if (!p.whole) bar.appendChild(this.el("span", "KW-tm", this.clock(p.e.start)));
        bar.appendChild(this.el("span", "KW-t", p.e.title));
        bars.appendChild(bar);
      });

    for (let c = 0; c < 7; c++) {
      const d = this.day(first, c), isToday = d.getTime() === today.getTime();
      const cell = this.el("div", "KW-cell" + (isToday ? " today" : d < today ? " past" : ""));
      cell.style.gridColumn = String(c + 1);
      const n = this.el("div", "KW-n", (d.getDate() === 1
        ? d.toLocaleDateString("en-US", { month: "short" }) + " " : "") + d.getDate());
      const hol = this.holiday(d);
      if (hol) n.appendChild(this.el("span", "KW-hol", hol[0]));
      if (over[c]) n.appendChild(this.el("span", "KW-more", "+" + over[c]));
      cell.appendChild(n);
      if (isToday) cell.appendChild(this.canvas("KW-peek", 64, 64));
      if (hol) cell.appendChild(this.art("KW-pic", this.PICS[hol[1]]));

      const usual = this.el("div", "KW-usual");
      if (noSchool(d)) {
        if (d.getDay() !== 0 && d.getDay() !== 6) usual.appendChild(this.el("span", "", cfg.noSchoolText));
      } else {
        sorted.usual.filter((u) => this.day(u.start).getTime() === d.getTime())
          .sort((x, y) => x.start - y.start)
          .forEach((u) => {
            const s = this.el("span");
            const dot = this.el("i");
            dot.style.background = u.color;
            s.appendChild(dot);
            s.appendChild(document.createTextNode(u.label + " " + u.hours));
            usual.appendChild(s);
          });
      }
      cell.appendChild(usual);
      week.appendChild(cell);
    }
    week.appendChild(bars);
    return week;
  },

  grid (now, sorted) {
    const cfg = this.config, today = this.day(now);
    const first = this.day(today, -today.getDay());
    const grid = this.el("div", "KW-grid");
    const names = this.el("div", "KW-names");
    for (let c = 0; c < 7; c++) {
      names.appendChild(this.el("div", "", this.day(first, c).toLocaleDateString("en-US", { weekday: "long" })));
    }
    grid.appendChild(names);
    const rule = new RegExp(cfg.noSchool, "i");
    const off = this.events.filter((e) => (e.allDay || this.long(e)) && rule.test(e.title));
    const noSchool = (d) => off.some((e) => this.onDay(e, d));
    for (let w = 0; w < cfg.weeks; w++) grid.appendChild(this.week(this.day(first, w * 7), now, sorted, noSchool));
    return grid;
  },

  getDom () {
    const now = new Date(), today = this.day(now);
    const first = this.day(today, -today.getDay());
    const sorted = this.sort(first, this.day(first, this.config.weeks * 7));
    const root = this.el("div", "KW");
    root.appendChild(this.left(now, sorted.real));
    const right = this.el("div", "KW-right");
    right.appendChild(this.lists());
    right.appendChild(this.grid(now, sorted));
    root.appendChild(right);
    const notes = [];
    if (this.stale) notes.push("offline");
    // Say it on the wall when he moves less than asked, and why.
    if (this.level() !== this.config.motion) {
      notes.push("Kevin rests" + (this.heat && this.temp !== null ? " \u00b7 " + Math.round(this.temp) + "\u00b0C" : ""));
    }
    if (notes.length) root.appendChild(this.el("div", "KW-stale", notes.join(" \u00b7 ")));
    // The canvases are new and empty. Draw on them when they are on the page.
    setTimeout(() => this.paint(), 60);
    return root;
  }
});
