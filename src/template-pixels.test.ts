import { strict as assert } from "node:assert";
import { test } from "node:test";
import { clearPlaceholderPixels } from "./template-pixels.ts";

test("clears placeholder pixels without clearing decorations or neighboring colors", () => {
  const pixels = new Uint8ClampedArray([
    200, 209, 217, 255,
    199, 209, 217, 255,
    255, 255, 255, 255,
    200, 209, 217, 255
  ]);
  clearPlaceholderPixels(pixels);
  assert.deepEqual([...pixels], [
    200, 209, 217, 0,
    199, 209, 217, 255,
    255, 255, 255, 255,
    200, 209, 217, 0
  ]);
});
