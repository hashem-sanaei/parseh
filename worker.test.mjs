import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

// Local test key only. Never replace the production key on disk.
const pair = await crypto.subtle.generateKey("Ed25519", true, [
  "sign",
  "verify",
]);
const hex = Buffer.from(
  await crypto.subtle.exportKey("raw", pair.publicKey),
).toString("hex");
const source = readFileSync("worker.mjs", "utf8").replace(
  /"[0-9a-f]{64}"/,
  JSON.stringify(hex),
);
const { default: worker } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);
const db = new Map();
const env = {
  OWNER_ID: "123",
  BOT_ID: "987",
  POSTS: {
    async get(k, fmt) {
      const value = db.get(k) || null;
      return fmt === "json" ? JSON.parse(value) : value;
    },
    async put(k, v) {
      db.set(k, v);
    },
  },
};
async function launch(id, age = 0) {
  const user = JSON.stringify({ id }),
    time = Math.floor(Date.now() / 1000) - age;
  const data = ["987:WebAppData", "auth_date=" + time, "user=" + user].join(
    "\n",
  );
  const sig = await crypto.subtle.sign(
    "Ed25519",
    pair.privateKey,
    Buffer.from(data),
  );
  return new URLSearchParams({
    user,
    auth_date: time,
    hash: "unused",
    signature: Buffer.from(sig).toString("base64url"),
  }).toString();
}
const post = {
  id: "tehran",
  name: "Test",
  stops: JSON.parse(readFileSync("docs/trip.json")),
};
const send = (token) =>
  worker.fetch(
    new Request("https://example.org/api/publish", {
      method: "POST",
      headers: { "X-Telegram-Init-Data": token },
      body: JSON.stringify(post),
    }),
    env,
  );
test("anonymous, different user, expired and modified identities cannot publish", async () => {
  for (const token of [
    "",
    await launch(124),
    await launch(123, 4000),
    (await launch(456)).replace("456", "123"),
  ]) {
    assert.equal((await send(token)).status, 403);
  }
  assert.equal(db.size, 0);
});
test("verified owner publishes and anonymous viewers can read all six legs", async () => {
  assert.equal((await send(await launch(123))).status, 200);
  const get = async (path) =>
    (
      await worker.fetch(new Request("https://example.org/api/" + path), env)
    ).json();
  assert.equal((await get("posts"))[0].name, "Test");
  const data = await get("post?id=tehran");
  assert.equal(data.length, 6);
  assert.ok(data.every((s) => s.path.length > 10));
});
