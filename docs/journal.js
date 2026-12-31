"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const fa = (n) => String(n).replace(/[0-9]/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[c]);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const modes = {
  metro: ["مترو", "train-front", "#275d8e"],
  walk: ["پیاده", "footprints", "#ae4026"],
  snapp: ["اسنپ / تاکسی", "car-front", "#106556"],
  bus: ["اتوبوس", "bus-front", "#704294"],
};
let key;
const journal = $("#journal"),
  reduced = matchMedia("(prefers-reduced-motion: reduce)");
let publicPost=null,dirty=false;
let owner = false,
  postId = "tehran",
  postName = "یک روز در تهران",
  drawing = null;
let stops = structuredClone(sample),
  editing = false,
  free = false,
  index = 0,
  progress = 0,
  pins = [],
  legs = [],
  offsets = [],
  warnTimer,
  failed = false;
function notify(t, persistent = false) {
  clearTimeout(warnTimer);
  $("#notice").textContent = t;
  $("#notice").hidden = false;
  if (!persistent)
    warnTimer = setTimeout(() => ($("#notice").hidden = true), 3200);
}
function webImage(s) {
  try {
    return ["https:", "http:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}
function validPhoto(s) {
  return (
    typeof s === "string" &&
    (/^art\/[1-6]\.svg$/.test(s) ||
      (/^https?:\/\//i.test(s) && webImage(s)) ||
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s))
  );
}
function parse(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list) || !list.length || list.length > 500) throw Error();
  return list.map(
    ({
      title,
      time,
      lat,
      lng,
      mode,
      notes,
      photos,
      path,
      source,
      transfer,
      spots = [],
      cost = null,
    }) => {
      if (
        !validExtras({ spots, cost }) ||
        ![title, time, notes, mode].every((v) => typeof v === "string") ||
        !Object.hasOwn(modes, mode) ||
        !Number.isFinite(lat) ||
        Math.abs(lat) > 85 ||
        !Number.isFinite(lng) ||
        Math.abs(lng) > 180 ||
        !Array.isArray(photos) ||
        !photos.every(validPhoto)
      )
        throw Error();
      if (
        path !== undefined &&
        (!Array.isArray(path) ||
          !path.every(
            (pt) =>
              Array.isArray(pt) &&
              pt.length === 2 &&
              pt.every(Number.isFinite) &&
              Math.abs(pt[0]) <= 85 &&
              Math.abs(pt[1]) <= 180,
          ))
      )
        throw Error();
      return {
        title,
        time,
        lat,
        lng,
        mode,
        notes,
        photos,
        path,
        source: ["osrm", "rail"].includes(source) ? source : "manual",
        spots,
        cost,
        transfer: Number.isInteger(transfer) ? transfer : undefined,
      };
    },
  );
}
function save() {
  if (!owner) return; dirty=true;
  try {
    localStorage.setItem(key, JSON.stringify(stops));
    try { localStorage.setItem("parseh:name:"+postId,postName) } catch {}
    if (failed) $("#notice").hidden = true;
    failed = false;
  } catch {
    failed = true;
    notify("ذخیره نشد. فضای مرورگر کافی نیست. فایل JSON را دانلود کنید.", true);
  }
}
const map = L.map("map", {
  zoomControl: false,
  attributionControl: false,
  zoomSnap: 0.25,
  zoomAnimation: false,
  worldCopyJump: true,
  maxZoom: 19,
  minZoom: 2,
  preferCanvas: true,
});
// Draw the bundled Tehran streets on high-DPI tiles. Outside the extract, request standard OSM tiles.
const layer = L.gridLayer({ keepBuffer: 2 });
const cache = new Map();
layer.createTile = function ({ x, y, z }, done) {
  const f = 2 ** (z - 14),
    tx = Math.floor(x / f),
    ty = Math.floor(y / f),
    id = tx + "-" + ty;
  if (f < 1 || !streets[id]) {
    const im = new Image();
    im.onload = () => done(null, im);
    im.onerror = () => done(Error("tile"), im);
    im.src = "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png";
    return im;
  }
  const tile = document.createElement("canvas"),
    ctx = tile.getContext("2d");
  tile.width = tile.height = 512;
  ctx.fillStyle = "#ece8dc";
  ctx.fillRect(0, 0, 512, 512);
  ctx.translate((tx * f - x) * 512, (ty * f - y) * 512);
  ctx.scale(f / 2, f / 2);
  if (!cache.has(id))
    cache.set(
      id,
      streets[id].map((s) => new Path2D(s)),
    );
  const paths = cache.get(id);
  ctx.fillStyle = "#c4d6bb";
  ctx.fill(paths[0]);
  ctx.fillStyle = "#b8dada";
  ctx.fill(paths[1]);
  ctx.lineJoin = ctx.lineCap = "round";
  for (let i = 2; i <= 5; i++) {
    ctx.lineWidth = [0, 0, 4, 7, 10, 13][i] / Math.sqrt(f);
    ctx.strokeStyle = i === 5 ? "#fff9e9" : "#fffef9";
    ctx.stroke(paths[i]);
  }
  requestAnimationFrame(() => done(null, tile));
  return tile;
};
layer.addTo(map);
$("#atlas").insertAdjacentHTML(
  "beforeend",
  '<div class="credit"><a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · <a href="https://routing.openstreetmap.de">OSRM</a></div>',
);
const labels = [
  [35.7173, 51.4265, "هفت تیر"],
  [35.7116, 51.407, "میدان ولیعصر"],
  [35.7195, 51.4113, "بهجت‌آباد"],
  [35.7278, 51.419, "عباس‌آباد"],
  [35.737, 51.415, "آرژانتین"],
  [35.75754, 51.41, "میدان ونک"],
  [35.754, 51.394, "ده ونک"],
  [35.761, 51.399, "شیرازی"],
  [35.7137, 51.422, "کریم‌خان زند"],
  [35.722, 51.421, "سنایی"],
  [35.706, 51.414, "انقلاب"],
  [35.73, 51.41, "یوسف‌آباد"],
  [35.714, 51.401, "بلوار کشاورز"],
];
const names = L.layerGroup(
  labels.map(([a, b, n]) =>
    L.marker([a, b], {
      interactive: false,
      keyboard: false,
      zIndexOffset: -1500,
      icon: L.divIcon({
        className: "",
        iconSize: [0, 0],
        html: '<span class="place">' + n + "</span>",
      }),
    }),
  ),
);
map.on("zoomend", () => {
  if (map.getZoom() >= 14 && !map.hasLayer(names)) names.addTo(map);
  if (map.getZoom() < 14) names.remove();
});
const route = L.layerGroup().addTo(map);
function pinIcon(i) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html:
      '<span class="pin ' +
      (index === i ? "active" : "") +
      '">' +
      fa(i + 1) +
      (index === i ? "<b>" + esc(stops[i].title) + "</b>" : "") +
      "</span>",
  });
}
function buildRoute() {
  route.clearLayers();
  spotMarkers.length = 0;
  pins = [];
  legs = [];
  stops.forEach((s, i) => {
    const marker = L.marker(s, {
      icon: pinIcon(i),
      draggable: editing && !drawing,
      autoPan: editing,
      title: s.title,
      alt: s.title,
      zIndexOffset: i === index ? 1000 : 0,
    }).addTo(route);
    marker.on("click", () => {
      if (!drawing) jump(i);
      else if (drawing.mode !== "path") pickLocation(marker.getLatLng());
    });
    marker.on("dragend", () => {
      const p = marker.getLatLng().wrap();
      forget(i);
      forget(i + 1);
      s.lat = p.lat;
      s.lng = p.lng;
      commit(i);
    });
    pins.push(marker);
    if (!drawing) spotPins(s.spots || [], route, false, i);
    const pts = s.path || [];
    if (!pts.length || (drawing?.mode !== "stop" && drawing?.i === i)) return;
    const coords = [
      ...(i ? [L.latLng(stops[i - 1])] : []),
      ...pts.map((a) => L.latLng(a)),
      L.latLng(s),
    ];
    const widths = coords.map((p, j) => (j ? p.distanceTo(coords[j - 1]) : 0));
    const style = {
      interactive: false,
      weight: 6,
      smoothFactor: 0.25,
      dashArray: { walk: "4 9", bus: "10 7", metro: "15 4" }[s.mode] || null,
    };
    L.polyline(coords, {
      interactive: false,
      color: "#fffef9",
      opacity: 0.97,
      weight: 10,
      smoothFactor: 0.25,
    }).addTo(route);
    L.polyline(coords, {
      ...style,
      color: "#596470",
      weight: 4,
      opacity: 0.74,
    }).addTo(route);
    if (s.source === "rail" && s.transfer && coords[s.transfer]) {
      for (const [pos, name] of [
        [0, "دادمان · ۷"],
        [s.transfer, "تربیت مدرس · ۶"],
      ]) {
        L.circleMarker(coords[pos], {
          radius: 7,
          weight: 3,
          color: "#502882",
          fillColor: "white",
          fillOpacity: 1,
        })
          .bindTooltip(name, { permanent: true, direction: "right" })
          .addTo(route);
      }
      L.polyline(coords.slice(0, s.transfer), {
        weight: 6,
        color: "#702ab1",
        interactive: false,
      }).addTo(route);
      L.polyline(coords.slice(s.transfer - 1), {
        weight: 6,
        color: "#c72568",
        interactive: false,
      }).addTo(route);
      return;
    }
    legs.push({
      i,
      coords,
      widths,
      length: widths.reduce((a, b) => a + b),
      line: L.polyline([], { ...style, color: modes[s.mode][2] }).addTo(route),
    });
  });
  draw(progress);
}
function draw(value) {
  progress = value;
  $("#atlas").classList.toggle("readingSpot", !!activeStory);
  for (const m of spotMarkers) {
    const near = activeStory?.spot === m.spot;
    if (near !== m.near) m.pin.setZIndexOffset(near ? 3500 : 650);
    const el = m.pin.getElement();
    if (el) el.classList.toggle("nearSpot", near);
    if (near && !m.near) m.pin.openTooltip();
    if (!near && m.near) m.pin.closeTooltip();
    m.near = near;
  }
  legs.forEach(({ coords, widths, length, line, i }) => {
    const j = i - 1;
    const ratio = Math.min(1, Math.max(0, value - j));
    if (line.last === ratio) return;
    line.last = ratio;
    let d = ratio * length,
      points = [coords[0]];
    for (let n = 1; n < coords.length; n++) {
      const a = coords[n - 1],
        b = coords[n];
      if (d < widths[n]) {
        const t = d / widths[n];
        points.push([a.lat + t * (b.lat - a.lat), a.lng + t * (b.lng - a.lng)]);
        break;
      }
      points.push(b);
      d -= widths[n];
    }
    line.setLatLngs(points);
  });
}
const trainView = L.layerGroup();
function closeTrain() {
  if (map.hasLayer(trainView)) {
    trainView.remove();
    trainView.clearLayers();
    route.addTo(map);
    $("#atlas").classList.remove("trainView");
  }
}
function ride(s) {
  closeTrain();
  roam(true);
  route.remove();
  $("#atlas").classList.add("trainView");
  for (const id of ["bus", "rail"]) {
    layers[id].remove();
    $("#" + id).setAttribute("aria-pressed", "false");
  }
  trainView.addTo(map);
  const pts = s.path,
    t = s.transfer;
  L.polyline(pts, { weight: 11, color: "white" }).addTo(trainView);
  L.polyline(pts.slice(0, t), { weight: 6, color: "#702ab1" }).addTo(trainView);
  L.polyline(pts.slice(t - 1), { weight: 6, color: "#c72568" }).addTo(
    trainView,
  );
  for (const [n, title, side] of [
    [0, "دادمان · خط ۷", "right"],
    [t, "تربیت مدرس · خط ۶", "left"],
    [pts.length - 1, "مریم مقدس", "right"],
  ]) {
    L.circleMarker(pts[n], {
      radius: 6,
      weight: 3,
      color: n ? "#c72568" : "#702ab1",
      fillColor: "white",
      fillOpacity: 1,
    })
      .bindTooltip(title, { permanent: true, direction: side })
      .addTo(trainView);
  }
  map.stop().fitBounds(L.latLngBounds(pts), {
    paddingTopLeft: [108, 48],
    paddingBottomRight: [108, 74],
    animate: false,
  });
}
function roam(v) {
  if (!v) closeTrain();
  if (v) {
    tracking = false;
    tip.remove();
  }
  free = v;
  $("#follow").hidden = !v || editing;
}
map.on("dragstart", () => roam(true));
for (const type of ["wheel", "dblclick", "keydown", "touchstart"])
  $("#map").addEventListener(
    type,
    (e) => {
      if (type !== "touchstart" || e.touches.length > 1) roam(true);
    },
    { capture: true, passive: true },
  );
$("#overview").onclick = () => {
  closeTrain();
  roam(true);
  map
    .stop()
    .fitBounds(
      L.latLngBounds(stops.flatMap((s) => [L.latLng(s), ...(s.path || [])])),
      {
        padding: [60, 96],
        maxZoom: 16,
      },
    );
};
$("#plus").onclick = () => {
  roam(true);
  map.zoomIn();
};
$("#minus").onclick = () => {
  roam(true);
  map.zoomOut();
};
$("#follow").onclick = () => {
  roam(false);
  if (activeStory) focusStory(activeStory);
  else focusStop(true);
};
function focusStop(animate) {
  const s = stops[index],
    z = s.mode === "walk" ? 16 : 15;
  const long = animate && map.getCenter().distanceTo(s) > 1750;
  if (!animate || reduced.matches) {
    map.setView(s, z, { animate: false });
    return;
  }
  map.stop().flyTo(s, z, { duration: long ? 1.45 : 0.85 });
  $("#camera")
    .getAnimations()
    .forEach((animation) => animation.cancel());
  if (long)
    $("#camera").animate(
      [
        { transform: "none" },
        {
          transform:
            "perspective(950px) rotateX(6deg) rotateZ(-4deg) scale(1.06)",
        },
        { transform: "none" },
      ],
      { duration: 1450, easing: "ease-in-out" },
    );
}
function select(i, animate = true) {
  const old = index;
  index = i;
  for (const k of new Set([old, i]))
    if (pins[k])
      pins[k].setIcon(pinIcon(k)).setZIndexOffset(k === i ? 1000 : 0);
  if (
    !free &&
    !resumeTimer &&
    (!animate || editing || reduced.matches || !tracking)
  )
    focusStop(animate);
  $("#prev").disabled = i === 0;
  $("#next").disabled = i === stops.length - 1;
  const buttons = $$("#steps button");
  buttons.forEach((b, k) => {
    b.classList.toggle("on", k === i);
    b.setAttribute("aria-current", k === i ? "step" : "false");
  });
  const current = buttons[i];
  if (current) current.scrollIntoView({ block: "nearest", inline: "nearest" });
}

let storyWindows = [],
  activeStory = null,
  resumeTimer = 0;
function storyCards(s, i) {
  if (editing || !s.spots?.length) return "";
  return s.spots
    .map((spot, j) => ({ spot, j, ratio: fraction(spot, i) }))
    .sort((a, b) => a.ratio - b.ratio)
    .map(({ spot, j, ratio }) => {
      const photo = spot.photos[0];
      return (
        '<section class="miniStory" data-stop="' +
        i +
        '" data-spot="' +
        j +
        '" data-ratio="' +
        ratio +
        '"><div class="miniBody"><div class="miniKicker"><span>✦</span>در مسیر ' +
        esc(s.title) +
        "</div><h2>" +
        esc(spot.title) +
        "</h2>" +
        (photo
          ? '<button class="photo" aria-label="بزرگ‌نمایی عکس"><img src="' +
            esc(photo) +
            '" alt="' +
            esc(spot.title) +
            '"><span>' +
            icon("expand") +
            "</span></button>"
          : "") +
        (spot.notes ? "<p>" + esc(spot.notes) + "</p>" : "") +
        "</div></section>"
      );
    })
    .join("");
}
// Hold route progress at each projected landmark while its story is in view.
// A short scroll gap between stories lets the map move along the intervening road.
function measureStories() {
  storyWindows = [];
  if (editing) return;
  const height = journal.clientHeight;
  for (const el of $$(".miniStory")) {
    const i = Number(el.dataset.stop),
      j = Number(el.dataset.spot);
    const top = el.offsetTop,
      size = el.offsetHeight;
    const prev = el.previousElementSibling;
    const start = prev
      ? top - Math.min(height * 0.38, prev.offsetHeight * 0.52)
      : 0;
    const end = top + size - Math.min(height * 0.5, size * 0.64);
    const last = storyWindows.at(-1);
    if (last && last.i === i && last.end > start - 14)
      last.end = Math.max(last.start + 1, start - 14);
    storyWindows.push({
      el,
      i,
      spot: stops[i].spots[j],
      start,
      end,
      value: i ? i - 1 + Number(el.dataset.ratio) : 0,
    });
  }
}
function positionInStory(y) {
  let from = 0,
    progressAtStart = 0;
  for (let i = 0; i < offsets.length; i++) {
    if (offsets[i] <= y) {
      from = offsets[i];
      progressAtStart = i;
    } else break;
  }
  let to = offsets[progressAtStart + 1] ?? from,
    progressAtEnd = Math.min(progressAtStart + 1, stops.length - 1);
  for (const window of storyWindows) {
    if (y >= window.start && y < window.end)
      return { story: window, value: window.value };
    if (window.end <= y && window.end > from) {
      from = window.end;
      progressAtStart = window.value;
    }
    if (window.start > y && window.start < to) {
      to = window.start;
      progressAtEnd = window.value;
      break;
    }
  }
  const mix =
    to > from ? Math.max(0, Math.min(1, (y - from) / (to - from))) : 0;
  return {
    story: null,
    value: progressAtStart + (progressAtEnd - progressAtStart) * mix,
  };
}
function focusStory(story) {
  tracking = false;
  cancelAnimationFrame(frame);
  frame = 0;
  tip.remove();
  clearTimeout(resumeTimer);
  resumeTimer = 0;
  roam(false);
  $("#camera")
    .getAnimations()
    .forEach((a) => a.cancel());
  map.stop();
  const point = L.latLng(story.spot);
  if (reduced.matches) map.setView(point, 17.5, { animate: false });
  else map.flyTo(point, 17.5, { duration: 0.68 });
}
function measure() {
  const articles = $$("article");
  if (!articles.length) return;
  offsets = articles.map((a) => a.offsetTop);
  measureStories();
  $("footer").style.minHeight =
    Math.max(110, journal.clientHeight - articles.at(-1).offsetHeight + 2) +
    "px";
}
let tracking = false,
  frame = 0,
  target;
const tip = L.circleMarker([0, 0], {
  radius: 7,
  color: "white",
  weight: 3,
  fillColor: "#bd3e22",
  fillOpacity: 1,
  interactive: false,
});
function track(i, r) {
  const leg = legs.find((l) => l.i === i + 1);
  tracking = !!leg && r > 0.001 && r < 0.999;
  if (!tracking) {
    tip.remove();
    cancelAnimationFrame(frame);
    frame = 0;
    if (leg || r < 0.001) focusAt(i + Number(r > 0.99));
    return;
  }
  target = L.latLng(leg.line.getLatLngs().at(-1));
  tip.setLatLng(target).addTo(map).bringToFront();
  if (!frame) {
    map.stop();
    frame = requestAnimationFrame(chase);
  }
}
function focusAt(j) {
  if (stops[j] && map.getCenter().distanceTo(stops[j]) > 8)
    map
      .stop()
      .flyTo(stops[j], stops[j].mode === "walk" ? 16 : 15, { duration: 0.65 });
}
function chase() {
  frame = 0;
  if (free || editing || !tracking) return;
  const a = map.project(map.getCenter()),
    b = map.project(target);
  if (a.distanceTo(b) < 3) return;
  map.panTo(map.unproject(a.add(b.subtract(a).multiplyBy(0.18))), {
    animate: false,
  });
  frame = requestAnimationFrame(chase);
}
let pending = false;
function scroll() {
  pending = false;
  if (!offsets.length || drawing) return;
  const { story, value } = positionInStory(journal.scrollTop);
  const old = activeStory;
  activeStory = story;
  if (old?.el !== story?.el) old?.el.classList.remove("reading");
  draw(value);
  if (story) {
    if (old?.el !== story.el || free) {
      story.el.classList.add("reading");
      focusStory(story);
    }
    return;
  }
  const i = Math.floor(value),
    r = value - i;
  if (old) {
    roam(false);
    const leg = legs.find((l) => l.i === i + 1);
    const destination =
      leg && r > 0.001 && r < 0.999
        ? leg.line.getLatLngs().at(-1)
        : stops[Math.round(value)];
    const zoom = stops[Math.round(value)].mode === "walk" ? 16 : 15;
    if (reduced.matches)
      map.stop().setView(destination, zoom, { animate: false });
    else {
      map.stop().flyTo(destination, zoom, { duration: 0.48 });
      resumeTimer = setTimeout(() => {
        resumeTimer = 0;
        if (!activeStory && !free && !editing) scroll();
      }, 510);
    }
  }
  if (
    !editing &&
    !reduced.matches &&
    !resumeTimer &&
    (!free || Math.abs(index - value) > 0.04)
  ) {
    roam(false);
    track(i, r);
  }
  // Hold the current pin around the midpoint to avoid repeated flights on tiny reversals.
  const active = i + Number(r >= (index > i ? 0.46 : 0.54));
  if (index !== active) {
    roam(false);
    select(active);
  }
}
journal.onscroll = () => {
  if (!pending) {
    pending = true;
    requestAnimationFrame(scroll);
  }
};
function jump(i) {
  if (i < 0 || i >= stops.length) return;
  roam(false);
  if (i === index && !activeStory) focusStop(true);
  journal.scrollTo({
    top: offsets[i],
    behavior: reduced.matches || Math.abs(i - index) > 1 ? "instant" : "smooth",
  });
}
$("#prev").onclick = () => jump(index - 1);
$("#next").onclick = () => jump(index + 1);
function meta(s, i) {
  const [mode, symbol, color] = modes[s.mode];
  return (
    '<div class="meta">توقف ' +
    fa(String(i + 1).padStart(2, "0")) +
    '<span class="badge" style="--c:' +
    color +
    '">' +
    icon(symbol) +
    mode +
    "</span><time>" +
    esc(s.time) +
    "</time></div>"
  );
}
function card(s, i) {
  const badge = meta(s, i);
  const photo = s.photos.length
    ? '<button class="photo" data-action="show"><img alt="' +
      esc(s.title) +
      '" src="' +
      esc(s.photos[0]) +
      '"><span>' +
      icon("expand") +
      (s.photos.length > 1 ? fa(s.photos.length) : "") +
      "</span></button>"
    : "";
  const wait =
    s.notes.includes("۳۰۵") && s.title.includes("شیرازی")
      ? '<div class="wait">' + icon("bus-front") + "خط ۳۰۵ · اتوبوس نیامد</div>"
      : "";
  const body =
    "<h1>" +
    esc(s.title) +
    "</h1>" +
    photo +
    wait +
    "<p>" +
    esc(s.notes) +
    "</p>";
  const field = (name, label) =>
    "<label>" +
    label +
    '<input data-name="' +
    name +
    '" value="' +
    esc(s[name]) +
    '"></label>';
  const actions =
    '<div class="row"><button data-action="up" aria-label="بالا" ' +
    (!i ? "disabled" : "") +
    ">" +
    icon("arrow-up") +
    '</button><button data-action="down" aria-label="پایین" ' +
    (i === stops.length - 1 ? "disabled" : "") +
    ">" +
    icon("arrow-down") +
    '</button><button class="delete" data-action="remove" ' +
    (stops.length === 1 ? "disabled" : "") +
    ">" +
    icon("trash-2") +
    "حذف توقف</button></div>";
  const thumbs =
    '<div class="thumbs">' +
    s.photos
      .map(
        (url, j) =>
          '<div><button data-action="show" data-j="' +
          j +
          '"><img src="' +
          esc(url) +
          '" alt="عکس ' +
          fa(j + 1) +
          '"></button><button class="delete" data-action="erase" data-j="' +
          j +
          '" aria-label="حذف عکس">' +
          icon("x") +
          "</button></div>",
      )
      .join("") +
    "</div>";
  const fields =
    '<div class="editor">' +
    field("title", "عنوان") +
    '<div class="row">' +
    field("time", "ساعت") +
    '<label>وسیله سفر<select data-name="mode">' +
    Object.keys(modes)
      .map(
        (m) =>
          '<option value="' +
          m +
          '" ' +
          (m === s.mode ? "selected" : "") +
          ">" +
          modes[m][0] +
          "</option>",
      )
      .join("") +
    '</select></label></div><label>یادداشت<textarea data-name="notes">' +
    esc(s.notes) +
    "</textarea></label>" +
    thumbs +
    '<div class="row"><input class="url" aria-label="نشانی عکس" dir="ltr" placeholder="https://…"><button data-action="url">افزودن</button></div><input type="file" accept="image/*" multiple hidden><button data-action="upload">' +
    icon("image-plus") +
    "انتخاب عکس از دستگاه</button>" +
    actions +
    "</div>";
  return (
    '<article data-i="' +
    i +
    '">' +
    (editing && i > 0
      ? '<button class="insertStop" data-action="between">' +
        icon("plus") +
        "افزودن توقف بین " +
        fa(i) +
        " و " +
        fa(i + 1) +
        "</button>"
      : "") +
    badge +
    (!editing && s.source === "rail"
      ? '<button class="railtrip" data-action="metro">' +
        icon("train-front") +
        "دادمان ← تربیت مدرس ← مریم مقدس</button>"
      : "") +
    (editing
      ? '<button class="newSpot" data-action="newSpot">' +
        icon("map-pin-plus") +
        'افزودن مینی‌اسپات</button><div class="row"><button data-action="draw">' +
        icon("route") +
        "ترسیم دستی</button>" +
        (i && ["walk", "snapp"].includes(s.mode)
          ? '<button data-action="route">مسیریابی خیابانی</button>'
          : "") +
        "</div>" +
        fields
      : body) +
    (s.path?.length
      ? '<small class="distance">' +
        icon("route") +
        distance(s, i) +
        " · " +
        (s.source === "osrm"
          ? "مسیر پیشنهادی"
          : s.source === "rail"
            ? "خط ۷ و ۶"
            : "مسیر دستی") +
        "</small>"
      : i
        ? "<small>مسیر ثبت نشده</small>"
        : "") +
    extras(s, i) +
    "</article>"
  );
}
const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries)
      if (e.isIntersecting) {
        const photo = e.target.querySelector(".photo");
        if (photo && !reduced.matches)
          photo.animate(
            [
              { opacity: 0.2, translate: "0 -18px", rotate: "5deg" },
              { opacity: 1, translate: "0 3px", rotate: "-1deg" },
              { translate: "0 0", rotate: "0deg" },
            ],
            { duration: 620, easing: "ease-out" },
          );
        observer.unobserve(e.target);
      }
  },
  { root: journal, threshold: 0.15 },
);
const sizes = new ResizeObserver(measure);
function render(i = index, initial = false) {
  activeStory = null;
  clearTimeout(resumeTimer);
  resumeTimer = 0;
  tracking = false;
  tip.remove();
  observer.disconnect();
  index = i;
  progress = i;
  roam(false);
  $("#publish").hidden = !owner || !editing;
  $("#people").hidden=!owner;$("#create").hidden = !owner || editing;
  $("#files").hidden = !owner || !editing;
  $("#edit").hidden = !owner;
  $("#hint").hidden = !editing;
  $("#mapTitle").hidden = editing;
  $("#edit").innerHTML =
    icon(editing ? "check" : "pencil") + (editing ? "پایان ویرایش" : "ویرایش");
  $("#steps").innerHTML = stops
    .map(
      (s, j) =>
        '<button aria-label="' + esc(s.title) + '">' + fa(j + 1) + "</button>",
    )
    .join("");
  $$("#steps button").forEach((b, j) => (b.onclick = () => jump(j)));
  journal.innerHTML =
    stops.map((s, k) => storyCards(s, k) + card(s, k)).join("") +
    "<footer>" +
    (editing
      ? "برای جابه‌جایی، نشان را روی نقشه بکشید. تغییرات روی همین دستگاه ذخیره می‌شوند."
      : "پایان سفر · " + fa(stops.length) + " توقف") +
    "</footer>";
  lucide.createIcons();
  sizes.disconnect();
  $$("article,.miniStory").forEach((a) => {
    observer.observe(a);
    sizes.observe(a);
  });
  measure();
  journal.scrollTo({ top: initial ? 0 : offsets[i], behavior: "instant" });
  buildRoute();
  select(i, false);
  if (initial && storyWindows.length) scroll();
}
// Each stop owns the incoming leg. Keep the former destination as a bend
// unless it already lies exactly on the segment between its neighbours.
function joinLegs(previous, removed, next) {
  const left = removed.path || [],
    right = next.path || [];
  const a = map.project(L.latLng(left.at(-1) || previous), 18);
  const b = map.project(L.latLng(right[0] || next), 18);
  const via = map.project(L.latLng(removed), 18);
  const onLine =
    L.LineUtil.closestPointOnSegment(via, a, b).distanceTo(via) < 1e-6;
  const path = [...left];
  if (!onLine || (!left.length && !right.length))
    path.push([removed.lat, removed.lng]);
  const last = path.at(-1);
  const duplicate =
    last && right.length && last[0] === right[0][0] && last[1] === right[0][1];
  const cost =
    removed.cost == null && next.cost == null
      ? null
      : (removed.cost ?? 0) + (next.cost ?? 0);
  const result = {
    ...next,
    path: path.concat(duplicate ? right.slice(1) : right),
    spots: [...(removed.spots || []), ...(next.spots || [])],
    cost,
    source:
      removed.source === "osrm" && next.source === "osrm" ? "osrm" : "manual",
  };
  delete result.transfer;
  return result;
}
function removeStop(i) {
  if (!owner || !editing || stops.length < 2) return;
  const middle = i > 0 && i < stops.length - 1;
  if (middle) {
    const merged = joinLegs(stops[i - 1], stops[i], stops[i + 1]);
    if (!validExtras(merged))
      return notify(
        "حذف انجام نشد. مجموع هزینه یا تعداد نقاط بیش از ظرفیت این مسیر است.",
      );
    const message =
      "«" +
      stops[i].title +
      "» و یادداشت و عکس‌های خود توقف حذف شوند؟ مسیرها به هم وصل می‌شوند، مینی‌اسپات‌ها می‌مانند و هزینه‌ها جمع می‌شوند." +
      (stops[i].mode === merged.mode
        ? ""
        : " وسیلهٔ مسیر ترکیبی " + modes[merged.mode][0] + " خواهد بود.");
    if (!confirm(message)) return;
    stops.splice(i, 2, merged);
  } else {
    if (!confirm("این توقف حذف شود؟")) return;
    forget(i + 1);
    stops.splice(i, 1);
  }
  commit(Math.min(i, stops.length - 1));
  if (middle && !failed)
    notify("دو بخش مسیر به هم وصل شدند. برای نمایش عمومی، انتشار را بزن.");
}
function commit(i) {
  save();
  render(i);
}
$("#edit").onclick = () => {
  if (!owner || drawing) return;
  if(!editing&&!dirty&&localStorage.getItem(key)){
    if(confirm("برای این پست پیش‌نویس داری. همان را باز کنی؟")){
      $("#posts").value=key
      if($("#posts").value===key)$("#posts").dispatchEvent(new Event("change"))
    }
    return
  }
  editing = !editing;
  if(!editing&&dirty)listLocalDrafts()
  render();
};
map.on("click", (e) => pickLocation(e.latlng));
$("#centerAdd").onclick = () => pickLocation(map.getCenter());
$("#hint").onclick = () => beginPath(index, "stop");
function pickLocation(location) {
  if (!editing || !owner || spotDialog.open) return;
  const pos = location.wrap();
  if (drawing?.mode === "between") return chooseSplit(pos);
  if (Math.abs(pos.lat) > 85) return;
  if (drawing?.mode === "spot")
    return editSpot(
      { lat: pos.lat, lng: pos.lng, title: "", notes: "", photos: [] },
      -1,
    );
  if (drawing?.mode === "path") {
    drawing.points.push([pos.lat, pos.lng]);
    return previewPath();
  }
  if (stops.length >= 500) return notify("حداکثر ۵۰۰ توقف");
  const p = pos;
  if (drawing) endPath(false);
  stops.push({
    title: "توقف تازه",
    notes: "",
    time: new Date().toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    mode: "walk",
    photos: [],
    lat: p.lat,
    lng: p.lng,
  });
  commit(stops.length - 1);
  const field = journal.querySelector(
    'article:last-of-type [data-name="title"]',
  );
  field?.focus({ preventScroll: true });
  field?.select();
}
journal.addEventListener("input", (e) => {
  const { name } = e.target.dataset;
  if (!name) return;
  const a = e.target.closest("article"),
    s = stops[a.dataset.i];
  // Changing the transport badge must not erase manually recorded geometry.
  s[name] = e.target.value;
  save();
  if (name !== "notes") {
    a.querySelector(".meta").outerHTML = meta(s, +a.dataset.i);
    lucide.createIcons();
    if (name === "mode") commit(+a.dataset.i);
    else if (name === "title") {
      pins[a.dataset.i].setIcon(pinIcon(+a.dataset.i));
      $("#steps").children[a.dataset.i].setAttribute("aria-label", s.title);
    }
  }
});
journal.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const inline = b.closest(".miniStory");
  if (inline)
    return view(stops[inline.dataset.stop].spots[inline.dataset.spot], 0);
  const a = b.closest("article"),
    i = +a.dataset.i,
    j = Number(b.dataset.j || 0),
    s = stops[i];
  switch (b.dataset.action) {
    case "spot":
      return showSpot(s.spots[j]);
    case "show":
      return view(s, j);
    case "metro":
      ride(s);
      return;
    case "between":
      return beginPath(i, "between");
    case "newSpot":
      return beginPath(i, "spot");
    case "draw":
      return beginPath(i);
    case "route":
      return streetPath(i, b);
    case "upload":
      return a.querySelector("[type=file]").click();
    case "erase":
      if (!confirm("عکس حذف شود؟")) return;
      s.photos.splice(j, 1);
      break;
    case "url": {
      const url = a.querySelector(".url").value.trim();
      if (!validPhoto(url)) return notify("نشانی عکس معتبر نیست.");
      s.photos.push(url);
      break;
    }
    case "remove":
      return removeStop(i);
    default: {
      const k = i + (b.dataset.action === "up" ? -1 : 1);
      stops.splice(i, 1);
      stops.splice(k, 0, s);
      for (let n = Math.min(i, k); n <= Math.max(i, k) + 1; n++) forget(n);
      return commit(k);
    }
  }
  commit(i);
};
async function compressImage(file) {
  const img = await createImageBitmap(file),
    scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/jpeg", 0.81);
}
journal.onchange = async (e) => {
  if (!e.target.files) return;
  const s = stops[e.target.closest("article").dataset.i];
  for (const file of e.target.files) {
    try {
      s.photos.push(await compressImage(file));
      save();
    } catch {
      notify("خواندن عکس ممکن نشد.");
    }
  }
  if (stops.includes(s)) render(stops.indexOf(s));
};
const light = $("#light"),
  exchange = $("#exchange");
function view(s, j) {
  const n = s.photos.length;
  function update(delta) {
    j = (j + delta + n) % n;
    $("#light img").src = s.photos[j];
    $("#light img").alt = s.title;
    $("#light span").textContent = s.title + " · " + fa(j + 1) + " از " + fa(n);
  }
  $("#forward").hidden = $("#back").hidden = n < 2;
  $("#forward").onclick = () => update(1);
  $("#back").onclick = () => update(-1);
  light.onkeydown = (e) => {
    if (e.key === "ArrowLeft") update(1);
    if (e.key === "ArrowRight") update(-1);
  };
  let start;
  light.ontouchstart = (e) => (start = e.touches[0].clientX);
  light.ontouchend = (e) => {
    const d = e.changedTouches[0].clientX - start;
    if (Math.abs(d) > 70) update(d > 0 ? 1 : -1);
  };
  update(0);
  light.showModal();
}
$("#close").onclick = () => light.close();
const json = $("#json"),
  message = $("#message");
$("#files").onclick = () => {
  if (!owner || drawing) return;
  json.value = JSON.stringify(stops, null, 2);
  message.textContent = "";
  exchange.showModal();
};
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(json.value);
    message.textContent = "کپی شد.";
  } catch {
    json.select();
    message.textContent = document.execCommand("copy")
      ? "کپی شد."
      : "متن را کپی کنید.";
  }
};
$("#download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([json.value], { type: "application/json" }),
  );
  a.download = "tehran.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$("#open").onclick = () => $("#inputfile").click();
$("#inputfile").onchange = async (e) => {
  if (e.target.files[0]) json.value = await e.target.files[0].text();
  e.target.value = "";
};
$("#apply").onclick = () => {
  let next;
  try {
    next = parse(json.value);
  } catch {
    message.textContent =
      "فایل معتبر نیست. مشخصات توقف‌ها و عکس‌ها را بررسی کنید.";
    return;
  }
  if (confirm("سفر فعلی جایگزین شود؟")) {
    stops = next;
    commit(0);
    exchange.close();
  }
};
const grip = $("#grip"),
  main = $("main");
let startHeight, startY;
function height(v) {
  main.classList.toggle("mini", v < 0.21);
  main.style.setProperty("--mh", Math.min(0.72, Math.max(0.13, v)) * 100 + "%");
}
grip.onpointerdown = (e) => {
  startY = e.clientY;
  startHeight = $("#atlas").clientHeight;
  grip.setPointerCapture(e.pointerId);
};
grip.onpointermove = (e) => {
  if (grip.hasPointerCapture(e.pointerId))
    height((startHeight + e.clientY - startY) / main.clientHeight);
};
grip.onclick = (e) => {
  if (!e.detail || Math.abs(startY - e.clientY) < 5)
    height($("#atlas").clientHeight / main.clientHeight < 0.2 ? 0.39 : 0.13);
};

function telegram() {
  const tg = window.Telegram?.WebApp;
  if (!tg?.initData && !tg?.initDataUnsafe?.query_id) return;
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast("7.7")) tg.disableVerticalSwipes();
  if (tg.isVersionAtLeast("6.1")) {
    const sync = () => {
      if (light.open || exchange.open || spotDialog.open || $("#audiencePanel").open || $("#sharePanel").open) tg.BackButton.show();
      else tg.BackButton.hide();
    };
    tg.BackButton.onClick(() => {
      if (light.open) light.close();
      else if($("#audiencePanel").open)$("#audiencePanel").close();else if ($("#sharePanel").open) $("#sharePanel").close();else if (spotDialog.open) spotDialog.close();
      else exchange.close();
    });
    for (const d of [light, exchange, spotDialog,$("#audiencePanel"),$("#sharePanel")])
      new MutationObserver(sync).observe(d, {
        attributes: true,
        attributeFilter: ["open"],
      });
  }
}
const layers = { rail: L.layerGroup(), bus: L.layerGroup() };
const colors = [
  "",
  "#bf262d",
  "#1254ad",
  "#1598bd",
  "#b87b13",
  "#268644",
  "#d42870",
  "#7734bd",
];
for (const [id, paths] of Object.entries(transit.routes)) {
  const layer = id === "305" ? layers.bus : layers.rail;
  L.polyline(paths, {
    color: colors[id] || "#00645d",
    opacity: 0.78,
    weight: 4,
    interactive: false,
    dashArray: id === "305" ? "7 6" : null,
  }).addTo(layer);
}
for (const [a, b, name] of transit.stations) {
  L.circleMarker([a, b], {
    radius: 5,
    color: "#29354c",
    weight: 2,
    fillColor: "white",
    fillOpacity: 1,
  })
    .bindTooltip(esc(name))
    .bindPopup(esc(name))
    .addTo(layers.rail);
}
for (const [id, group] of Object.entries(layers)) {
  $("#" + id).onclick = () => {
    closeTrain();
    const on = !map.hasLayer(group);
    if (on) {
      group.addTo(map);
      route.eachLayer((l) => l.bringToFront?.());
    } else group.remove();
    $("#" + id).setAttribute("aria-pressed", String(on));
    if (on && !drawing) {
      roam(true);
      map.fitBounds(
        id === "rail"
          ? [
              [35.704, 51.35],
              [35.78, 51.44],
            ]
          : L.polyline(transit.routes["305"]).getBounds(),
        { padding: [30, 50] },
      );
    }
  };
}
function forget(i) {
  if (stops[i]) {
    delete stops[i].path;
    delete stops[i].source;
    delete stops[i].transfer;
  }
}
function distance(s, i) {
  const p = [
    ...(i ? [L.latLng(stops[i - 1])] : []),
    ...s.path.map((a) => L.latLng(a)),
    L.latLng(s),
  ];
  const d = p.reduce((t, v, j) => (j ? t + p[j - 1].distanceTo(v) : 0), 0);
  return d >= 1000
    ? fa((d / 1000).toFixed(1)) + " کیلومتر"
    : fa(Math.round(d)) + " متر";
}
const sketch = L.layerGroup().addTo(map);
function previewPath() {
  sketch.clearLayers();
  const { i, points } = drawing;
  if (drawing.mode === "between") {
    $("#drawing").classList.add("stopPicker");
    $("#drawing").classList.remove("quickPicker");
    $("#targetName").textContent = stops[i - 1].title + " ← " + stops[i].title;
    $("#centerAdd").hidden = false;
    $("#centerAdd span").textContent = "ثبت توقف در محل نشان";
    $("#drawHelp").textContent = points.length
      ? "نقشه را جابه‌جا کن یا روی مسیر بزن. نشان روی مسیر می‌ماند."
      : "برای این بخش مسیری ثبت نشده. محل توقف را روی نقشه انتخاب کن.";
    $("#aim").hidden = false;
    if (points.length)
      L.polyline([L.latLng(stops[i - 1]), ...points, L.latLng(stops[i])], {
        color: "#b43922",
        weight: 6,
        interactive: false,
      }).addTo(sketch);
    drawing.marker = L.circleMarker(map.getCenter(), {
      radius: 9,
      weight: 4,
      color: "white",
      fillColor: "#82365c",
      fillOpacity: 1,
      interactive: false,
    }).addTo(sketch);
    updateSplit();
    return;
  }
  const addingStop = drawing.mode === "stop",
    addingSpot = drawing.mode === "spot";
  const placing = addingStop || addingSpot;
  $("#drawing").classList.toggle("stopPicker", addingStop);
  $("#drawing").classList.toggle("quickPicker", drawing.quick);
  $("#targetName").textContent = addingStop
    ? "توقف اصلی تازه در پایان روایت"
    : "مسیر منتهی به " + stops[i].title;
  $("#aim").hidden = $("#centerAdd").hidden = !placing;
  $("#centerAdd span").textContent = addingStop
    ? "افزودن توقف در مرکز نقشه"
    : "افزودن مینی‌اسپات در مرکز نقشه";
  $("#finish").textContent = addingSpot ? "ثبت تغییرات" : "ثبت مسیر";
  if (addingStop) {
    $("#drawHelp").textContent =
      "روی محل توقف بزن یا نقشه را زیر نشانه جابه‌جا کن.";
    return;
  }
  const path = [
    ...(i ? [L.latLng(stops[i - 1])] : []),
    ...points,
    L.latLng(stops[i]),
  ];
  L.polyline(path, { weight: 6, color: "#bd3b25", interactive: false }).addTo(
    sketch,
  );
  spotPins(drawing.spots, sketch, true, i);
  if (drawing.mode === "path")
    points.forEach((p, n) => {
      const m = L.marker(p, {
        draggable: true,
        icon: L.divIcon({ className: "vertex", iconSize: [14, 14] }),
      }).addTo(sketch);
      m.on("dragend", () => {
        const pos = m.getLatLng();
        points[n] = [pos.lat, pos.lng];
        previewPath();
      });
      m.on("click", () => {
        points.splice(n, 1);
        previewPath();
      });
    });
  $("#finish").disabled = false;
  const adding = drawing.mode === "spot";
  $("#pathTab").setAttribute("aria-pressed", String(!adding));
  $("#spotTab").setAttribute("aria-pressed", String(adding));
  $("#drawHelp").textContent = adding
    ? "روی محل دلخواه بزن یا نقشه را زیر نشانه جابه‌جا کن."
    : "روی نقشه نقطه بگذار. برای حذف نقطه روی آن بزن.";
  $("#spotList").hidden = !adding || !drawing.spots.length;
  $("#spotList").replaceChildren(
    ...drawing.spots.map((spot, j) => {
      const b = document.createElement("button");
      b.textContent = spot.title;
      b.onclick = () => editSpot(spot, j);
      return b;
    }),
  );
  for (const id of ["#undo", "#clear"]) $(id).hidden = adding;
  $("#expense").classList.toggle("hasCost", drawing.cost !== null);
}
function beginPath(i, mode = "path") {
  if (!owner || drawing) return;
  drawing = {
    i,
    mode,
    quick: mode === "spot",
    spots: structuredClone(stops[i].spots || []),
    cost: stops[i].cost ?? null,
    points: structuredClone(stops[i].path || []),
  };
  journal.inert = true;
  $("header").inert = true;
  $("#drawing").hidden = false;
  $("#drawing").classList.toggle("stopPicker", mode === "stop");
  $("#hint").hidden = true;
  $("main").classList.add("sketching");
  roam(true);
  map.stop();
  buildRoute();
  requestAnimationFrame(() => {
    map.invalidateSize({ animate: false, pan: false });
    if (!drawing) return;
    if (drawing.mode === "stop") {
      previewPath();
      return;
    }
    map.fitBounds(
      L.latLngBounds([
        ...(i ? [L.latLng(stops[i - 1])] : []),
        ...drawing.points,
        L.latLng(stops[i]),
      ]),
      {
        paddingTopLeft: [80, Math.min(190, map.getSize().y * 0.24)],
        paddingBottomRight: [80, Math.min(280, map.getSize().y * 0.35)],
        maxZoom: 17,
        animate: false,
      },
    );
    previewPath();
  });
}
function endPath(keep) {
  const { i, points } = drawing;
  if (keep) {
    if (JSON.stringify(stops[i].path || []) !== JSON.stringify(points)) {
      forget(i);
      stops[i].path = points;
      stops[i].source = "manual";
    }
    stops[i].spots = drawing.spots.sort(
      (a, b) => fraction(a, i) - fraction(b, i),
    );
    stops[i].cost = drawing.cost;
    save();
  }
  drawing = null;
  sketch.clearLayers();
  $("main").classList.remove("sketching");
  journal.inert = false;
  $("header").inert = false;
  $("#drawing").hidden = true;
  $("#aim").hidden = true;
  map.invalidateSize();
  render(i);
}
$("#finish").onclick = () => endPath(true);
$("#cancel").onclick = () => endPath(false);
$("#undo").onclick = () => {
  drawing.points.pop();
  previewPath();
};
$("#clear").onclick = () => {
  drawing.points = [];
  previewPath();
};
async function streetPath(i, b) {
  const s = stops[i],
    a = stops[i - 1];
  if (
    !owner ||
    !a ||
    !confirm(
      "مختصات این دو توقف برای مسیریابی به routing.openstreetmap.de فرستاده شود؟",
    )
  )
    return;
  b.disabled = true;
  try {
    const profile = s.mode === "walk" ? "foot" : "car";
    const result = await fetch(
      "https://routing.openstreetmap.de/routed-" +
        profile +
        "/route/v1/driving/" +
        a.lng +
        "," +
        a.lat +
        ";" +
        s.lng +
        "," +
        s.lat +
        "?overview=full&geometries=geojson",
    );
    const data = await result.json();
    if (!b.isConnected || drawing) return;
    s.path = data.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
    s.source = "osrm";
    commit(i);
  } catch {
    notify("مسیریابی در دسترس نیست. مسیر را دستی رسم کن.");
  } finally {
    b.disabled = false;
  }
}
const API = "https://parseh-journal.fireball-postbot.workers.dev";
const authHeaders = () => ({
  "X-Telegram-Init-Data": window.Telegram?.WebApp?.initData || "",
});
function draftKey() {
  return "parseh:draft:" + postId;
}
$("#reloadApp").onclick=()=>{
 if(editing&&!confirm("صفحه دوباره بارگذاری شود؟"))return
 const url=new URL(location.href);url.searchParams.set("refresh",Date.now());location.replace(url)
}
async function start() {
  $("main").inert = $("header").inert = true;
  try {
    const list = await (await fetch(API + "/api/posts")).json();
    const post =
      list.find(
        (x) => x.id === new URLSearchParams(location.search).get("post"),
      ) || list[0];
    const requested=new URLSearchParams(location.search).get("post")
    if(requested&&post.id!==requested)throw Error()
    publicPost=post;document.title=post.name+" | پرسه"
    postId = post.id;
    postName = post.name;
    $("#posts").replaceChildren(...list.map((p) => new Option(p.name, p.id)));
    $("#posts").value = postId;
    stops = parse(
      await (
        await fetch(
          postId === "tehran" && !post.date
            ? "trip.json"
            : API + "/api/post?id=" + postId,
        )
      ).text(),
    );
  } catch {
    if(new URLSearchParams(location.search).get("post")){
      document.querySelector("main").inert=false
      document.querySelector("main").innerHTML='<section style="margin:32px">این مسیر در دسترس نیست. کمی بعد دوباره تلاش کن. <a href="./">همهٔ مسیرها</a></section>'
      return
    }
    notify("نمایش نسخهٔ نمونه؛ اتصال به سرور برقرار نشد.");
    postId = "";
  }
  key = draftKey();
  render(0, true);
  $("main").inert = $("header").inert = false;
  new ResizeObserver(() => {
    map.invalidateSize({ pan: true, animate: false });
    measure();
  }).observe(journal);
  document.fonts.ready.then(measure);
  const state=$("#accountState")
  if(!window.Telegram?.WebApp?.initData && document.readyState!=="complete"){
    await Promise.race([new Promise(r=>window.addEventListener("load",r,{once:true})),new Promise(r=>setTimeout(r,4500))])
  }
  if(!window.Telegram?.WebApp?.initData){
    state.textContent="برای مدیریت، از دکمهٔ ربات وارد شو"
    return
  }
  try{telegram()}catch{}
  try {
    const notice=document.createElement("small")
    notice.textContent="در مینی‌اپ، نام، شناسهٔ تلگرام، نام کاربری و زمان بازدید برای صاحب پرسه ثبت می‌شود."
    $("footer").append(document.createElement("br"),notice)
    const res = await fetch(API + "/api/access", {
      method: "POST",
      headers: authHeaders(),
    });
    owner = res.ok && (await res.json()).owner === true;
    state.textContent=!res.ok?"ورود تأیید نشد؛ از ربات دوباره باز کن":owner?"پنل من":"حالت مشاهده"
    if(owner)$("#people").hidden=false
    if(!postId){state.textContent="ارتباط با مسیرها قطع است";return}
    if (owner) {
      $("#people").hidden=$("#edit").hidden = $("#create").hidden = false;
      listLocalDrafts()
    }
  } catch {
    state.textContent="اتصال ناموفق؛ دوباره بارگذاری کن"
  }
}
function listLocalDrafts(){
  if(!owner)return
  const select=$("#posts")
  select.querySelector("optgroup")?.remove()
  for(const opt of Array.from(select.options))if(opt.dataset.unsaved)opt.remove()
  const group=document.createElement("optgroup")
  group.label="پیش‌نویس‌های این دستگاه"
  let latest={}
  try {latest=JSON.parse(localStorage.getItem("parseh:new"))||{}}catch{}
  for(const k of Object.keys(localStorage)){
    if(!/^parseh:draft:(tehran|[a-f0-9-]{36})$/.test(k))continue
    const id=k.slice("parseh:draft:".length)
    try{
      const items=parse(localStorage.getItem(k))
      const title=localStorage.getItem("parseh:name:"+id)||(latest.id===id&&latest.name)||Array.from(select.options).find(o=>o.value===id)?.text||items[0].title
      const opt=new Option("پیش‌نویس · "+title+" · "+fa(items.length)+" توقف",k)
      opt.dataset.title=title
      group.append(opt)
    }catch{}
  }
  if(group.children.length){
    select.append(group)
    if(dirty&&group.querySelector("option[value='"+key+"']"))select.value=key
    if(!dirty)notify(fa(group.children.length)+" پیش‌نویس در فهرست مسیرها موجود است.")
  }
}
$("#posts").onchange = e=>{
  const selected=e.target.value
  if(!selected.startsWith("parseh:draft:")){
    location.search="?post="+encodeURIComponent(selected)
    return
  }
  if(!owner)return
  try{
    const items=parse(localStorage.getItem(selected))
    key=selected
    postId=key.slice("parseh:draft:".length)
    postName=e.target.selectedOptions[0].dataset.title
    dirty=editing=true
    stops=items
    render(0)
  }catch{notify("باز کردن پیش‌نویس ممکن نشد.")}
}
$("#create").onclick = () => {
  if (!owner) return;
  const title = prompt("عنوان پست جدید");
  if (!title?.trim()) return;
  postId = crypto.randomUUID();
  postName = title.trim().slice(0, 65);
  localStorage.setItem(
    "parseh:new",
    JSON.stringify({ id: postId, name: postName }),
  );
  key = draftKey();
  const point = map.getCenter();
  stops = [
    {
      title: "شروع",
      time: "",
      lat: point.lat,
      lng: point.lng,
      mode: "walk",
      notes: "",
      photos: [],
    },
  ];
  const option=new Option(postName,postId)
  option.dataset.unsaved="true"
  $("#posts").insertBefore(option,$("#posts optgroup"));
  $("#posts").value = postId;
  editing = true;
  commit(0);
  notify("نشان اول را به محل شروع بکش.");
};
const spotDialog = $("#spotDialog"),
  spotContent = $("#spotContent"),
  spotMarkers = [];
function validExtras({ cost, spots }) {
  return (
    (cost === null ||
      (Number.isSafeInteger(cost) && cost >= 0 && cost <= 999999999999999)) &&
    Array.isArray(spots) &&
    spots.length <= 50000 &&
    spots.every(
      (p) =>
        p &&
        Number.isFinite(p.lat) &&
        Math.abs(p.lat) <= 85 &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lng) <= 180 &&
        typeof p.title === "string" &&
        p.title.trim() &&
        p.title.length <= 100 &&
        typeof p.notes === "string" &&
        Array.isArray(p.photos) &&
        p.photos.length <= 1 &&
        p.photos.every(validPhoto),
    )
  );
}
function money(n) {
  return n === 0 ? "رایگان" : n.toLocaleString("fa-IR") + " تومان";
}
// Project onto each edge to find a landmark's position along the walk, retaining its actual map coordinates.
function fraction(p, i) {
  return projectOnLeg(p, i).fraction;
}
function projectOnLeg(p, i) {
  const line = [
    ...(i ? [stops[i - 1]] : []),
    ...(stops[i].path || []),
    stops[i],
  ].map((v) => map.project(L.latLng(v), 18));
  const point = map.project(p, 18);
  let edge = 0,
    pointOnLine = point;
  let best = Infinity,
    total = 0,
    at = 0;
  for (let n = 1; n < line.length; n++) {
    const a = line[n - 1],
      b = line[n],
      q = L.LineUtil.closestPointOnSegment(point, a, b);
    const d = q.distanceTo(point);
    if (d < best) {
      best = d;
      edge = n - 1;
      pointOnLine = q;
      at = total + a.distanceTo(q);
    }
    total += a.distanceTo(b);
  }
  return {
    fraction: total ? at / total : 1,
    edge,
    point: map.unproject(pointOnLine, 18),
  };
}
function locateSplit(pos, i) {
  const cut = projectOnLeg(pos, i);
  if (!stops[i].path?.length) cut.point = pos;
  return cut;
}
function updateSplit() {
  if (drawing?.mode !== "between" || !drawing.marker || spotDialog.open) return;
  const cut = locateSplit(map.getCenter().wrap(), drawing.i);
  drawing.marker.setLatLng(cut.point);
}
map.on("move", updateSplit);
function chooseSplit(pos) {
  const i = drawing.i,
    dest = stops[i];
  if (stops.length >= 500) return notify("حداکثر ۵۰۰ توقف");
  const cut = locateSplit(pos, i);
  if (
    Math.abs(cut.point.lat) > 85 ||
    cut.point.distanceTo(stops[i - 1]) < 1 ||
    cut.point.distanceTo(dest) < 1
  )
    return notify("نقطه‌ای بین دو توقف انتخاب کن.");
  drawing.marker.setLatLng(cut.point);
  map.panTo(cut.point, { animate: false });
  modal(
    "توقف جدید",
    '<p id="betweenLabel"></p><label>نام توقف<input id="insertTitle" maxlength="120" placeholder="مثلاً کافه"></label><label>ساعت (اختیاری)<input id="insertTime" placeholder="مثلاً ۱۳:۳۰"></label><div class="row"><button class="solid" id="confirmInsert">افزودن توقف</button><button id="changeLocation">تغییر مکان</button></div>',
  );
  $("#betweenLabel").textContent =
    stops[i - 1].title + " ← توقف جدید ← " + dest.title;
  $("#changeLocation").onclick = () => spotDialog.close();
  $("#insertTitle").focus();
  $("#confirmInsert").onclick = () => {
    const name = $("#insertTitle").value.trim();
    if (!name) {
      $("#insertTitle").focus();
      return;
    }
    const added = {
      title: name,
      time: $("#insertTime").value.trim(),
      lat: cut.point.lat,
      lng: cut.point.lng,
      mode: dest.mode,
      notes: "",
      photos: [],
      spots: [],
      cost: null,
    };
    const after = [];
    for (const spot of dest.spots || []) {
      if (fraction(spot, i) <= cut.fraction) added.spots.push(spot);
      else after.push(spot);
    }
    dest.spots = after;
    // Edge k falls between original vertices k and k+1, counting the previous stop as vertex zero.
    if (dest.path?.length) {
      const split = [added.lat, added.lng];
      added.path = dest.path.slice(0, cut.edge);
      dest.path = dest.path.slice(cut.edge);
      if (!added.path.length) added.path = [split];
      if (!dest.path.length) dest.path = [split];
      added.source = dest.source;
    }
    stops.splice(i, 0, added);
    spotDialog.close();
    save();
    endPath(false);
    if (!failed)
      notify("توقف بین دو مقصد ذخیره شد. برای نمایش عمومی، انتشار را بزن.");
  };
}
function spotPins(spots, group, edit, i) {
  spots.forEach((p, j) => {
    const pin = L.marker([p.lat, p.lng], {
      draggable: edit && !drawing?.quick,
      zIndexOffset: edit ? 2500 : 650,
      alt: p.title,
      icon: L.divIcon({
        className: "landmark",
        iconSize: [31, 31],
        html: "<span>✦</span>",
      }),
    })
      .addTo(group)
      .bindTooltip(esc(p.title), { direction: "top", offset: [0, -15] });
    pin.on("click", () => (edit ? editSpot(p, j) : showSpot(p)));
    if (edit)
      pin.on("dragend", () => {
        const q = pin.getLatLng().wrap();
        p.lat = q.lat;
        p.lng = q.lng;
        previewPath();
      });
    else spotMarkers.push({ pin, spot: p, near: false });
  });
}
function extras(s) {
  let html =
    s.cost == null
      ? ""
      : '<div class="fare">' +
        icon("wallet") +
        "هزینهٔ مسیر · " +
        money(s.cost) +
        "</div>";
  if (editing && s.spots?.length)
    html +=
      '<section class="along"><h3>در طول مسیر</h3>' +
      s.spots
        .map(
          (p, j) =>
            '<button data-action="spot" data-j="' +
            j +
            '">' +
            (p.photos[0]
              ? '<img alt="" src="' + esc(p.photos[0]) + '">'
              : "<span>✦</span>") +
            "<div><b>" +
            esc(p.title) +
            "</b><small>" +
            esc(p.notes) +
            "</small></div>" +
            icon("chevron-left") +
            "</button>",
        )
        .join("") +
      "</section>";
  return html;
}
function modal(title, html) {
  $("#spotHeading").textContent = title;
  spotContent.innerHTML = html;
  spotDialog.showModal();
}
$("#spotClose").onclick = () => spotDialog.close();
function showSpot(p) {
  roam(true);
  map.stop().flyTo([p.lat, p.lng], Math.max(map.getZoom(), 16), {
    animate: !reduced.matches,
    duration: 0.65,
  });
  modal(
    p.title,
    (p.photos[0]
      ? '<button class="spotPhoto"><img alt="' +
        esc(p.title) +
        '" src="' +
        esc(p.photos[0]) +
        '"></button>'
      : "") +
      "<p>" +
      esc(p.notes) +
      "</p>",
  );
  if (p.photos[0]) $(".spotPhoto").onclick = () => view(p, 0);
}
function editSpot(p, j) {
  if (!owner || !drawing) return;
  if (j < 0 && drawing.spots.length >= 100)
    return notify("حداکثر ۱۰۰ نقطه در هر مسیر");
  modal(
    j < 0 ? "نقطهٔ دیدنی تازه" : "ویرایش نقطهٔ دیدنی",
    '<label>نام مکان<input id="placeName" maxlength="100" placeholder="مثلاً کتاب‌فروشی سر کوچه"></label><label>یادداشت<textarea rows="4" id="placeNotes" placeholder="اینجا چی توجهت رو جلب کرد؟"></textarea></label><img id="placePic" hidden alt="پیش‌نمایش"><label>نشانی عکس<input id="placeUrl" dir="ltr" type="url" placeholder="https://…"></label><input id="placeFile" type="file" accept="image/*" hidden><div class="row"><button id="choosePic">انتخاب عکس</button><button id="removePic">حذف عکس</button></div><small role="alert" id="placeError"></small><div class="row"><button id="placeSave" class="solid">ذخیرهٔ نقطه</button><button class="delete" id="removePlace">حذف نقطه</button></div>',
  );
  const name = $("#placeName"),
    notes = $("#placeNotes"),
    pic = $("#placePic"),
    url = $("#placeUrl"),
    file = $("#placeFile"),
    savePlace = $("#placeSave"),
    err = $("#placeError");
  name.value = p.title;
  notes.value = p.notes;
  let photo = p.photos[0] || "";
  function preview(v) {
    photo = v;
    pic.hidden = !photo;
    $("#removePic").hidden = !photo;
    if (photo) pic.src = photo;
    else pic.removeAttribute("src");
  }
  preview(photo);
  if (webImage(photo)) url.value = photo;
  url.oninput = () =>
    preview(validPhoto(url.value.trim()) ? url.value.trim() : "");
  $("#choosePic").onclick = () => file.click();
  $("#removePic").onclick = () => {
    url.value = "";
    file.value = "";
    preview("");
  };
  file.onchange = async () => {
    if (!file.files.length) return;
    savePlace.disabled = true;
    try {
      const value = await compressImage(file.files[0]);
      if (file.isConnected) {
        url.value = "";
        preview(value);
      }
    } catch {
      err.textContent = "عکس خوانده نشد.";
    } finally {
      savePlace.disabled = false;
    }
  };
  $("#removePlace").hidden = j < 0;
  $("#removePlace").onclick = () => {
    if (confirm("این نقطه حذف شود؟")) {
      drawing.spots.splice(j, 1);
      if (drawing.quick) {
        spotDialog.close();
        return endPath(true);
      }
      spotDialog.close();
      previewPath();
    }
  };
  savePlace.onclick = () => {
    if (!name.value.trim()) return (err.textContent = "نام مکان را بنویس.");
    if (url.value.trim() && !validPhoto(url.value.trim()))
      return (err.textContent = "نشانی عکس معتبر نیست.");
    const spot = {
      lat: p.lat,
      lng: p.lng,
      title: name.value.trim(),
      notes: notes.value.trim(),
      photos: photo ? [photo] : [],
    };
    drawing.spots[j < 0 ? drawing.spots.length : j] = spot;
    spotDialog.close();
    if (drawing.quick) {
      endPath(true);
      if (!failed)
        notify(
          "مینی‌اسپات در پیش‌نویس ذخیره شد. برای نمایش عمومی، انتشار را بزن.",
        );
      return;
    }
    previewPath();
  };
  if (drawing.quick) savePlace.textContent = "ذخیره در روایت";
  name.focus();
}
$("#expense").onclick = () => {
  drawing.quick = false;
  modal(
    "هزینهٔ مسیر",
    '<label>مبلغ به تومان<input id="amount" inputmode="numeric" placeholder="مثلاً ۴۵٬۰۰۰"></label><small id="costHelp">برای حذف هزینه، مبلغ را خالی بگذار. صفر یعنی رایگان.</small><div class="row"><button class="solid" id="costSave">ثبت هزینه</button></div>',
  );
  const input = $("#amount");
  input.value =
    drawing.cost == null ? "" : drawing.cost.toLocaleString("fa-IR");
  input.focus();
  $("#costSave").onclick = () => {
    const raw = input.value
      .replace(/[٬,\s]/g, "")
      .replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15));
    if (!/^[0-9]{0,15}$/.test(raw))
      return ($("#costHelp").textContent =
        "مبلغ را به عدد صحیح و حداکثر ۱۵ رقم وارد کن.");
    drawing.cost = raw === "" ? null : Number(raw);
    spotDialog.close();
    previewPath();
  };
};
$("#spotTab").onclick = () => {
  drawing.mode = "spot";
  previewPath();
};
$("#pathTab").onclick = () => {
  drawing.quick = false;
  drawing.mode = "path";
  previewPath();
};
start();
