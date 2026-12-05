import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {compassTips} from "../scripts/compass-tips.mjs";

const read = async file => JSON.parse(await readFile(new URL(`../lang/${file}.json`, import.meta.url), "utf8"));
const source = await readFile(new URL("../scripts/stc.mjs", import.meta.url), "utf8");
const tips = compassTips({spotlightOn: () => true});
const lookup = (lang, key) => key.split(".").reduce((node, part) => node?.[part], lang);

test("every tip has an English and a German text of at most 140 characters", async () => {
  assert.ok(tips.length >= 3);
  for ( const lang of [await read("en"), await read("de")] ) {
    for ( const tip of tips ) {
      const text = lookup(lang, tip.text);
      assert.equal(typeof text, "string", tip.text);
      assert.ok(text.length <= 140, `${tip.text} has ${text.length} characters`);
      assert.ok(!/;| - | – | — /.test(text), tip.text);
    }
    assert.equal(typeof lookup(lang, "STC.Sample.label.tips"), "string");
  }
});

test("every tip key is a counted feature of the usage registration", () => {
  const features = source.match(/features: \[([^\]]*)\]/)[1];
  for ( const tip of tips ) assert.ok(features.includes(`"${tip.key}"`), tip.key);
  assert.equal(new Set(tips.map(tip => tip.key)).size, tips.length);
});

test("the spotlight tip stays away when the spotlight view is switched off", () => {
  const off = compassTips({spotlightOn: () => false});
  assert.equal(off.find(tip => tip.key === "spotlightMark").available(), false);
});
