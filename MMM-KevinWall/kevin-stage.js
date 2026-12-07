/* kevin-stage.js
 *
 * Kevin, his hill and his sky, drawn on a canvas with the same rules as the
 * Kevin app (lib/kevin_avatar.dart and lib/stage.dart there):
 *
 *   the sky      follows the clock: a morning, a day, an evening and a night
 *   an act       a short show. The first starts after 20 seconds, the next
 *                8 seconds after the one before.
 *   the weather  clouds, rain, snow, a storm, fog or wind. In the rain Kevin
 *                has an umbrella.
 *   a holiday    has three acts of its own, from 14 days before the holiday
 *                until the end of the holiday.
 *   a birthday   has three acts of its own, on the day only. The module says
 *                when the calendar has one (`stage.birthday`). A birthday
 *                comes before a holiday.
 *
 * Everything is drawn in code: no picture file, no sound. This file knows
 * nothing about MagicMirror; MMM-KevinWall.js gives it a canvas and a clock.
 */
(function (root) {
  "use strict";
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const min = Math.min, max = Math.max, floor = Math.floor;

  const ease = (a, b, k) => a + (b - a) * k;
  const seg = (u, a, b) => min(1, max(0, (u - a) / (b - a)));
  const smooth = (x) => x * x * (3 - 2 * x);
  // A number from 0 to 1 that looks random and is the same each time.
  const noise = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };

  // ---- colours -------------------------------------------------------------

  const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  // "#RRGGBB" with an alpha from 0 to 1.
  const col = (hex, a) => {
    if (a === undefined || a >= 1) return hex;
    const c = rgb(hex);
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + max(0, a).toFixed(3) + ")";
  };
  const mix = (a, b, k) => {
    const x = rgb(a), y = rgb(b);
    return "#" + [0, 1, 2].map((i) => Math.round(ease(x[i], y[i], k)).toString(16).padStart(2, "0")).join("");
  };

  const CORAL = "#FA9F7C", LINE = "#B5573A", CHEEK = "#F4847A", EYE = "#2A1A16";
  const RED = "#E5484D", DEEP_RED = "#A32A2E", GOLD = "#F2B544", TEAL = "#3BA99C";
  const GREEN = "#2E9E5B", DEEP_GREEN = "#1F6E3F", ROCK = "#B9A48F", ROCK_EDGE = "#7D6A58";
  const WHITE = "#FFFFFF", BG = "#FFF6EC", PEACH = "#FFD9C4";

  // ---- drawing helpers -----------------------------------------------------

  const stroke = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(); };
  const circle = (g, x, y, r, c) => { if (r <= 0) return; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 2 * PI); g.fill(); };
  const ring = (g, x, y, r, c, w) => { if (r <= 0) return; g.beginPath(); g.arc(x, y, r, 0, 2 * PI); stroke(g, c, w); };
  const ovalPath = (g, cx, cy, w, h) => { g.beginPath(); g.ellipse(cx, cy, max(0.01, w / 2), max(0.01, h / 2), 0, 0, 2 * PI); };
  const oval = (g, cx, cy, w, h, c) => { ovalPath(g, cx, cy, w, h); g.fillStyle = c; g.fill(); };
  const ovalLine = (g, cx, cy, w, h, c, lw) => { ovalPath(g, cx, cy, w, h); stroke(g, c, lw); };
  const line = (g, x1, y1, x2, y2, c, w) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); stroke(g, c, w); };
  const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const rectLine = (g, x, y, w, h, c, lw) => { g.beginPath(); g.rect(x, y, w, h); stroke(g, c, lw); };
  const rrectPath = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  // A closed shape through the points [x, y, x, y, ...].
  const polyPath = (g, pts, open) => {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    if (!open) g.closePath();
  };
  const poly = (g, pts, c) => { polyPath(g, pts); g.fillStyle = c; g.fill(); };
  // The top half of an oval, as a filled dome or only its line.
  const domePath = (g, cx, cy, w, h, closed) => {
    g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, PI, 2 * PI);
    if (closed) g.closePath();
  };

  // A heart with its middle at (x, y), about s wide.
  const heartPath = (g, x, y, s) => {
    const w = s / 2;
    g.beginPath(); g.moveTo(x, y + w * 0.9);
    g.bezierCurveTo(x - w * 1.9, y - w * 0.3, x - w * 0.9, y - w * 1.5, x, y - w * 0.5);
    g.bezierCurveTo(x + w * 0.9, y - w * 1.5, x + w * 1.9, y - w * 0.3, x, y + w * 0.9);
    g.closePath();
  };
  // A leaf with its middle at (x, y), s long.
  const leafPath = (g, x, y, s) => {
    g.beginPath(); g.moveTo(x, y - s / 2);
    g.quadraticCurveTo(x + s / 2, y, x, y + s / 2);
    g.quadraticCurveTo(x - s / 2, y, x, y - s / 2);
    g.closePath();
  };
  const starPath = (g, x, y, r) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -PI / 2 + i * PI / 5, d = i % 2 === 0 ? r : r * 0.45;
      if (i === 0) g.moveTo(x + cos(a) * d, y + sin(a) * d); else g.lineTo(x + cos(a) * d, y + sin(a) * d);
    }
    g.closePath();
  };
  const fill = (g, c) => { g.fillStyle = c; g.fill(); };

  // ---- Kevin: one moment of him --------------------------------------------

  const MOVES = ["wave", "think", "cheer", "walk", "drum", "hop", "dance", "juggle", "listen", "talk"];
  // These go in the arm that he holds up.
  const RAISES = { pie: 1, sparkler: 1, flag: 1, heart: 1, leaf: 1, clover: 1, umbrella: 1 };

  class Pose {
    constructor () {
      this.t = 0; this.yaw = 0; this.jump = 0; this.look = 0; this.hold = 0;
      this.nap = 0; this.stretch = 0; this.blink = null;
      MOVES.forEach((m) => { this[m] = 0; });
    }

    // The pose at rest in `move`: for a picture that does not move.
    settle (move, turn, raise) {
      this.t = { drum: 0.14, hop: 0.26, dance: 0.31, juggle: 0.2, nap: 0.9, talk: 0.2 }[move] || 0;
      this.yaw = turn;
      MOVES.forEach((m) => { this[m] = move === m ? 1 : 0; });
      this.stretch = move === "stretch" ? 1 : 0;
      this.nap = move === "nap" ? 1 : 0;
      this.hold = raise ? 1 : 0;
      this.jump = 7 * this.nap;
      if (this.hop > 0) this.jump = -30 * abs(sin(this.t * 6));
      this.look = move === "think" ? 0.8 : 0;
      this.walk = 0;
    }

    step (dt, move, turn, since, raise) {
      this.t += dt;
      const k = min(1, dt * 7);
      MOVES.forEach((m) => { this[m] = ease(this[m], move === m ? 1 : 0, k); });
      this.hold = ease(this.hold, raise ? 1 : 0, k);
      // He goes to sleep slowly and wakes up fast.
      this.nap = ease(this.nap, move === "nap" ? 1 : 0, move === "nap" ? k * 0.3 : k);
      // A stretch is slow: the arms go up like a yawn.
      this.stretch = ease(this.stretch, move === "stretch" ? 1 : 0, k * 0.35);
      // While he thinks, his eyes go slowly from side to side.
      this.look = ease(this.look, move === "think" ? sin(this.t * 1.3) : move === "listen" ? 0.5 : 0, k);
      this.yaw = ease(this.yaw, turn, min(1, dt * 5));
      this.jump = -3 * sin(this.t * 2.2) - this.walk * 5 * abs(sin(this.t * 10)) -
        this.hop * 30 * abs(sin(this.t * 6)) + this.nap * 7;
      if (move === "cheer" && since < 1.0) this.jump -= 46 * sin(PI * min(1, since / 0.9));
    }
  }

  /* How he is painted, in this order, so that he reads as one soft body:
   *   1. the outline of the head and the body, as two dark shapes underneath;
   *   2. the arms from back to front, each with its own outline;
   *   3. the colour of the body and the head on top, with no line of their
   *      own. That covers the place where each arm starts;
   *   4. the face;
   *   5. an arm that lies on top of the head (the "think" arm).
   * `o` = { size, shadow, head, hat, hold }. The top left corner is (0, 0). */
  /* The angle of arm k (0 to 7) around him. The half step puts the arms in
   * pairs, left and right of his middle: with a turn of 0 no arm is in front
   * of his body or behind it. The same as KevinPose.armAngle in the app. */
  const armAngle = (k, yaw) => (k + 0.5) * PI / 4 + yaw;
  /* The arm on the other side of his middle: 0 and 7, 1 and 6, 2 and 5, 3 and 4. */
  const mirror = (k) => 7 - k;
  /* Where a raised side arm aims. Only arm 1 (his left) and arm 6 (his
   * right) are raised. They sit 22.5 degrees in front of his side, but a
   * raised arm aims straight out from his side: 90 degrees + turn on the left
   * (k < 4), 270 degrees + turn on the right, so it reaches as far left as
   * right. The same as KevinPose.raisedAngle in the app. */
  const raisedAngle = (k, yaw) => (k < 4 ? PI / 2 : 3 * PI / 2) + yaw;

  function drawKevin (g, p, o) {
    let tip = [0, 0];
    const arm = (k) => {
      const f = armAngle(k, p.yaw), s = sin(f), c = cos(f);
      const rx = 150 + 46 * s, ry = 176 + 5 * c + p.jump;
      let tx = 150 + 108 * s;
      let ty = 238 + 14 * c - 10 * abs(s) + 4 * sin(p.t * 2 + k) + p.jump;
      let cx = 150 + 72 * s, cy = 236 + 10 * c + p.jump;
      // Walk: an arm and its mirror arm step together, and each pair steps
      // opposite to the pair next to it.
      const swing = sin(p.t * 10 + (k < 4 ? k : mirror(k)) * PI);
      ty -= 12 * max(0, swing) * p.walk;
      tx += 8 * swing * p.walk;
      // Drum: the two front arms tap the ground, one after the other.
      if ((k === 0 || k === 7) && p.drum > 0) ty -= 20 * max(0, sin(p.t * 11 + (k === 0 ? 0 : PI))) * p.drum;
      // Hop: the arms are left behind a little when he goes up.
      ty += 0.45 * (p.jump + 3 * sin(p.t * 2.2)) * p.hop * -1;
      // Dance: a wave runs through all eight arms.
      if (p.dance > 0) {
        ty -= 12 * sin(p.t * 6 + k * 0.8) * p.dance;
        tx += 7 * cos(p.t * 6 + k * 0.8) * p.dance;
      }
      const raised = raisedAngle(k, p.yaw), r = sin(raised);
      let up = 0;
      if (k === 1) up = max(p.wave, p.cheer, p.stretch, p.hold);
      if (k === 6) up = max(p.cheer, p.stretch);
      if (up > 0) {
        tx = ease(tx, 150 + 120 * r + 12 * sin(p.t * 9) * p.wave + 10 * sin(p.t * 2.2) * p.stretch, up);
        ty = ease(ty, 92 + p.jump, up);
        cx = ease(cx, 150 + 128 * r, up);
        cy = ease(cy, 200 + p.jump, up);
      }
      // Listen: one arm goes up next to his head, like a hand behind an ear.
      if (k === 1 && p.listen > 0) {
        tx = ease(tx, 150 + 96 * r, p.listen);
        ty = ease(ty, 108 + 3 * sin(p.t * 2.5) + p.jump, p.listen);
        cx = ease(cx, 150 + 138 * r, p.listen);
        cy = ease(cy, 176 + p.jump, p.listen);
      }
      if (k === 6 && p.think > 0) {
        tx = ease(tx, 150 + 62 * r, p.think);
        ty = ease(ty, 58 + 3 * sin(p.t * 3) + p.jump, p.think);
        cx = ease(cx, 150 + 132 * r, p.think);
        cy = ease(cy, 150 + p.jump, p.think);
      }
      // Juggle: the two side arms throw, one after the other.
      if ((k === 1 || k === 6) && p.juggle > 0) {
        const toss = max(0, sin(p.t * 7 + (k === 1 ? 0 : PI)));
        tx = ease(tx, 150 + 112 * r, p.juggle);
        ty = ease(ty, 170 - 24 * toss + p.jump, p.juggle);
        cx = ease(cx, 150 + 126 * r, p.juggle);
        cy = ease(cy, 216 + p.jump, p.juggle);
      }
      if (k === 1) tip = [tx, ty];
      return {
        // The side arms are sorted by the angle they aim at, so a raised arm
        // behind his side is drawn behind.
        depth: (k === 1 || k === 6) ? cos(raised) : c, onTop: k === 6 && p.think > 0.5 && cos(raised) > -0.3,
        d: [rx, ry, cx, cy, tx, ty],
        patch: [rx + (150 - rx) * 0.16, ry + (186 + p.jump - ry) * 0.16]
      };
    };
    const drawArm = (a) => {
      g.beginPath(); g.moveTo(a.d[0], a.d[1]); g.quadraticCurveTo(a.d[2], a.d[3], a.d[4], a.d[5]);
      stroke(g, LINE, 38); stroke(g, CORAL, 29);
    };
    // A part of the face. It slides sideways with the turn and is hidden at the back.
    const part = (angle, y, rx, ry, c) => {
      const f = p.yaw + angle, k = cos(f);
      if (k <= 0.05) return;
      oval(g, 150 + 74 * sin(f), y + p.jump, 2 * rx * k, 2 * ry, c);
    };

    g.save();
    if (o.head) {
      g.beginPath(); g.rect(0, 0, o.size, o.size); g.clip();
      g.scale(o.size / 176, o.size / 176);
      g.translate(-62, -34);
    } else {
      g.scale(o.size / 300, o.size / 300);
    }
    if (o.shadow && !o.head) oval(g, 150, 272, 2 * (92 + p.jump * 0.5), 22, col(LINE, 0.16));
    const tilt = 7 * p.think + 6 * p.listen + 2 * p.talk * sin(p.t * 3) + 3 * p.walk * sin(p.t * 10) -
      4 * p.wave + 2.5 * p.drum * sin(p.t * 11) + 8 * p.dance * sin(p.t * 6) + 3 * p.stretch * sin(p.t * 2.2);
    g.save();
    g.translate(150, 210); g.rotate(tilt * PI / 180); g.translate(-150, -210);

    const hy = 120 + p.jump, by = 186 + p.jump;
    const arms = [];
    for (let k = 0; k < 8; k++) arms.push(arm(k));
    arms.sort((a, b) => a.depth - b.depth);

    circle(g, 150, hy, 80.5, LINE);
    oval(g, 150, by, 153, 75, LINE);
    arms.filter((a) => !a.onTop).forEach(drawArm);
    oval(g, 150, by, 144, 66, CORAL);
    circle(g, 150, hy, 76, CORAL);

    // In a stretch his eyes are closed, like in a yawn.
    const blink = p.blink !== null ? p.blink
      : ((p.t % 3.6) < 0.12 && p.t > 0) || p.stretch > 0.6 || p.nap > 0.5;
    const eyeY = 128 - 5 * p.think;
    part(-0.62, 150, 15, 9, CHEEK);
    part(0.62, 150, 15, 9, CHEEK);
    const glance = 0.12 * p.look;
    part(-0.36 + glance, eyeY, 10, blink ? 1 : 11, EYE);
    part(0.36 + glance, eyeY, 10, blink ? 1 : 11, EYE);
    if (!blink) {
      part(-0.40 + glance, eyeY - 4, 3, 3, WHITE);
      part(0.32 + glance, eyeY - 4, 3, 3, WHITE);
    }
    const face = cos(p.yaw);
    if (face > 0.05) {
      const mx = 150 + 74 * sin(p.yaw), my = 150 + p.jump, w = 11 * face;
      g.beginPath(); g.moveTo(mx - w, my);
      g.quadraticCurveTo(mx, my + 11 + 4 * p.cheer + 4 * p.stretch, mx + w, my);
      stroke(g, col(LINE, 1 - 0.8 * p.talk), 3.5);
      // Talk: his mouth opens and closes, not always the same amount.
      if (p.talk > 0.05) {
        oval(g, mx, my + 6, 1.7 * w, (3 + 13 * abs(sin(p.t * 9)) * (0.6 + 0.4 * sin(p.t * 4.3))) * p.talk, EYE);
      }
    }
    arms.filter((a) => a.onTop).forEach((a) => { drawArm(a); circle(g, a.patch[0], a.patch[1], 20, CORAL); });
    if (!o.head) {
      if (o.hold === "bigHeart") {
        heartPath(g, 150, 204 + p.jump, 84 * (1 + 0.06 * sin(p.t * 5)));
        fill(g, RED); stroke(g, DEEP_RED, 4);
      }
      if (p.hold > 0.6) held(g, p, o.hold, tip);
      if (p.juggle > 0.3) balls(g, p, o.hold === "coins");
      if (o.hat === "sheet") sheet(g, p);
    }
    if (o.hat !== "sheet") hat(g, o.hat, p.jump);
    g.restore();
    if (p.nap > 0.5 && !o.head) zzz(g, p);

    // Three thought dots next to his head. They light up one by one.
    if (p.think > 0.3 && !o.head) {
      [[236, 70, 5], [252, 50, 7], [272, 26, 10]].forEach((d, i) => {
        const lit = (floor(p.t * 1.6) % 4) > i || p.t === 0;
        circle(g, d[0], d[1] + p.jump, d[2], col(LINE, (lit ? 0.55 : 0.16) * p.think));
      });
    }
    g.restore();
  }

  function hat (g, kind, j) {
    if (kind === "party") {
      g.save(); g.translate(150, 52 + j); g.rotate(-0.2);
      const cone = [-34, 0, 34, 0, 0, -74];
      poly(g, cone, TEAL);
      g.save(); polyPath(g, cone); g.clip();
      for (let y = -60; y < 0; y += 24) rect(g, -40, y, 80, 10, GOLD);
      g.restore();
      polyPath(g, cone); stroke(g, "#237066", 4);
      circle(g, 0, -76, 9, "#F0603F");
      g.restore();
    } else if (kind === "green") {
      rrectPath(g, 112, -10 + j, 76, 64, 8); fill(g, GREEN); stroke(g, DEEP_GREEN, 4);
      rect(g, 114, 32 + j, 72, 14, DEEP_GREEN);
      rectLine(g, 141, 31 + j, 18, 16, "#E8B923", 4);
      oval(g, 150, 54 + j, 128, 20, GREEN); ovalLine(g, 150, 54 + j, 128, 20, DEEP_GREEN, 4);
    } else if (kind === "witch") {
      const dark = "#3B2A55", deep = "#241836";
      const cone = () => {
        g.beginPath(); g.moveTo(104, 54 + j);
        g.quadraticCurveTo(140, 10 + j, 178, -44 + j);
        g.quadraticCurveTo(176, 16 + j, 196, 54 + j);
        g.closePath();
      };
      cone(); fill(g, dark);
      g.save(); cone(); g.clip(); rect(g, 100, 34 + j, 100, 11, "#F08A24"); g.restore();
      cone(); stroke(g, deep, 4);
      oval(g, 150, 56 + j, 156, 22, dark); ovalLine(g, 150, 56 + j, 156, 22, deep, 4);
    } else if (kind === "santa") {
      const fur = "#FFFBF5", furEdge = "#CFC3B6";
      g.beginPath(); g.moveTo(92, 62 + j);
      g.bezierCurveTo(98, -14 + j, 176, -28 + j, 232, 44 + j);
      g.quadraticCurveTo(196, 22 + j, 208, 62 + j);
      g.closePath(); fill(g, "#D7263D"); stroke(g, "#8E1525", 4);
      rrectPath(g, 84, 52 + j, 132, 22, 11); fill(g, fur); stroke(g, furEdge, 3);
      circle(g, 232, 46 + j, 13, fur); ring(g, 232, 46 + j, 13, furEdge, 3);
    }
  }

  // A white sheet with two holes: Kevin is a ghost.
  function sheet (g, p) {
    const j = p.jump, sway = 4 * sin(p.t * 3);
    g.beginPath(); g.moveTo(62, 124 + j);
    g.arc(150, 124 + j, 88, PI, 2 * PI);
    g.lineTo(246 + sway, 262);
    g.quadraticCurveTo(224, 244, 202 + sway, 264);
    g.quadraticCurveTo(176, 244, 150 + sway, 264);
    g.quadraticCurveTo(124, 244, 98 + sway, 264);
    g.quadraticCurveTo(76, 244, 54 + sway, 262);
    g.closePath(); fill(g, "#FDFBF7"); stroke(g, "#B9B0A6", 4);
    oval(g, 124, 124 + j, 20, 28, EYE); oval(g, 176, 124 + j, 20, 28, EYE);
    oval(g, 150, 162 + j, 14, 18, EYE);
  }

  // The thing in the arm that he holds up. It is drawn at the end of the arm.
  function held (g, p, hold, at) {
    const x = at[0], y = at[1];
    if (hold === "pie") {
      const cy = y - 16;
      [-11, 11].forEach((dx) => {
        g.beginPath(); g.moveTo(x + dx, cy - 26);
        g.quadraticCurveTo(x + dx + 9 * sin(p.t * 3 + dx), cy - 38, x + dx, cy - 50);
        stroke(g, col(LINE, 0.35), 3);
      });
      domePath(g, x, cy, 64, 44, true); fill(g, "#C9692C");
      domePath(g, x, cy, 64, 44, false); stroke(g, "#8A4318", 3);
      rrectPath(g, x - 38, cy + 3 - 6.5, 76, 13, 6); fill(g, "#E8C08A"); stroke(g, "#8A4318", 3);
    } else if (hold === "sparkler") {
      const ex = x + 8, ey = y - 58;
      line(g, x, y, ex, ey, "#8A8078", 3);
      const frame = floor(p.t * 14);
      for (let i = 0; i < 12; i++) {
        const a = i * PI / 6 + noise(i, frame), far = 9 + 17 * noise(frame, i);
        line(g, ex + cos(a) * 5, ey + sin(a) * 5, ex + cos(a) * far, ey + sin(a) * far, GOLD, 2.5);
      }
      circle(g, ex, ey, 5, "#FFF3C4");
    } else if (hold === "flag") {
      const ty = y - 86, cx = x + 2;
      line(g, x, y, x, ty, LINE, 4);
      rect(g, cx, ty, 55, 35, WHITE);
      for (let i = 0; i < 5; i += 2) rect(g, cx, ty + i * 7, 55, 7, "#D7263D");
      rect(g, cx, ty, 24, 21, "#1B4F9C");
      rectLine(g, cx, ty, 55, 35, LINE, 2);
    } else if (hold === "heart") {
      heartPath(g, x, y - 22, 36); fill(g, RED); stroke(g, DEEP_RED, 3);
    } else if (hold === "leaf") {
      leafPath(g, x, y - 24, 40); fill(g, "#E0862F"); stroke(g, "#9A5B2E", 3);
    } else if (hold === "clover") {
      line(g, x, y, x, y - 34, DEEP_GREEN, 3.5);
      [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach((d) => circle(g, x + d[0], y - 34 + d[1], 10, GREEN));
    } else if (hold === "umbrella") {
      const deep = "#237066";
      // The top stays over his head when he turns.
      const tx = 150 + (x - 150) * 0.2, ty = 48 + p.jump;
      line(g, x, y, tx, ty, LINE, 5);
      domePath(g, tx, ty, 212, 124, true); fill(g, TEAL);
      [-54, 0, 54].forEach((dx) => line(g, tx, ty - 62, tx + dx, ty, deep, 2.5));
      domePath(g, tx, ty, 212, 124, true); stroke(g, deep, 4);
      circle(g, tx, ty - 64, 5, deep);
    }
  }

  function balls (g, p, gold) {
    const colors = ["#F0603F", TEAL, GOLD];
    for (let i = 0; i < 3; i++) {
      const beat = (p.t * 0.8 + i / 3) % 2;
      const back = beat >= 1, q = back ? beat - 1 : beat;
      const x = 150 + 105 * cos(PI * q) * (back ? -1 : 1);
      const y = 162 - (back ? 122 : 140) * sin(PI * q) + p.jump;
      circle(g, x, y, 11, col(gold ? "#E8B923" : colors[i], p.juggle));
      if (gold) ring(g, x, y, 11, col("#A67C00", p.juggle), 3);
    }
  }

  // Three small "z" next to his head. They go up one after the other.
  function zzz (g, p) {
    [[232, 84, 7], [250, 58, 9], [272, 28, 12]].forEach((spot, i) => {
      const beat = (((p.t * 0.6 - i * 0.25) % 1) + 1) % 1;
      const alpha = p.t === 0 ? 0.6 : sin(PI * beat) * 0.7;
      const x = spot[0], y = spot[1] + p.jump - 6 * beat, s = spot[2];
      polyPath(g, [x - s, y - s, x + s, y - s, x - s, y + s, x + s, y + s], true);
      stroke(g, col(LINE, alpha * p.nap), 3.5);
    });
  }

  // ---- holidays ------------------------------------------------------------

  const HOLIDAYS = ["newYear", "valentine", "stPatrick", "easter", "july4", "halloween", "thanksgiving", "christmas"];

  // Easter Sunday of `year` (the rule for the calendar that we use).
  function easter (year) {
    const a = year % 19, b = floor(year / 100), c = year % 100;
    const d = floor(b / 4), e = b % 4, f = floor((b + 8) / 25), gg = floor((b - f + 1) / 3);
    const h = (19 * a + b - d - gg + 15) % 30;
    const i = floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = floor((a + 11 * h + 22 * l) / 451);
    return new Date(year, floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
  }

  function holidayDate (h, year) {
    switch (h) {
      case "newYear": return new Date(year, 0, 1);
      case "valentine": return new Date(year, 1, 14);
      case "stPatrick": return new Date(year, 2, 17);
      case "easter": return easter(year);
      case "july4": return new Date(year, 6, 4);
      case "halloween": return new Date(year, 9, 31);
      // The fourth Thursday of November.
      case "thanksgiving": return new Date(year, 10, 22 + (4 - new Date(year, 10, 22).getDay() + 7) % 7);
      default: return new Date(year, 11, 25);
    }
  }

  // The holiday that shows on this day, or null. A holiday shows from 14 days
  // before it until its own day. If two show, the one that comes first wins.
  function holidayOn (now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let best = null, bestDays = 15;
    HOLIDAYS.forEach((h) => {
      [now.getFullYear(), now.getFullYear() + 1].forEach((year) => {
        // Rounded: a day with a clock change is not 24 hours long.
        const days = Math.round((holidayDate(h, year) - today) / 864e5);
        if (days >= 0 && days <= 14 && days < bestDays) { best = h; bestDays = days; }
      });
    });
    return best;
  }

  // ---- the sky -------------------------------------------------------------

  // `weather` is one of: clear, cloudy, rain, snow, storm, fog, wind (or null).
  function skyAt (now, weather) {
    const hour = now.getHours() + now.getMinutes() / 60;
    const kind = hour < 5 || hour >= 20 ? "night" : hour < 8 ? "morning" : hour < 17 ? "day" : "evening";
    let pair = { morning: ["#FDEBD8", "#FFE3A8"], day: [BG, BG], evening: ["#F6C9D4", "#FFEFC4"], night: ["#2E3360", "#6B5B8C"] }[kind];
    let top = pair[0], bottom = pair[1];
    // Bad weather makes the sky grey.
    const grey = { cloudy: ["#DDE1E7", 0.6], fog: ["#DDE1E7", 0.6], snow: ["#DDE1E7", 0.6], rain: ["#B9C1CC", 0.75], storm: ["#8E96A6", 0.85] }[weather];
    if (grey) {
      const to = kind === "night" ? mix(grey[0], "#1E2238", 0.75) : grey[0];
      top = mix(top, to, grey[1]);
      bottom = mix(bottom, to, grey[1] * 0.85);
    }
    return { kind, top, bottom, hour, dark: kind === "night" };
  }

  // ---- acts ----------------------------------------------------------------

  // name: [seconds, { holiday, day, night, dry, weather }]
  // day / night: only when the sun is up / only at night. dry: not when rain
  // or snow comes down. weather: only in this weather (a storm counts as rain).
  const ACTS = {
    stroll: [9, {}], nap: [11, {}], juggle: [8, { dry: 1 }], peek: [10, {}], spin: [8, {}],
    bird: [8, { day: 1, dry: 1 }], butterfly: [9, { day: 1, dry: 1 }], shootingStar: [6, { night: 1, dry: 1 }],
    splash: [10, { weather: "rain" }], snowman: [12, { weather: "snow" }],
    newYearFireworks: [9, { holiday: "newYear" }], newYearConfetti: [8, { holiday: "newYear" }], newYearCount: [9, { holiday: "newYear" }],
    valentineHearts: [8, { holiday: "valentine" }], valentineHug: [7, { holiday: "valentine" }], valentineKiss: [6, { holiday: "valentine" }],
    cloverFind: [10, { holiday: "stPatrick" }], rainbow: [9, { holiday: "stPatrick" }], goldCoins: [8, { holiday: "stPatrick" }],
    easterStone: [11, { holiday: "easter" }], easterRisen: [10, { holiday: "easter" }], easterEggs: [12, { holiday: "easter" }],
    julyFireworks: [9, { holiday: "july4" }], sparkler: [8, { holiday: "july4" }], march: [9, { holiday: "july4" }],
    ghost: [9, { holiday: "halloween" }], pumpkin: [8, { holiday: "halloween" }], bat: [8, { holiday: "halloween" }],
    pie: [11, { holiday: "thanksgiving" }], leaves: [9, { holiday: "thanksgiving" }], turkey: [12, { holiday: "thanksgiving" }],
    snow: [10, { holiday: "christmas" }], tree: [11, { holiday: "christmas" }], present: [9, { holiday: "christmas" }],
    // "birthday" is not a date in HOLIDAYS: the calendar says when it is.
    birthdayCake: [11, { holiday: "birthday" }], birthdayBalloons: [9, { holiday: "birthday" }], birthdayConfetti: [8, { holiday: "birthday" }]
  };

  // True when the act is for this day: a normal act or an act of `holiday`.
  function inSeason (a, holiday) {
    if (!a.holiday) return true;
    return a.holiday === holiday;
  }

  // The acts that can show now.
  function actsFor (holiday, sky, weather) {
    const now = weather === "storm" ? "rain" : weather;
    const falls = now === "rain" || now === "snow";
    return Object.keys(ACTS).filter((name) => {
      const a = ACTS[name][1];
      return inSeason(a, holiday) && (!a.weather || a.weather === now) &&
        !(a.dry && falls) && !(a.day && sky === "night") && !(a.night && sky !== "night");
    });
  }

  // The next act. In a holiday, more than half of the acts are holiday acts.
  // The same act does not show two times in a row.
  function pickAct (random, holiday, sky, last, weather) {
    let pool = actsFor(holiday, sky, weather).filter((a) => a !== last);
    if (holiday) {
      const special = random() < 0.6;
      const part = pool.filter((a) => !!ACTS[a][1].holiday === special);
      if (part.length) pool = part;
    }
    return pool[floor(random() * pool.length)];
  }

  // He steps to the side at the start of an act and back at its end.
  const aside = (u) => smooth(seg(u, 0, 0.12)) * (1 - smooth(seg(u, 0.9, 1)));
  // A cheer plays one time, so a long party asks for it again and again.
  const cheers = (t) => (((t % 2) + 2) % 2 < 1.3 ? "cheer" : "idle");
  // Where a thing that crosses the sky is, from 0 (left) to 1 (right).
  const crossing = (a, u) => (a === "bird" ? seg(u, 0.05, 0.8) : a === "butterfly" ? seg(u, 0, 0.9)
    : a === "bat" ? seg(u, 0.05, 0.9) : a === "turkey" ? seg(u, 0, 0.6) : 0.5);

  // What Kevin does `u` (0 to 1) into act `a`; `t` is the same in seconds.
  // { dx, move, turn, hat, hold, say, gone }: dx is how far he is from the
  // middle, as a part of the width.
  function showFor (a, u, t) {
    const right = 0.9, left = -0.9;
    const follow = (crossing(a, u) - 0.5) * 1.6;
    const S = (o) => Object.assign({ dx: 0, move: "idle", turn: 0, hat: "none", hold: "none", say: null, gone: false }, o);
    switch (a) {
      case "stroll":
        if (u < 0.25) return S({ dx: -0.3 * seg(u, 0, 0.25), move: "walk", turn: left });
        if (u < 0.75) return S({ dx: -0.3 + 0.6 * seg(u, 0.25, 0.75), move: "walk", turn: right });
        return S({ dx: 0.3 - 0.3 * seg(u, 0.75, 1), move: "walk", turn: left });
      case "nap": return S({ move: u < 0.9 ? "nap" : "stretch" });
      case "juggle": return S({ move: u < 0.88 ? "juggle" : "cheer" });
      case "peek":
        if (u < 0.3) return S({ dx: 0.9 * smooth(seg(u, 0, 0.3)), move: "walk", turn: right });
        if (u < 0.4) return S({ dx: -0.9, gone: true });
        if (u < 0.5) return S({ dx: -0.9 + 0.36 * smooth(seg(u, 0.4, 0.5)), move: "walk", turn: 0.5 });
        if (u < 0.72) return S({ dx: -0.54, move: "wave", turn: 0.5 });
        return S({ dx: -0.54 * (1 - smooth(seg(u, 0.72, 1))), move: "walk", turn: right });
      case "spin":
        if (u < 0.4) return S({ move: "stretch" });
        return S({ move: u < 0.75 ? "idle" : "cheer", turn: 2 * PI * smooth(seg(u, 0.4, 0.75)) });
      case "bird": return S({ turn: follow, move: u > 0.8 ? "wave" : "idle" });
      case "butterfly": return S({ turn: follow, move: u > 0.4 && u < 0.6 ? "hop" : "idle" });
      case "shootingStar":
        return S({ turn: 0.5 * seg(u, 0.1, 0.3) * (1 - seg(u, 0.8, 1)), move: u > 0.6 ? "cheer" : "idle" });
      case "splash":
        // He goes to the puddle, jumps in it, and comes back.
        if (u < 0.25) return S({ dx: 0.2 * smooth(seg(u, 0, 0.25)), move: "walk", turn: right });
        if (u < 0.8) return S({ dx: 0.2, move: "hop" });
        return S({ dx: 0.2 * (1 - smooth(seg(u, 0.8, 1))), move: "walk", turn: left });
      case "snowman":
        return S({ dx: -0.12 * aside(u), turn: 0.7 * aside(u),
          move: u > 0.15 && u < 0.75 ? "drum" : u >= 0.78 && u < 0.92 ? "cheer" : "idle" });
      case "newYearFireworks": case "julyFireworks":
        return S({ move: u > 0.2 ? cheers(t) : "idle", hat: a === "newYearFireworks" ? "party" : "none" });
      case "newYearConfetti": return S({ move: cheers(t), hat: "party" });
      case "newYearCount":
        return S({ hat: "party", move: u < 0.6 ? "drum" : cheers(t),
          say: u < 0.2 ? "3..." : u < 0.4 ? "2..." : u < 0.6 ? "1..." : "Happy New Year!" });
      case "valentineHearts": return S({ move: "dance" });
      case "valentineHug": return S({ hold: u > 0.1 && u < 0.92 ? "bigHeart" : "none" });
      case "valentineKiss": return S({ move: u > 0.1 && u < 0.5 ? "wave" : "idle" });
      case "cloverFind":
        return S({ hat: "green",
          dx: u < 0.85 ? 0.22 * smooth(seg(u, 0.05, 0.4)) : 0.22 * (1 - smooth(seg(u, 0.85, 1))),
          turn: u < 0.4 ? right : u < 0.85 ? 0 : left,
          move: u < 0.4 || u >= 0.85 ? "walk" : u > 0.55 ? "hop" : "idle",
          hold: u >= 0.45 ? "clover" : "none" });
      case "rainbow": return S({ hat: "green", turn: -0.6 + 1.2 * seg(u, 0, 0.5), move: u > 0.55 ? cheers(t) : "idle" });
      case "goldCoins": return S({ hat: "green", hold: "coins", move: u < 0.88 ? "juggle" : "cheer" });
      case "easterStone":
        // He sees the stone move, runs away from it, and comes back to look.
        if (u < 0.15) return S({ turn: -0.6 * seg(u, 0, 0.1) });
        if (u < 0.45) return S({ dx: 0.9 * seg(u, 0.15, 0.45), move: "walk", turn: right });
        if (u < 0.62) return S({ dx: 0.9, gone: true });
        if (u < 0.82) return S({ dx: 0.9 * (1 - smooth(seg(u, 0.62, 0.82))), move: "walk", turn: left });
        return S({ move: "cheer", turn: -0.5 });
      case "easterRisen":
        return S({ turn: -0.5 * (1 - seg(u, 0.3, 0.45)), move: u > 0.4 ? cheers(t) : "idle", say: u > 0.4 ? "He is risen!" : null });
      case "easterEggs":
        if (u < 0.25) return S({ dx: -0.24 * smooth(seg(u, 0, 0.25)), move: "walk", turn: left });
        if (u < 0.32) return S({ dx: -0.24, move: "hop" });
        if (u < 0.68) return S({ dx: -0.24 + 0.48 * smooth(seg(u, 0.32, 0.68)), move: "walk", turn: right });
        if (u < 0.85) return S({ dx: 0.24, move: cheers(t - 0.68 * 12) });
        return S({ dx: 0.24 * (1 - smooth(seg(u, 0.85, 1))), move: "walk", turn: left });
      case "sparkler": return S({ hold: u < 0.92 ? "sparkler" : "none", turn: 0.4 * sin(t * 1.5) });
      case "march":
        return S({ dx: 0.24 * sin(2 * PI * u), turn: cos(2 * PI * u) > 0 ? 0.7 : -0.7, move: "drum", hold: "flag" });
      case "ghost": {
        const on = u > 0.12 && u < 0.8;
        return S({ hat: on ? "sheet" : "none", move: on ? "dance" : u >= 0.8 ? "cheer" : "idle",
          say: u > 0.2 && u < 0.6 ? "Boo!" : null });
      }
      case "pumpkin":
        return S({ dx: -0.12 * aside(u), turn: 0.6 * aside(u), move: u > 0.45 && u < 0.62 ? "hop" : "idle" });
      case "bat": return S({ hat: "witch", turn: follow });
      case "pie":
        if (u < 0.2) return S({ dx: -0.9 * smooth(seg(u, 0, 0.2)), move: "walk", turn: left });
        if (u < 0.3) return S({ dx: -0.9, gone: true });
        if (u < 0.6) return S({ dx: -0.9 * (1 - smooth(seg(u, 0.3, 0.6))), move: "walk", turn: right, hold: "pie" });
        return S({ hold: u < 0.94 ? "pie" : "none", say: "Mmm, pie!" });
      case "leaves":
        return S({ move: u > 0.3 && u < 0.6 ? "hop" : u >= 0.65 ? cheers(t - 0.65 * 9) : "idle",
          hold: u > 0.6 && u < 0.94 ? "leaf" : "none" });
      case "turkey":
        // The turkey goes by. He looks at it, goes after it, and comes back.
        if (u < 0.34) return S({ turn: min(0.9, max(-0.9, follow)) });
        if (u < 0.62) return S({ dx: 0.9 * seg(u, 0.34, 0.62), move: "walk", turn: right });
        if (u < 0.72) return S({ dx: 0.9, gone: true });
        return S({ dx: 0.9 * (1 - smooth(seg(u, 0.72, 1))), move: "walk", turn: left });
      case "snow":
        return S({ move: u > 0.3 && u < 0.7 ? "hop" : u >= 0.75 ? "cheer" : "idle" });
      case "tree":
        return S({ dx: -0.12 * aside(u), turn: 0.7 * aside(u),
          move: u > 0.2 && u < 0.8 ? "dance" : u >= 0.8 && u < 0.95 ? "cheer" : "idle" });
      case "present":
        return S({ hat: "santa", dx: -0.12 * aside(u), turn: 0.6 * aside(u),
          move: u > 0.15 && u < 0.55 ? "drum" : u >= 0.58 ? cheers(t - 0.58 * 9) : "idle" });
      case "birthdayCake":
        // He sings to the cake, blows the candles out, and cheers.
        return S({ hat: "party", dx: -0.12 * aside(u), turn: 0.6 * aside(u),
          move: u > 0.12 && u < 0.5 ? "dance" : u >= 0.5 && u < 0.6 ? "hop" : u >= 0.62 ? cheers(t - 0.62 * 11) : "idle",
          say: u > 0.62 && u < 0.94 ? "Happy birthday!" : null });
      case "birthdayBalloons": return S({ hat: "party", move: "dance" });
      case "birthdayConfetti":
        return S({ hat: "party", move: cheers(t), say: u > 0.15 && u < 0.9 ? "Happy birthday!" : null });
      default: return S({});
    }
  }

  // ---- the scene: sky, ground and front ------------------------------------

  // The top of the hill at x.
  const hillY = (x, W, H) => {
    const d = min(1, max(-1, (x - W / 2) / (W / 2 + 50)));
    return H + 109 - 221 * Math.sqrt(1 - d * d);
  };
  // Where a thing on the hill stands at x.
  const groundY = (x, W, H) => min(hillY(x, W, H) + 42, H - 12);
  // How many small things (stars, drops, flakes) a sky of this width gets.
  const many = (base, W) => Math.round(base * max(1, W / 390));
  // Where the sun or the moon is, `part` (0 to 1) into its time. It goes up
  // on the left and comes down on the right. Kevin and his words fill the
  // middle, so it does not go there.
  const inSky = (part, w, low, rise) =>
    [w * (part < 0.5 ? 0.08 + 0.24 * part : 0.68 + 0.24 * part), low - rise * sin(PI * part)];

  // `s` = { sky, clock, act, u, t, weather, dry, kevinX }
  function Scene (g, W, H, s) {
    const act = s.act, u = s.u, t = s.t, clock = s.clock, sky = s.sky, weather = s.weather;
    const grey = { cloudy: 1, rain: 1, storm: 1, snow: 1, fog: 1 }[weather] === 1;

    const cloud = (x, y, scale, c) => {
      g.fillStyle = c;
      rrectPath(g, x - 35 * scale, y + 6 * scale - 9 * scale, 70 * scale, 18 * scale, 9 * scale); g.fill();
      g.beginPath(); g.arc(x - 12 * scale, y, 13 * scale, 0, 2 * PI); g.fill();
      g.beginPath(); g.arc(x + 10 * scale, y - 4 * scale, 16 * scale, 0, 2 * PI); g.fill();
    };

    const fireworks = (colors, from) => {
      [0.16, 0.84, 0.3, 0.72, 0.12, 0.88].forEach((spot, i) => {
        const start = from + (1 - from) * (0.04 + 0.15 * i);
        const p = seg(u, start, start + 0.22);
        if (p <= 0 || p >= 1) return;
        const x = W * spot, y = 118 + 36 * noise(i, 9), c = colors[i % colors.length];
        const r = 46 * (1 - (1 - p) * (1 - p));
        for (let k = 0; k < 14; k++) {
          const a = k * PI / 7;
          line(g, x + cos(a) * r * 0.55, y + sin(a) * r * 0.55, x + cos(a) * r, y + sin(a) * r, col(c, 1 - p), 3.5);
        }
        circle(g, x, y, 5 * (1 - p), col(c, 1 - p));
      });
    };

    const snowfall = (time, alpha) => {
      const c = col(sky.dark ? WHITE : "#BCD6EC", alpha);
      for (let i = 0; i < many(44, W); i++) {
        const y = (time * (26 + 30 * noise(i, 2)) + H * noise(i, 3)) % (H + 20) - 10;
        circle(g, W * noise(i, 1) + 9 * sin(time * 1.4 + i), y, 2.2 + 2.4 * noise(i, 4), c);
      }
    };

    this.sky = () => {
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, sky.top); grad.addColorStop(0.2, sky.top);
      grad.addColorStop(0.72, sky.bottom); grad.addColorStop(1, sky.bottom);
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      // Behind clouds the sun and the moon are weak, and there are no stars.
      const dim = !grey ? 1 : weather === "cloudy" || weather === "fog" ? 0.45 : 0;
      if (sky.dark) {
        for (let i = 0; i < (grey ? 0 : many(16, W)); i++) {
          const glow = 0.45 + 0.4 * sin(clock * (0.6 + noise(i, 3)) + i);
          circle(g, W * noise(i, 1), 92 + 100 * noise(i, 2), 1.2 + 1.4 * noise(i, 4), col(WHITE, glow));
        }
        const at = inSky(((sky.hour + 4) % 24) / 9, W, 150, 38);
        circle(g, at[0], at[1], 17, col("#FFF4D6", dim));
        circle(g, at[0] + 7, at[1] - 5, 14, sky.top);
      } else {
        // The sun: low in the morning and the evening, high at noon. In the
        // act with the sunrise there is only that sun.
        if (act !== "easterRisen") {
          const at = inSky((sky.hour - 5) / 15, W, 176, 66);
          circle(g, at[0], at[1], 30, col("#FFD27A", 0.28 * dim));
          circle(g, at[0], at[1], 19, col("#FFC857", dim));
        }
        for (let i = 0; i < (grey ? 0 : many(2, W)); i++) {
          const x = (clock * (5 + 3 * (i % 3)) + (W + 120) * noise(i, 6)) % (W + 120) - 60;
          cloud(x, 112 + 30 * (i % 2), 0.8 + 0.3 * (i % 2), col(WHITE, 0.85));
        }
      }
      if (grey) {
        let c = weather === "rain" ? "#9EA8B6" : weather === "storm" ? "#6E7686" : "#F4F6F9";
        if (sky.dark) c = mix(c, "#15182A", 0.55);
        for (let i = 0; i < many(6, W); i++) {
          const x = (clock * (4 + 2 * i) + (W + 160) * noise(i, 7)) % (W + 160) - 80;
          cloud(x, 100 + 15 * (i % 3), 1.0 + 0.5 * noise(i, 8), col(c, 0.95));
        }
        // A storm: now and then there is a flash.
        if (weather === "storm" && clock % 6 < 0.2 && clock > 1) {
          rect(g, 0, 0, W, H, col(WHITE, 0.22));
          const x = W * (0.15 + 0.7 * noise(floor(clock / 6), 5));
          polyPath(g, [x, 104, x - 12, 138, x + 4, 138, x - 10, 176], true);
          stroke(g, "#FFF3B0", 4.5);
        }
      }
      if (!act) return;
      if (act === "shootingStar") {
        const p = seg(u, 0.1, 0.45);
        if (p > 0 && p < 1) {
          const x = W * (0.1 + 0.8 * p), y = 96 + 60 * p;
          line(g, x - 46, y - 34, x, y, col(WHITE, 0.7), 2.5);
          circle(g, x, y, 3.5, WHITE);
        }
      } else if (act === "newYearFireworks" || act === "newYearCount") {
        if (act === "newYearFireworks" || u >= 0.6) {
          fireworks([GOLD, "#F0603F", TEAL, "#9B6BD3"], act === "newYearCount" ? 0.6 : 0);
        }
      } else if (act === "julyFireworks") {
        fireworks(["#D7263D", "#1B4F9C", "#6FA8E8"], 0);
      } else if (act === "rainbow") {
        const grow = smooth(seg(u, 0, 0.5)), fade = 1 - seg(u, 0.9, 1);
        if (grow > 0) {
          ["#E5484D", "#F08A24", "#F2C94C", "#2E9E5B", "#3B82C4", "#8E5BB5"].forEach((band, i) => {
            g.beginPath(); g.arc(W / 2, H - 60, W * 0.44 - i * 7, PI, PI + PI * grow);
            stroke(g, col(band, 0.85 * fade), 7.5);
          });
        }
      } else if (act === "easterRisen") {
        // The sun comes up behind the hill, with rays.
        const up = smooth(seg(u, 0.05, 0.5)), fade = 1 - seg(u, 0.93, 1);
        const x = W * 0.2, y = H - 96 - 74 * up;
        for (let i = 0; i < 14; i++) {
          const a = i * PI / 7 + clock * 0.25, far = 60 + 46 * up;
          line(g, x + cos(a) * 44, y + sin(a) * 44, x + cos(a) * far, y + sin(a) * far, col("#FFC857", 0.75 * up * fade), 6);
        }
        circle(g, x, y, 52, col("#FFE08A", 0.45 * fade));
        circle(g, x, y, 36, col("#FFC857", fade));
      }
    };

    const snowman = (alpha) => {
      const x = W * 0.84, y = groundY(x, W, H);
      // Three balls, one after the other, from the ground up.
      [[22, 24, 0.15], [58, 17, 0.38], [84, 12, 0.58]].forEach((b) => {
        const grow = smooth(seg(u, b[2], b[2] + 0.18));
        if (grow <= 0) return;
        circle(g, x, y - b[0], b[1] * grow, col(WHITE, alpha));
        ring(g, x, y - b[0], b[1] * grow, col("#AFC0D4", alpha), 2.5);
      });
      const face = seg(u, 0.76, 0.8) * alpha;
      if (face > 0) {
        const dark = col("#3B2219", face);
        circle(g, x - 4, y - 87, 1.8, dark); circle(g, x + 4, y - 87, 1.8, dark);
        circle(g, x, y - 62, 2, dark); circle(g, x, y - 53, 2, dark);
        poly(g, [x, y - 84, x + 13, y - 81, x, y - 79], col("#F08A24", face));
        line(g, x - 15, y - 60, x - 32, y - 72, col("#8A5A3A", face), 2.5);
        line(g, x + 15, y - 60, x + 32, y - 72, col("#8A5A3A", face), 2.5);
      }
    };

    const tomb = (alpha, light) => {
      const x = W * 0.17, y = groundY(x, W, H);
      domePath(g, x, y, 128, 176, true); fill(g, col(ROCK, alpha));
      domePath(g, x, y, 128, 176, false); stroke(g, col(ROCK_EDGE, alpha), 3.5);
      const door = () => {
        g.beginPath(); g.moveTo(x - 24, y); g.lineTo(x - 24, y - 30);
        g.arc(x, y - 30, 24, PI, 2 * PI); g.lineTo(x + 24, y); g.closePath();
      };
      door(); fill(g, col("#4A3A30", alpha));
      if (light > 0) { door(); fill(g, col("#FFE9A8", 0.95 * light * alpha)); }
    };

    const stone = (x, y, angle, shake, alpha) => {
      g.save(); g.translate(x + shake, y); g.rotate(angle);
      circle(g, 0, 0, 30, col("#A39584", alpha)); ring(g, 0, 0, 30, col(ROCK_EDGE, alpha), 3.5);
      // Two marks, so that you can see it turn.
      line(g, -14, -6, -4, -14, col(ROCK_EDGE, 0.7 * alpha), 3);
      line(g, 6, 12, 16, 4, col(ROCK_EDGE, 0.7 * alpha), 3);
      g.restore();
    };

    const egg = (x, out, pop, c, alpha) => {
      const y = H - 8, cy = y - 34 * out + 17 - pop;
      g.save(); g.beginPath(); g.rect(x - 24, 0, 48, y); g.clip();
      oval(g, x, cy, 26, 34, col(c, alpha));
      g.save(); ovalPath(g, x, cy, 26, 34); g.clip();
      [-6, 4].forEach((dy) => line(g, x - 13, cy + dy, x + 13, cy + dy, col(WHITE, 0.85 * alpha), 3));
      g.restore();
      ovalLine(g, x, cy, 26, 34, col(LINE, 0.6 * alpha), 2.5);
      g.restore();
    };

    const pumpkin = (lit, alpha) => {
      const x = W * 0.82, y = groundY(x, W, H) - 24;
      if (lit > 0) circle(g, x, y, 52, col("#FFD27A", 0.4 * lit * alpha));
      rect(g, x - 3.5, y - 32, 7, 12, col(DEEP_GREEN, alpha));
      [-15, 15, 0].forEach((dx) => {
        oval(g, x + dx, y, 34, 46, col("#F08A24", alpha));
        ovalLine(g, x + dx, y, 34, 46, col("#B85C0E", alpha), 2.5);
      });
      const face = col(mix("#5A2E0A", "#FFE27A", lit), alpha);
      [-11, 11].forEach((dx) => poly(g, [x + dx - 6, y - 3, x + dx + 6, y - 3, x + dx, y - 13], face));
      g.beginPath(); g.moveTo(x - 14, y + 6); g.lineTo(x - 6, y + 11); g.lineTo(x, y + 6);
      g.lineTo(x + 6, y + 11); g.lineTo(x + 14, y + 6); g.quadraticCurveTo(x, y + 22, x - 14, y + 6);
      g.closePath(); fill(g, face);
    };

    const tree = (alpha) => {
      const x = W * 0.84, y = groundY(x, W, H);
      rect(g, x - 6, y - 16, 12, 16, col("#8A5A3A", alpha));
      for (let i = 0; i < 3; i++) {
        const half = 38 - 9 * i, base = y - 14 - 26 * i;
        const pts = [x - half, base, x + half, base, x, base - 40];
        poly(g, pts, col(GREEN, alpha)); polyPath(g, pts); stroke(g, col(DEEP_GREEN, alpha), 2.5);
      }
      const hang = [[-20, -22], [14, -26], [-4, -36], [-14, -50], [12, -54], [0, -66], [-8, -80], [7, -84]];
      const hung = floor(seg(u, 0.2, 0.8) * hang.length);
      for (let i = 0; i < hung; i++) circle(g, x + hang[i][0], y + hang[i][1], 4.5, col([RED, GOLD, "#6FA8E8"][i % 3], alpha));
      const star = seg(u, 0.8, 0.86);
      if (star > 0) {
        circle(g, x, y - 108, 16, col(GOLD, 0.35 * star * alpha));
        starPath(g, x, y - 108, 9); fill(g, col(GOLD, star * alpha));
      }
    };

    const present = (alpha) => {
      const x = W * 0.82, y = groundY(x, W, H);
      const open = smooth(seg(u, 0.55, 0.65));
      rect(g, x - 24, y - 34, 48, 34, col(RED, alpha));
      rect(g, x - 5, y - 34, 10, 34, col(WHITE, alpha));
      rectLine(g, x - 24, y - 34, 48, 34, col(DEEP_RED, alpha), 2.5);
      g.save(); g.translate(x, y - 34 - 26 * open); g.rotate(0.3 * open);
      rect(g, -29, -12, 58, 12, col(RED, alpha));
      rect(g, -5, -12, 10, 12, col(WHITE, alpha));
      rectLine(g, -29, -12, 58, 12, col(DEEP_RED, alpha), 2.5);
      g.restore();
      const burst = seg(u, 0.58, 0.9);
      if (burst > 0 && burst < 1) {
        for (let i = 0; i < 7; i++) {
          const a = -PI * (0.15 + 0.7 * i / 6), far = 26 + 60 * burst;
          starPath(g, x + cos(a) * far, y - 44 + sin(a) * far, 6);
          fill(g, col(i % 2 === 0 ? GOLD : TEAL, (1 - burst) * alpha));
        }
      }
    };

    const cake = (alpha) => {
      const x = W * 0.82, y = groundY(x, W, H);
      const pink = "#E58BB5", cream = "#FFF1DC", edge = "#C9A27E";
      oval(g, x, y - 1, 78, 10, col(WHITE, alpha));
      ovalLine(g, x, y - 1, 78, 10, col(edge, alpha), 2);
      rrectPath(g, x - 30, y - 30, 60, 28, 5); fill(g, col(cream, alpha));
      rrectPath(g, x - 30, y - 30, 60, 28, 5); stroke(g, col(edge, alpha), 2.5);
      // The icing comes down over the edge in five drops.
      rrectPath(g, x - 30, y - 32, 60, 9, 4); fill(g, col(pink, alpha));
      for (let i = 0; i < 5; i++) circle(g, x - 22 + 11 * i, y - 23, 5.5, col(pink, alpha));
      // He blows at 0.58: the flames go out and a little smoke goes up.
      const lit = 1 - seg(u, 0.56, 0.6), smoke = seg(u, 0.58, 0.8);
      [-16, 0, 16].forEach((dx, i) => {
        const cx = x + dx, top = y - 50;
        rect(g, cx - 2, top, 4, 18, col([TEAL, GOLD, RED][i], alpha));
        if (lit > 0) {
          const f = 1 + 0.18 * sin(t * 13 + i * 2);
          oval(g, cx, top - 6, 7 * f * lit, 12 * f * lit, col(GOLD, alpha));
          oval(g, cx, top - 4, 3.5 * lit, 6 * lit, col("#F0603F", alpha));
        }
        if (smoke > 0 && smoke < 1) {
          circle(g, cx + 4 * sin(smoke * 6 + i), top - 6 - 26 * smoke, 3 + 3 * smoke, col("#9AA0A6", 0.5 * (1 - smoke) * alpha));
        }
      });
    };

    this.ground = () => {
      oval(g, W / 2, H + 109, W + 100, 442, PEACH);
      if (!act) return;
      const fade = seg(u, 0, 0.06) * (1 - seg(u, 0.94, 1));
      if (act === "splash") {
        oval(g, W * 0.7, H - 30, 150, 22, col("#9DB8D6", 0.9 * fade));
      } else if (act === "snowman") {
        snowman(fade);
      } else if (act === "easterStone") {
        // The stone goes away from the door of the tomb and off the screen.
        const roll = seg(u, 0.15, 0.6);
        const x = W * 0.17 + (W * 0.92 + 60) * roll;
        tomb(fade, seg(u, 0.6, 0.85));
        stone(x, groundY(x, W, H) - 30, roll * 14, u < 0.15 ? 2.5 * sin(t * 30) : 0, fade);
      } else if (act === "easterRisen") {
        tomb(fade, 1);
        const x = W * 0.17 + 62;
        stone(x, groundY(x, W, H) - 26, 0, 0, fade);
      } else if (act === "cloverFind") {
        if (u < 0.45) {
          const x = W * 0.93, y = groundY(x, W, H);
          line(g, x, y, x, y - 16, col(DEEP_GREEN, fade), 3);
          [[-5, -5], [5, -5], [-5, 5], [5, 5]].forEach((d) => circle(g, x + d[0], y - 20 + d[1], 6.5, col(GREEN, fade)));
        }
      } else if (act === "pumpkin") {
        pumpkin(seg(u, 0.45, 0.5) * (1 - seg(u, 0.9, 0.94)), fade);
      } else if (act === "tree") {
        tree(fade);
      } else if (act === "present") {
        present(fade);
      } else if (act === "birthdayCake") {
        cake(fade);
      }
    };

    // What comes down from the sky, or goes through it.
    const weatherFront = () => {
      if (weather === "rain" || weather === "storm") {
        g.beginPath();
        for (let i = 0; i < many(weather === "storm" ? 90 : 60, W); i++) {
          const y = (clock * (430 + 170 * noise(i, 2)) + 2 * H * noise(i, 3)) % (H + 40) - 20;
          const x = (W + 80) * noise(i, 1) - 0.2 * y;
          // No rain falls under his umbrella.
          if (s.dry !== null && abs(x - s.dry) < 66 && y > 106) continue;
          g.moveTo(x, y); g.lineTo(x - 3, y + 14);
        }
        stroke(g, col(sky.dark ? "#B7CCE4" : "#6F93BA", 0.8), 2);
      } else if (weather === "snow") {
        snowfall(clock, 1);
      } else if (weather === "fog") {
        // Soft bands. A gradient is used, not a blur: a blur is slow on a Pi.
        for (let i = 0; i < 3; i++) {
          const cx = W / 2 + 50 * sin(clock * 0.2 + i * 2.1), cy = 128 + 44 * i;
          const grad = g.createLinearGradient(0, cy - 26, 0, cy + 26);
          const a = sky.dark ? 0.12 : 0.42;
          grad.addColorStop(0, col(WHITE, 0)); grad.addColorStop(0.5, col(WHITE, a)); grad.addColorStop(1, col(WHITE, 0));
          g.fillStyle = grad; g.fillRect(cx - W * 0.65, cy - 26, W * 1.3, 52);
        }
      } else if (weather === "wind") {
        for (let i = 0; i < 5; i++) {
          const p = (clock * (0.45 + 0.25 * noise(i, 1)) + noise(i, 2)) % 1;
          const x = -90 + (W + 180) * p, y = 104 + 36 * i;
          g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + 32, y - 9, x + 64, y);
          g.quadraticCurveTo(x + 80, y + 6, x + 72, y - 7);
          stroke(g, col(sky.dark ? WHITE : "#9AAABC", 0.75 * sin(PI * p)), 3);
        }
      }
    };

    const turkey = (cross) => {
      const x = -50 + (W + 100) * cross, y = H - 44 - 2.5 * abs(sin(t * 12));
      const brown = "#8A5A3A", deep = "#5E3B24";
      // He walks to the right: the tail is on the left.
      ["#C8472B", "#E0862F", "#E3B341", "#E0862F", "#C8472B"].forEach((c, i) => {
        const a = PI * (0.5 + 0.11 * i);
        line(g, x - 8, y - 4, x - 8 + cos(a) * 36, y - 6 - sin(a) * 36, c, 11);
      });
      const step = 6 * sin(t * 12);
      line(g, x - 4, y + 14, x - 4 + step, y + 28, "#E0862F", 3);
      line(g, x + 6, y + 14, x + 6 - step, y + 28, "#E0862F", 3);
      oval(g, x, y, 44, 36, brown); ovalLine(g, x, y, 44, 36, deep, 2.5);
      line(g, x + 16, y - 6, x + 24, y - 26, brown, 9);
      circle(g, x + 25, y - 30, 8, brown); ring(g, x + 25, y - 30, 8, deep, 2);
      circle(g, x + 27, y - 32, 1.8, EYE);
      poly(g, [x + 32, y - 31, x + 40, y - 28, x + 32, y - 26], "#E3B341");
      oval(g, x + 31, y - 21, 5, 10, RED);
    };

    this.front = () => {
      weatherFront();
      if (!act) return;
      const fade = seg(u, 0, 0.1) * (1 - seg(u, 0.88, 1));
      const cross = crossing(act, u);
      if (act === "splash") {
        // Each time he lands, water flies to both sides.
        if (u >= 0.25 && u < 0.8) {
          const q = (t * 6 / PI) % 1;
          [-1, 1].forEach((side) => {
            for (let i = 0; i < 4; i++) {
              circle(g, s.kevinX + side * ((34 + 22 * i) * q + 30), H - 34 - (26 + 8 * i) * sin(PI * q), 3.2, col("#7FA3C7", 1 - q));
            }
          });
        }
      } else if (act === "bird") {
        if (cross > 0 && cross < 1) {
          const x = -30 + (W + 60) * cross, y = 118 + 14 * sin(cross * 9), flap = 9 * sin(t * 11);
          g.beginPath(); g.moveTo(x - 16, y - flap);
          g.quadraticCurveTo(x - 7, y - 8, x, y);
          g.quadraticCurveTo(x + 7, y - 8, x + 16, y - flap);
          stroke(g, sky.dark ? col(WHITE, 0.7) : "#7A5A4C", 3.5);
        }
      } else if (act === "butterfly") {
        if (cross > 0 && cross < 1) {
          const x = -20 + (W + 40) * cross, y = 150 + 26 * sin(cross * 14) + 8 * sin(t * 5);
          const wing = 4 + 8 * abs(sin(t * 16));
          [-1, 1].forEach((side) => {
            oval(g, x + side * wing / 2, y - 3, wing, 16, "#E58BB5");
            oval(g, x + side * wing / 2.4, y + 7, wing * 0.8, 10, "#9B6BD3");
          });
          line(g, x, y - 8, x, y + 10, "#3B2219", 2.5);
        }
      } else if (act === "bat") {
        if (cross > 0 && cross < 1) {
          const x = -30 + (W + 60) * cross, y = 124 + 22 * sin(cross * 16), flap = 10 * sin(t * 14);
          const dark = "#3B2A55";
          poly(g, [x, y + 4, x - 12, y - 2, x - 26, y - flap, x - 18, y + 6, x - 9, y + 3, x, y + 10,
            x + 9, y + 3, x + 18, y + 6, x + 26, y - flap, x + 12, y - 2], dark);
          circle(g, x, y, 7, dark);
          poly(g, [x - 6, y - 4, x - 4, y - 12, x, y - 6, x + 4, y - 12, x + 6, y - 4], dark);
        }
      } else if (act === "turkey") {
        if (cross > 0 && cross < 1) turkey(cross);
      } else if (act === "birthdayBalloons") {
        const colors = [RED, GOLD, TEAL, "#9B6BD3", "#E58BB5", "#6FA8E8"];
        for (let i = 0; i < many(8, W); i++) {
          const rise = (t * (0.09 + 0.05 * noise(i, 2)) + noise(i, 3)) % 1;
          const x = W * (0.06 + 0.88 * noise(i, 1)) + 10 * sin(t * 1.3 + i);
          const y = H + 40 - (H + 110) * rise, c = colors[i % colors.length];
          g.beginPath(); g.moveTo(x, y + 19);
          g.quadraticCurveTo(x + 6 * sin(t * 2 + i), y + 36, x, y + 52);
          stroke(g, col(sky.dark ? WHITE : "#7A5A4C", 0.7 * fade), 1.5);
          poly(g, [x, y + 15, x - 4, y + 21, x + 4, y + 21], col(c, fade));
          oval(g, x, y, 30, 36, col(c, fade));
          oval(g, x - 6, y - 8, 7, 10, col(WHITE, 0.45 * fade));
        }
      } else if (act === "newYearConfetti" || act === "birthdayConfetti") {
        const colors = [RED, GOLD, TEAL, "#9B6BD3", "#F0603F"];
        for (let i = 0; i < many(40, W); i++) {
          const y = (t * (50 + 60 * noise(i, 2)) + H * noise(i, 3)) % (H + 20) - 10;
          g.save(); g.translate(W * noise(i, 1) + 10 * sin(t * 2 + i), y);
          g.rotate(t * (2 + 3 * noise(i, 4)) + i);
          rect(g, -3, -5, 6, 10, col(colors[i % colors.length], fade));
          g.restore();
        }
      } else if (act === "snow") {
        if (weather !== "snow") snowfall(t, fade);
      } else if (act === "leaves") {
        const colors = ["#E0862F", "#C8472B", "#E3B341", "#9A5B2E"];
        for (let i = 0; i < many(14, W); i++) {
          const y = (t * (30 + 26 * noise(i, 2)) + H * noise(i, 3)) % (H + 30) - 15;
          g.save(); g.translate(W * noise(i, 1) + 22 * sin(t * 1.2 + i * 1.7), y);
          g.rotate(0.8 * sin(t * 1.6 + i));
          leafPath(g, 0, 0, 20); fill(g, col(colors[i % colors.length], fade));
          g.restore();
        }
      } else if (act === "valentineHearts" || act === "valentineHug") {
        for (let i = 0; i < many(act === "valentineHearts" ? 12 : 5, W); i++) {
          const rise = (t * (0.18 + 0.1 * noise(i, 2)) + noise(i, 3)) % 1;
          const x = W * (0.08 + 0.84 * noise(i, 1)) + 8 * sin(t * 2 + i);
          heartPath(g, x, groundY(x, W, H) - 150 * rise, 12 + 12 * noise(i, 4));
          fill(g, col(i % 2 === 0 ? RED : "#E58BB5", sin(PI * rise) * fade));
        }
      } else if (act === "easterEggs") {
        [[0.1, 0.25, "#6FA8E8"], [0.5, 0.5, "#F2B544"], [0.9, 0.68, "#E58BB5"]].forEach((e) => {
          const out = seg(u, e[1], e[1] + 0.05), pop = sin(PI * seg(u, e[1], e[1] + 0.12));
          egg(W * e[0], 0.35 + 0.65 * out, 18 * pop, e[2], fade);
        });
      } else if (act === "valentineKiss") {
        const p = seg(u, 0.3, 0.85);
        if (p > 0 && p < 1) {
          heartPath(g, W / 2 + 20 + 100 * p, 176 - 70 * p + 8 * sin(p * 9), 12 + 22 * p);
          fill(g, col(RED, min(1, 3 * (1 - p))));
        }
      }
    };
  }

  // ---- the stage: what happens over time -----------------------------------

  const HEIGHT = 300;      // The stage is drawn 300 high, like in the app.
  const WAIT = 20, PAUSE = 8;   // Seconds before the first act, and between two.
  const KEVIN = 190;

  class Stage {
    constructor (random) {
      this.random = random || Math.random;
      this.pose = new Pose();
      this.peek = new Pose();
      this.clock = 0; this.quiet = 0; this.actT = 0; this.turns = 0; this.lastTurn = 0;
      this.act = null; this.before = null;
      this.base = "wave";        // What he does when no act plays.
      this.playing = "wave"; this.asked = "wave"; this.started = 0;
      this.wasGone = false;
      this.say = null;
      // The module sets these: true when the calendar has a birthday today,
      // and whose it is ("Sam", "Sam and Alex"), or null.
      this.birthday = false;
      this.birthdayName = null;
    }

    end () {
      // A full turn stays done: he does not turn back.
      this.turns += Math.round(this.lastTurn / (2 * PI)) * 2 * PI;
      this.before = this.act;
      this.act = null;
      this.lastTurn = 0;
    }

    show () {
      if (!this.act) return { dx: 0, move: this.base, turn: 0, hat: "none", hold: "none", say: null, gone: false };
      const u = this.actT / ACTS[this.act][0];
      return showFor(this.act, u, u * ACTS[this.act][0]);
    }

    /* One step of `dt` seconds. `acts` false = no shows (the calm mode). */
    step (dt, now, weather, acts) {
      // A long gap: the screen was away. The wait starts again.
      if (dt > 1.5) { this.quiet = 0; if (this.act) this.end(); return; }
      this.clock += dt;
      if (!this.act) {
        this.quiet += dt;
        if (acts && this.quiet >= WAIT) {
          // On a birthday there are only birthday acts.
          const holiday = this.birthday ? "birthday" : holidayOn(now);
          this.act = pickAct(this.random, holiday, skyAt(now, null).kind, this.before, weather);
          this.actT = 0;
        }
      } else {
        this.actT += dt;
        if (!acts || this.actT >= ACTS[this.act][0]) { this.end(); this.quiet = WAIT - PAUSE; }
      }
      const show = this.show();
      if (this.act) this.lastTurn = show.turn;
      const umbrella = this.umbrella(show, weather);
      const hold = umbrella ? "umbrella" : show.hold;
      const d = min(0.05, dt);
      this.peek.step(d, "idle", 0, 0, false);
      this.say = show.say === "Happy birthday!" && this.birthdayName
        ? "Happy birthday, " + this.birthdayName + "!" : show.say;
      if (show.gone) { this.wasGone = true; return; }
      if (this.wasGone) {
        // He was off the screen. He comes back as a new picture of himself.
        this.wasGone = false;
        this.pose = new Pose();
        this.asked = null;
      }
      if (show.move !== this.asked) { this.asked = show.move; this.playing = show.move; this.started = this.pose.t; }
      const since = this.pose.t - this.started;
      // Wave and cheer play one time and go back to idle.
      if ((this.playing === "wave" && since > 2.2) || (this.playing === "cheer" && since > 1.3)) this.playing = "idle";
      this.pose.step(d, this.playing, this.turns + show.turn, since, RAISES[hold] === 1);
    }

    // In the rain he has an umbrella, if his arms are free for it.
    umbrella (show, weather) {
      return (weather === "rain" || weather === "storm") && show.hold === "none" &&
        show.move !== "juggle" && show.hat !== "sheet" && !show.gone;
    }

    /* Draws the whole stage on `g`, a canvas `width` x `height` CSS px. */
    draw (g, width, height, now, weather) {
      const k = height / HEIGHT, W = width / k, H = HEIGHT;
      const show = this.show();
      const umbrella = this.umbrella(show, weather);
      const x = W / 2 + show.dx * W;
      // He goes down a little when he walks down the side of the hill.
      const drop = 0.5 * (hillY(x, W, H) - hillY(W / 2, W, H));
      const act = this.act, u = act ? this.actT / ACTS[act][0] : 0;
      const scene = new Scene(g, W, H, {
        sky: skyAt(now, weather), clock: this.clock, act, u, t: act ? u * ACTS[act][0] : 0,
        weather, dry: umbrella ? x : null, kevinX: x
      });
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.scale(g.canvas.width / W, g.canvas.height / H);
      g.beginPath(); g.rect(0, 0, W, H); g.clip();
      scene.sky();
      scene.ground();
      if (!show.gone) {
        g.save();
        g.translate(x - KEVIN / 2, H - 14 + drop - KEVIN);
        drawKevin(g, this.pose, { size: KEVIN, shadow: true, head: false, hat: show.hat, hold: umbrella ? "umbrella" : show.hold });
        g.restore();
      }
      scene.front();
      g.restore();
    }

    // Only his head, for the small picture on today's date.
    drawPeek (g, size) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      g.scale(g.canvas.width / size, g.canvas.height / size);
      drawKevin(g, this.peek, { size, shadow: false, head: true, hat: "none", hold: "none" });
      g.restore();
    }
  }

  root.KevinStage = { Stage, Pose, drawKevin, holidayOn, skyAt, actsFor, pickAct, showFor, ACTS };
  if (typeof module !== "undefined" && module.exports) module.exports = root.KevinStage;
})(typeof window !== "undefined" ? window : globalThis);
