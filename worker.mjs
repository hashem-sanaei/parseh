const publicKey =
  "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
async function authorized(raw, owner, bot) {
  try {
    if (!raw || raw.length > 16384) return false;
    const data = new URLSearchParams(raw);
    if (new Set(data.keys()).size !== [...data.keys()].length) return false;
    const age = Date.now() / 1000 - Number(data.get("auth_date"));
    if (!Number.isFinite(age) || age < -30 || age > 3600) return false;
    if (String(JSON.parse(data.get("user")).id) !== owner) return false;
    const signature = data
      .get("signature")
      .replaceAll("-", "+")
      .replaceAll("_", "/");
    data.delete("hash");
    data.delete("signature");
    data.sort();
    const message =
      bot +
      ":WebAppData\n" +
      Array.from(data, ([key, value]) => key + "=" + value).join("\n");
    const key = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(publicKey.match(/../g), (h) => parseInt(h, 16)),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify(
      "Ed25519",
      key,
      Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)),
      new TextEncoder().encode(message),
    );
  } catch {
    return false;
  }
}
const headers = {
  "Access-Control-Allow-Origin": "https://hashem-sanaei.github.io",
  "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const json = (value, status = 200) => Response.json(value, { status, headers });
const valid = (id) => id === "tehran" || /^[a-f0-9-]{36}$/.test(id);
function okay(s) {
  return (
    s &&
    (!s.path ||
      (Array.isArray(s.path) &&
        s.path.every(
          (pt) =>
            Array.isArray(pt) &&
            pt.length === 2 &&
            pt.every(Number.isFinite) &&
            Math.abs(pt[0]) <= 85 &&
            Math.abs(pt[1]) <= 180,
        ))) &&
    typeof s.title === "string" &&
    s.title.trim() &&
    typeof s.notes === "string" &&
    typeof s.time === "string" &&
    ["metro", "walk", "snapp", "bus"].includes(s.mode) &&
    Number.isFinite(s.lat) &&
    Math.abs(s.lat) <= 85 &&
    Number.isFinite(s.lng) &&
    Math.abs(s.lng) <= 180 &&
    Array.isArray(s.photos) &&
    s.photos.every(
      (u) =>
        typeof u === "string" &&
        /^(https?:\/\/[^\s]+|art\/[1-6]\.svg|data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+)$/.test(
          u,
        ),
    )
  );
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (req.method === "POST") {
      if (
        !(await authorized(
          req.headers.get("X-Telegram-Init-Data"),
          env.OWNER_ID,
          env.BOT_ID,
        ))
      )
        return json({ owner: false }, 403);
      if (path === "/api/access") return json({ owner: true });
      if (path !== "/api/publish") return json({}, 404);
      if (Number(req.headers.get("content-length")) > 12582912)
        return json({}, 413);
      const body = await req.json().catch(() => null);
      if (
        !body ||
        !valid(body.id) ||
        typeof body.name !== "string" ||
        !body.name.trim() ||
        body.name.length > 65 ||
        !Array.isArray(body.stops) ||
        !body.stops.length ||
        body.stops.length > 500 ||
        !body.stops.every(okay)
      )
        return json({}, 400);
      const content = JSON.stringify(body.stops);
      if (new TextEncoder().encode(content).length > 12000000)
        return json({}, 413);
      await env.POSTS.put("posts/" + body.id, content, {
        metadata: { title: body.name.trim(), date: Date.now() },
      });
      return json({ ok: true });
    }
    if (!["GET", "HEAD"].includes(req.method)) return json({}, 405);
    if (path === "/api/posts") {
      let cursor,
        posts = [];
      do {
        const page = await env.POSTS.list({
          prefix: "posts/",

          cursor,
        });
        for (const o of page.keys)
          posts.push({
            id: o.name.slice(6),
            name: o.metadata.title,
            date: o.metadata.date,
          });
        cursor = page.list_complete ? null : page.cursor;
      } while (cursor);
      if (!posts.some((p) => p.id === "tehran"))
        posts.push({ id: "tehran", name: "یک روز در تهران", date: 0 });
      return json(posts.sort((a, b) => b.date - a.date));
    }
    if (path === "/api/post") {
      const id = url.searchParams.get("id") || "tehran";
      if (!valid(id)) return json({}, 400);
      const item = await env.POSTS.get("posts/" + id);
      if (item)
        return new Response(item, {
          headers: {
            ...headers,
            "content-type": "application/json; charset=utf-8",
          },
        });
      if (id !== "tehran") return json({}, 404);
    }
    return json({}, 404);
  },
};
