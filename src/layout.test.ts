import { test } from "node:test";
import { strict as assert } from "node:assert";
import { a4Layout } from "./layout.ts";

test("A4 layouts preserve aspect ratio and stay inside margins for 1–16 copies", () => {
  for (const aspect of [0.5, 1, 4 / 3, 3]) {
    for (let count = 1; count <= 16; count++) {
      const layout = a4Layout(count, aspect);
      assert.equal(layout.positions.length, count);
      assert.ok(Math.abs(layout.width / layout.height - aspect) < 1e-10);
      for (const [i, p] of layout.positions.entries()) {
        assert.ok(p.x >= 10 - 1e-8 && p.y >= 10 - 1e-8);
        assert.ok(p.x + layout.width <= 200 + 1e-8 && p.y + layout.height <= 287 + 1e-8);
        for (const q of layout.positions.slice(i + 1)) {
          assert.ok(p.x + layout.width <= q.x + 1e-8 || q.x + layout.width <= p.x + 1e-8 ||
            p.y + layout.height <= q.y + 1e-8 || q.y + layout.height <= p.y + 1e-8);
        }
      }
    }
  }
});

test("rejects invalid counts and image aspect ratios", () => {
  for (const count of [0, 17, 1.5, NaN]) assert.throws(() => a4Layout(count, 1));
  for (const aspect of [0, -1, Infinity, NaN]) assert.throws(() => a4Layout(1, aspect));
});
