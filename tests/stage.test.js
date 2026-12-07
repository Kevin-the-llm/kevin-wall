// Checks the rules of kevin-stage.js without a browser: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const Stage = require("../MMM-KevinWall/kevin-stage.js");

test("every act gives a show at every moment", () => {
  for (const actName of Object.keys(Stage.ACTS)) {
    const seconds = Stage.ACTS[actName][0];
    for (const moment of [0, 0.25, 0.5, 0.75, 0.999]) {
      const show = Stage.showFor(actName, moment, moment * seconds);
      assert.ok(show, actName + " at " + moment);
    }
  }
});

test("each holiday has three acts", () => {
  const actsPerHoliday = {};
  for (const actName of Object.keys(Stage.ACTS)) {
    const holiday = Stage.ACTS[actName][1].holiday;
    if (holiday) actsPerHoliday[holiday] = (actsPerHoliday[holiday] || 0) + 1;
  }
  for (const holiday of Object.keys(actsPerHoliday)) {
    assert.strictEqual(actsPerHoliday[holiday], 3, holiday);
  }
});

test("a holiday shows from 14 days before until its own day", () => {
  assert.strictEqual(Stage.holidayOn(new Date(2026, 11, 11)), "christmas");
  assert.strictEqual(Stage.holidayOn(new Date(2026, 11, 25)), "christmas");
  assert.strictEqual(Stage.holidayOn(new Date(2026, 11, 26)), "newYear");
  assert.strictEqual(Stage.holidayOn(new Date(2026, 8, 1)), null);
});

test("the next act is never the same one", () => {
  let previous = null;
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 200; i++) {
    const next = Stage.pickAct(random, "christmas", "day", previous, "clear");
    assert.notStrictEqual(next, previous);
    previous = next;
  }
});

test("rain acts only show in the rain", () => {
  assert.ok(Stage.actsFor(null, "day", "rain").includes("splash"));
  assert.ok(!Stage.actsFor(null, "day", "clear").includes("splash"));
});
