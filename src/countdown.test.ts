import { strict as assert } from "node:assert";
import { test } from "node:test";
import { countdown } from "./countdown.ts";

test("countdown shows 3, 2, 1 before completing", async () => {
  const shown: number[] = [];
  const start = performance.now();
  await countdown(new AbortController().signal, seconds => shown.push(seconds));
  assert.deepEqual(shown, [3, 2, 1]);
  assert.ok(performance.now() - start >= 2900);
});

test("countdown can be cancelled without taking a photo", async () => {
  const controller = new AbortController();
  const shown: number[] = [];
  const running = countdown(controller.signal, seconds => shown.push(seconds));
  assert.deepEqual(shown, [3]);
  controller.abort();
  await assert.rejects(running, { name: "AbortError" });
  assert.deepEqual(shown, [3]);
});

test("an already cancelled countdown never starts", async () => {
  const controller = new AbortController();
  controller.abort();
  const shown: number[] = [];
  await assert.rejects(countdown(controller.signal, seconds => shown.push(seconds)), { name: "AbortError" });
  assert.deepEqual(shown, []);
});
