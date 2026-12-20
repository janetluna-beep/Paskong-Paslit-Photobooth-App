import { strict as assert } from "node:assert";
import { test } from "node:test";
import { indexedDB } from "fake-indexeddb";
import { deletePhoto, listPhotos, savePhoto } from "./storage.ts";

Object.assign(globalThis, { indexedDB, window: { indexedDB } });

test("saved photos persist across operations, sort newest first, and can be deleted", async () => {
  const image = new Blob(["photo"], { type: "image/jpeg" });
  await savePhoto({ id: "older", createdAt: 1, image, width: 4, height: 3 });
  await savePhoto({ id: "newer", createdAt: 2, image, width: 4, height: 3 });
  const photos = await listPhotos();
  assert.deepEqual(photos.map(photo => photo.id), ["newer", "older"]);
  assert.equal(await photos[0].image.text(), "photo");
  await deletePhoto("newer");
  assert.deepEqual((await listPhotos()).map(photo => photo.id), ["older"]);
  await deletePhoto("older");
});

test("reports when browser storage is unavailable", async () => {
  const browser = globalThis.window;
  Object.assign(globalThis, { window: {} });
  try {
    await assert.rejects(listPhotos(), /does not support local photo storage/);
  } finally {
    Object.assign(globalThis, { window: browser });
  }
});
