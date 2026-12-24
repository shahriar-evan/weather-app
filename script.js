const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("wx." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("wx." + k, JSON.stringify(v)); } catch { /* storage blocked: the app still works */ } },
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DHAKA = { name: "Dhaka", admin: "Dhaka Division", country: "Bangladesh", lat: 23.71, lon: 90.41 };

let unit = store.get("unit", "C"), saved = store.get("saved", []), place = null, data = null, sel = 0, token = 0;

/* ---------- units and times ---------- */
const t = (c) => Math.round(unit === "F" ? c * 1.8 + 32 : c);
const deg = (c) => (Number.isFinite(c) ? `${t(c)}°` : "--");
const speed = (k) => (unit === "F" ? `${Math.round(k * 0.6214)} mph` : `${Math.round(k)} km/h`);
const dist = (m) => (!Number.isFinite(m) ? "--" : unit === "F" ? `${(m / 1609).toFixed(m < 16090 ? 1 : 0)} mi` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
// The API returns the city's own local times, so they are read as text and never shifted to this device's zone.
const mins = (iso) => +iso.slice(11, 13) * 60 + +iso.slice(14, 16);
const clock = (m) => { m = Math.round(m + 1440) % 1440; const h = Math.floor(m / 60), n = m % 60; return `${h % 12 || 12}${n ? ":" + String(n).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`; };
const date = (iso, o) => new Date(iso.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o });

/* ---------- weather codes and icons ---------- */
const CODES = { 0: ["Clear", "sun"], 1: ["Mostly clear", "part"], 2: ["Partly cloudy", "part"], 3: ["Overcast", "cloud"], 45: ["Fog", "fog"], 48: ["Freezing fog", "fog"],
  51: ["Light drizzle", "rain"], 53: ["Drizzle", "rain"], 55: ["Heavy drizzle", "rain"], 56: ["Freezing drizzle", "rain"], 57: ["Freezing drizzle", "rain"],
  61: ["Light rain", "rain"], 63: ["Rain", "rain"], 65: ["Heavy rain", "rain"], 66: ["Freezing rain", "rain"], 67: ["Freezing rain", "rain"],
  71: ["Light snow", "snow"], 73: ["Snow", "snow"], 75: ["Heavy snow", "snow"], 77: ["Snow grains", "snow"], 80: ["Light showers", "rain"], 81: ["Showers", "rain"], 82: ["Heavy showers", "rain"],
  85: ["Snow showers", "snow"], 86: ["Heavy snow showers", "snow"], 95: ["Thunderstorm", "storm"], 96: ["Thunderstorm with hail", "storm"], 99: ["Thunderstorm with hail", "storm"] };
const label = (c) => (CODES[c] || ["Unknown"])[0];
const CLOUD = '<path class="c" d="M7.500 18.500a4 4 0 0 1-.3-8 5.500 5.500 0 0 1 10.500 1.300 3.400 3.400 0 0 1-.4 6.700z"/>';
const UPCLOUD = '<path class="c" d="M7.500 15.500a4 4 0 0 1-.3-8 5.500 5.500 0 0 1 10.500 1.300 3.400 3.400 0 0 1-.4 6.700z"/>';
const MOON = '<path class="m" d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"/>';
const ICONS = {
  sun: '<circle class="s" cx="12" cy="12" r="4.600"/><path class="r" d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>',
  moon: MOON, cloud: CLOUD, part: '<circle class="s" cx="16" cy="8" r="4"/>' + CLOUD, partn: '<g transform="translate(9 -1) scale(.6)">' + MOON + "</g>" + CLOUD,
  fog: UPCLOUD + '<path class="w" d="M6 18.500h12M8 21.500h8"/>', rain: UPCLOUD + '<path class="w" d="m8.500 18-1 3M12.500 18l-1 3M16.500 18l-1 3"/>',
  snow: UPCLOUD + '<path class="w" d="M8 18.700v.1M12 20.700v.1M16 18.700v.1"/>', storm: UPCLOUD + '<path class="z" d="m12.800 14.500-3 4h3l-1.300 3.500"/>',
};
const icon = (c, day = 1, extra = "") => { let k = (CODES[c] || [0, "cloud"])[1]; if (!day) k = k === "sun" ? "moon" : k === "part" ? "partn" : k; return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${ICONS[k]}</svg>`; };

/* ---------- data ---------- */
async function get(url) {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 15000);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
  finally { clearTimeout(timer); }
}
const fcUrl = (p) => `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&timezone=auto&forecast_days=10`
  + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
  + "&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,weather_code,cloud_cover,is_day,uv_index,visibility,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
  + "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max";
const aqUrl = (p) => `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat}&longitude=${p.lon}&current=us_aqi,pm2_5,pm10&timezone=auto`;

// Turns the raw answer into 24 plain hours, with "now" first.
function shape(f, air) {
  const h = f.hourly, start = Math.max(0, h.time.findIndex((x) => x.slice(0, 13) === f.current.time.slice(0, 13)));
  const at = (i) => ({ time: h.time[i], temp: h.temperature_2m[i], feels: h.apparent_temperature[i], hum: h.relative_humidity_2m[i], dew: h.dew_point_2m[i], pop: h.precipitation_probability[i] ?? 0,
    code: h.weather_code[i], cloud: h.cloud_cover[i], day: h.is_day[i], uv: h.uv_index[i], vis: h.visibility[i], press: h.pressure_msl[i], wind: h.wind_speed_10m[i], dir: h.wind_direction_10m[i], gust: h.wind_gusts_10m[i] });
  const hours = Array.from({ length: 24 }, (_, i) => at(start + i)), c = f.current;
  Object.assign(hours[0], { time: c.time, temp: c.temperature_2m, feels: c.apparent_temperature, hum: c.relative_humidity_2m, code: c.weather_code, cloud: c.cloud_cover, day: c.is_day,
    press: c.pressure_msl, wind: c.wind_speed_10m, dir: c.wind_direction_10m, gust: c.wind_gusts_10m });
  const d = f.daily;
  const days = d.time.map((x, i) => ({ date: x, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rise: mins(d.sunrise[i]), set: mins(d.sunset[i]), uv: d.uv_index_max[i], pop: d.precipitation_probability_max[i] ?? 0 }));
  return { hours, days, air: air?.current?.us_aqi != null ? air.current : null, at: Date.now() };
}

async function load(p, quiet) {
  const mine = ++token;
  if (!quiet) $("app").setAttribute("aria-busy", "true");
  try {
    const [f, a] = await Promise.all([get(fcUrl(p)), get(aqUrl(p)).catch(() => null)]);
    if (mine !== token) return;
    place = p; data = shape(f, a); if (!quiet) sel = 0;
    store.set("last", { place, data });
    render();
  } catch {
    if (mine !== token) return;
    const old = store.get("last");
    if (!data && old?.data) { place = old.place; data = old.data; sel = 0; render(); toast("No connection. Showing the last saved forecast."); }
    else if (!data) { $("place").textContent = "Weather unavailable"; $("when").textContent = "Check your connection, then search again."; toast("Could not load the weather."); }
    else if (!quiet) toast(`Could not load ${p.name}. Try again.`);
  } finally { if (mine === token) $("app").setAttribute("aria-busy", "false"); }
}

/* ---------- drawing the page ---------- */
const dayOf = (h) => data.days.find((d) => d.date === h.time.slice(0, 10)) || data.days[0];

function render() { renderCurve(); renderDays(); renderAdvice(); renderSaved(); document.title = `${deg(data.hours[0].temp)} ${place.name} · Weather App`; }

function renderHero() {
  const h = data.hours[sel], d = dayOf(h), m = mins(h.time);
  $("place").textContent = place.name;
  $("when").textContent = `${sel ? "" : "Now, "}${date(h.time, { weekday: "long" })} ${clock(m)}${place.country ? " · " + [place.admin !== place.name && place.admin, place.country].filter(Boolean).join(", ") : ""}`;
  $("temp").textContent = deg(h.temp);
  $("cond").textContent = label(h.code);
  $("range").textContent = `Feels like ${deg(h.feels)}. High ${deg(d.max)}, low ${deg(d.min)}.`;
  $("backNow").hidden = !sel; $("hoursHint").hidden = !!sel;
  $("scrub").value = sel;
  $("scrub").setAttribute("aria-valuetext", `${sel ? clock(m) : "Now"}, ${deg(h.temp)}, ${label(h.code)}, ${h.pop}% chance of rain`);
  const on = saved.some((s) => same(s, place));
  $("star").setAttribute("aria-pressed", on); $("star").setAttribute("aria-label", on ? "Remove from saved cities" : "Save this city"); $("star").title = on ? "Saved" : "Save this city";
  Sky.set({ min: m, rise: d.rise, set: d.set, isDay: h.day, code: h.code, cloud: h.cloud });
  renderFacts(h); renderSun(h, d);
  document.querySelectorAll("#curve [data-i]").forEach((n) => n.classList.toggle("on", +n.dataset.i === sel));
  const mark = $("mark"), dot = $("dot"), p = renderCurve.pts?.[sel];
  if (mark && p) { mark.setAttribute("x1", p[0]); mark.setAttribute("x2", p[0]); dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]); }
}

function renderCurve() {
  const W = Math.max(280, $("chart").clientWidth), H = 176, n = 24, col = W / n, hs = data.hours;
  const lo = Math.min(...hs.map((h) => h.temp)), hi = Math.max(...hs.map((h) => h.temp)), y = (v) => 96 - ((v - lo) / Math.max(3, hi - lo)) * 44;
  const pts = (renderCurve.pts = hs.map((h, i) => [+(col * (i + 0.5)).toFixed(1), +y(h.temp).toFixed(1)]));
  let d = `M${pts[0]}`;
  for (let i = 1; i < n; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2; d += `C${m},${y0} ${m},${y1} ${x1},${y1}`; }
  const every = W < 560 ? 4 : W < 900 ? 3 : 2;
  $("curve").setAttribute("viewBox", `0 0 ${W} ${H}`); $("curve").style.height = H + "px"; $("chart").style.setProperty("--col", col + "px");
  $("curve").innerHTML = `<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}L${pts[n - 1][0]},134L${pts[0][0]},134Z" fill="url(#fill)" stroke="none"/><path d="${d}" class="line"/>`
    + hs.map((h, i) => { const b = (h.pop / 100) * 30; return h.pop ? `<rect class="pop" x="${(col * i + col * 0.22).toFixed(1)}" width="${(col * 0.56).toFixed(1)}" y="${(134 - b).toFixed(1)}" height="${b.toFixed(1)}" rx="2"/>` : ""; }).join("")
    + `<path class="base" d="M0 134.500H${W}"/><line id="mark" y1="30" y2="134"/><circle id="dot" r="6"/>`
    + hs.map((h, i) => (i % every ? "" : `<g data-i="${i}"><text x="${pts[i][0]}" y="${pts[i][1] - 14}">${deg(h.temp)}</text><text class="hr" x="${pts[i][0]}" y="152">${i ? clock(mins(h.time)).replace(":00", "") : "Now"}</text>${h.pop >= 20 ? `<text class="pp" x="${pts[i][0]}" y="170">${h.pop}%</text>` : ""}</g>`)).join("");
  renderHero();
}

function renderDays() {
  const lo = Math.min(...data.days.map((d) => d.min)), hi = Math.max(...data.days.map((d) => d.max)), span = Math.max(1, hi - lo);
  $("days").innerHTML = data.days.map((d, i) => `<li><span class="dn">${i ? date(d.date, { weekday: "short" }) : "Today"}<small>${date(d.date, { day: "numeric", month: "short" })}</small></span>
    ${icon(d.code, 1)}<span class="sr">${label(d.code)}</span><span class="dp">${d.pop >= 10 ? d.pop + "%" : ""}</span><span class="lo">${deg(d.min)}</span>
    <span class="track"><i style="left:${((d.min - lo) / span) * 100}%;right:${((hi - d.max) / span) * 100}%"></i></span><span class="hi">${deg(d.max)}</span></li>`).join("");
}

const AQ = [[50, "Good", "Fine for everyone.", "#7fd6a0"], [100, "Moderate", "Fine for most people.", "#f0d469"], [150, "Unhealthy for sensitive groups", "Take it easy outdoors if you have asthma or heart trouble.", "#f3a65a"],
  [200, "Unhealthy", "Wear a mask outdoors and shorten hard exercise.", "#f07f6c"], [300, "Very unhealthy", "Stay indoors when you can.", "#cf8be0"], [Infinity, "Hazardous", "Avoid going outside.", "#e0668a"]];
const aq = (v) => AQ.find((a) => v <= a[0]);
const uvWord = (u) => (u < 3 ? "Low" : u < 6 ? "Moderate" : u < 8 ? "High" : u < 11 ? "Very high" : "Extreme");
const COMPASS = ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"];

function renderFacts(h) {
  const a = data.air;
  $("air").innerHTML = a ? `<p class="k">Air quality now</p><p class="aqv"><b>${Math.round(a.us_aqi)}</b> ${aq(a.us_aqi)[1]}</p>
    <div class="scale"><i style="left:${Math.min(100, a.us_aqi / 3)}%"></i></div><p class="note">${aq(a.us_aqi)[2]} PM2.5 is ${Math.round(a.pm2_5)} µg/m³.</p>` : `<p class="k">Air quality now</p><p class="note">Not available for this place.</p>`;
  const row = (k, v, s, x = "") => `<div><dt>${k}</dt><dd>${x}${v}<small>${s}</small></dd></div>`;
  $("facts").innerHTML = [
    row("Wind", speed(h.wind), `From ${COMPASS[Math.round(h.dir / 45) % 8].toLowerCase()}, gusts ${speed(h.gust)}`, `<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${h.dir + 180}deg)"><path d="M12 3v18M6 9l6-6 6 6"/></svg>`),
    row("Humidity", `${h.hum}%`, `Dew point ${deg(h.dew)}`),
    row("UV index", Math.round(h.uv ?? 0), uvWord(h.uv ?? 0)),
    row("Rain chance", `${h.pop}%`, h.pop < 20 ? "Unlikely" : h.pop < 50 ? "Possible" : "Likely"),
    row("Visibility", dist(h.vis), h.vis >= 10000 ? "Clear view" : h.vis >= 4000 ? "Some haze" : "Poor"),
    row("Pressure", Math.round(h.press), "hPa"),
  ].join("");
}

function moon(iso) { // days since a known new moon, over the mean lunar month
  const p = (((Date.parse(iso.slice(0, 10) + "T12:00:00Z") - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588 + 29.530588) % 29.530588 / 29.530588;
  return { p, name: ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"][Math.round(p * 8) % 8], lit: Math.round((1 - Math.cos(2 * Math.PI * p)) * 50) };
}
function renderSun(h, d) {
  const m = mins(h.time), len = d.set - d.rise, normal = len > 0 && len < 1430, p = normal ? (m - d.rise) / len : -1, up = p >= 0 && p <= 1;
  const a = Math.PI * (1 - Math.min(1, Math.max(0, p))), x = 150 + Math.cos(a) * 120, y = 112 - Math.sin(a) * 88, k = moon(h.time);
  const r = 15, dir = k.p < 0.5 ? 1 : 0, bulge = Math.abs(Math.cos(2 * Math.PI * k.p)) * r, inner = k.lit > 50 ? dir : 1 - dir;
  $("sunbox").innerHTML = `<svg class="arc" viewBox="0 0 300 126" role="img" aria-label="${normal ? `Sunrise ${clock(d.rise)}, sunset ${clock(d.set)}` : "No sunrise or sunset today"}">
      <path class="a0" d="M30 112A120 88 0 0 1 270 112"/>${up ? `<path class="a1" pathLength="1" stroke-dasharray="${p} 1" d="M30 112A120 88 0 0 1 270 112"/><circle cx="${x}" cy="${y}" r="9"/>` : ""}<path class="hz" d="M8 112.500H292"/></svg>
    <div class="rs"><p><span>Sunrise</span>${normal ? clock(d.rise) : "--"}</p><p><span>Daylight</span>${normal ? `${Math.floor(len / 60)}h ${len % 60}m` : h.day ? "All day" : "None"}</p><p><span>Sunset</span>${normal ? clock(d.set) : "--"}</p></div>
    <div class="moon"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15"/><path d="M16 1A15 15 0 0 ${dir} 16 31A${bulge} 15 0 0 ${inner} 16 1Z"/></svg><p>${k.name}<span>${k.lit}% lit</span></p></div>`;
}

function renderAdvice() {
  const hs = data.hours, out = [], next = hs.slice(0, 13), wet = (h) => h.code >= 51 && h.pop >= 40;
  const i = next.findIndex(wet), say = (tone, text) => out.push([tone, text]);
  if (next.some((h) => h.code >= 95 && h.pop >= 40)) { const s = next.find((h) => h.code >= 95 && h.pop >= 40); say("rain", `Thunderstorm likely around ${clock(mins(s.time))}. Stay inside then.`); }
  else if (i === 0) { const end = next.findIndex((h) => !wet(h)); say("rain", end > 0 ? `Wet now, easing around ${clock(mins(next[end].time))}.` : "Wet for the next 12 hours. Take an umbrella."); }
  else if (i > 0) say("rain", `${label(next[i].code)} likely around ${clock(mins(next[i].time))}. Take an umbrella.`);
  else say("ok", "No rain expected in the next 12 hours.");
  if (data.air?.us_aqi > 150) say("air", "The air is unhealthy. Wear a mask outdoors.");
  const top = Math.max(...next.map((h) => h.feels)), low = Math.min(...next.map((h) => h.feels)), uv = Math.max(...next.map((h) => h.uv ?? 0));
  if (top >= 38) say("sun", `It will feel like ${deg(top)}. Drink water and rest in the shade.`); else if (low <= 5) say("cold", `It will feel like ${deg(low)}. Dress warm.`);
  if (uv >= 6) say("sun", `UV reaches ${Math.round(uv)}. Use sunscreen.`);
  // Best two daylight hours: dry, mild, calm and out of strong sun.
  const score = (h) => h.pop * 0.6 + Math.abs(h.feels - 23) * 2.5 + Math.max(0, h.wind - 20) + Math.max(0, (h.uv ?? 0) - 4) * 5;
  let best = null;
  for (let j = 0; j < 22; j++) if (hs[j].day && hs[j + 1].day && hs[j + 1].pop < 50 && hs[j].pop < 50) { const s = score(hs[j]) + score(hs[j + 1]); if (!best || s < best.s) best = { s, j }; }
  if (best && !(data.air?.us_aqi > 150)) { const a = hs[best.j], m = Math.floor(mins(a.time) / 60) * 60, day = a.time.slice(0, 10) === hs[0].time.slice(0, 10) ? "today" : "tomorrow"; say("go", `Best time outside ${day}: ${clock(m)} to ${clock(m + 120)}.`); }
  $("advice").innerHTML = out.slice(0, 3).map(([k, s]) => `<li class="${k}">${s}</li>`).join("");
}

/* ---------- saved cities ---------- */
const same = (a, b) => Math.abs(a.lat - b.lat) < 0.03 && Math.abs(a.lon - b.lon) < 0.03;
let chipTemps = {};
const key = (p) => p.lat + "," + p.lon;
function renderSaved() {
  $("saved").innerHTML = saved.map((p, i) => { const c = same(p, place) ? { t: data.hours[0].temp, c: data.hours[0].code, d: data.hours[0].day } : chipTemps[key(p)];
    return `<button class="chip" type="button" data-i="${i}" ${same(p, place) ? 'aria-current="true"' : ""}>${c ? icon(c.c, c.d) : ""}${esc(p.name)}${c ? ` <b>${deg(c.t)}</b>` : ""}</button>`; }).join("");
}
async function loadChips() {
  if (!saved.length) return;
  try {
    let r = await get(`https://api.open-meteo.com/v1/forecast?latitude=${saved.map((p) => p.lat)}&longitude=${saved.map((p) => p.lon)}&current=temperature_2m,weather_code,is_day&timezone=auto`);
    const list = [...saved]; if (!Array.isArray(r)) r = [r];
    r.forEach((x, i) => (chipTemps[key(list[i])] = { t: x.current.temperature_2m, c: x.current.weather_code, d: x.current.is_day }));
    if (data) renderSaved();
  } catch { /* the names still work without temperatures */ }
}
$("saved").onclick = (e) => { const b = e.target.closest(".chip"); if (b) load(saved[b.dataset.i]); };
$("star").onclick = () => {
  if (!place) return;
  const i = saved.findIndex((s) => same(s, place));
  if (i >= 0) { saved.splice(i, 1); toast(`${place.name} removed`); }
  else if (saved.length >= 8) return toast("You can save 8 cities. Remove one first.");
  else { saved.push(place); toast(`${place.name} saved`); }
  store.set("saved", saved); renderHero(); renderSaved(); loadChips();
};

/* ---------- search ---------- */
let hits = [], cur = -1, wait, ask = 0;
const list = $("suggest"), input = $("city");
function show(html) { list.innerHTML = html; list.hidden = !html; input.setAttribute("aria-expanded", !!html); input.removeAttribute("aria-activedescendant"); }
const toPlace = (r) => ({ name: r.name, admin: r.admin1 || "", country: r.country || "", lat: +r.latitude.toFixed(3), lon: +r.longitude.toFixed(3) });
async function find(q) {
  const mine = ++ask;
  try {
    const r = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en`);
    if (mine !== ask) return false;
    hits = (r.results || []).map(toPlace); cur = -1;
    show(hits.length ? hits.map((p, i) => `<li role="option" id="o${i}" data-i="${i}" aria-selected="false">${esc(p.name)}<span>${esc([p.admin !== p.name && p.admin, p.country].filter(Boolean).join(", "))}</span></li>`).join("") : `<li class="none">No city called “${esc(q)}”. Check the spelling.</li>`);
    return true;
  } catch { if (mine === ask) { hits = []; show('<li class="none">Search is not working. Check your connection.</li>'); } return false; }
}
function pick(p) { ask++; clearTimeout(wait); show(""); hits = []; input.value = ""; input.blur(); history.replaceState(null, "", location.pathname); load(p); }
input.oninput = () => { clearTimeout(wait); const q = input.value.trim(); hits = []; cur = -1; if (q.length < 2) { ask++; return show(""); } wait = setTimeout(() => find(q), 220); };
input.onkeydown = (e) => {
  if (e.key === "Escape") return show("");
  if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !hits.length) return;
  e.preventDefault(); cur = (cur + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length;
  [...list.children].forEach((li, i) => li.setAttribute("aria-selected", i === cur)); input.setAttribute("aria-activedescendant", "o" + cur);
};
list.onmousedown = (e) => { e.preventDefault(); const li = e.target.closest("[data-i]"); if (li) pick(hits[li.dataset.i]); };
input.onblur = () => show("");
$("searchForm").onsubmit = async (e) => {
  e.preventDefault(); clearTimeout(wait); const q = input.value.trim(); if (q.length < 2) return toast("Type at least 2 letters of a city.");
  if (hits.length || (await find(q)) && hits.length) pick(hits[Math.max(0, cur)]);
};
addEventListener("keydown", (e) => { if (e.key === "/" && !e.metaKey && !e.ctrlKey && document.activeElement !== input) { e.preventDefault(); input.focus(); } });

/* ---------- other controls ---------- */
$("scrub").oninput = (e) => { sel = +e.target.value; if (data) renderHero(); };
$("backNow").onclick = () => { sel = 0; renderHero(); $("scrub").focus(); };
const drawUnit = () => { $("unit").innerHTML = unit === "C" ? "<b>°C</b><span>°F</span>" : "<span>°C</span><b>°F</b>"; };
$("unit").onclick = () => { unit = unit === "C" ? "F" : "C"; store.set("unit", unit); drawUnit(); if (data) render(); };
$("locate").onclick = () => {
  if (!navigator.geolocation) return toast("This browser cannot share a location. Search a city instead.");
  toast("Finding your location");
  // Rounded to about 1 km: enough for weather, and the exact spot is never sent.
  navigator.geolocation.getCurrentPosition((g) => load({ name: "My location", admin: "", country: "", lat: +g.coords.latitude.toFixed(2), lon: +g.coords.longitude.toFixed(2) }),
    (e) => toast(e.code === 1 ? "Location is blocked. Search a city instead." : "Could not find your location. Search a city instead."), { timeout: 10000, maximumAge: 3e5 });
};
$("share").onclick = async () => {
  if (!place) return;
  const u = new URL(location.pathname, location.origin); for (const k of ["name", "admin", "country", "lat", "lon"]) if (place[k]) u.searchParams.set(k, place[k]);
  try { await navigator.clipboard.writeText(u.href); toast("Link copied"); } catch { toast("Could not copy the link"); }
};
let tt; function toast(s) { const el = $("toast"); el.textContent = s; el.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("on"), 3200); }

let rw = innerWidth; addEventListener("resize", () => { if (data && innerWidth !== rw) { rw = innerWidth; renderCurve(); } });
const stale = () => data && place && !document.hidden && Date.now() - data.at > 10 * 60e3;
setInterval(() => stale() && !sel && load(place, true), 60e3);
document.addEventListener("visibilitychange", () => stale() && !sel && load(place, true));
addEventListener("online", () => place && load(place, true));

/* ---------- start ---------- */
(async () => {
  drawUnit();
  const q = new URLSearchParams(location.search), lat = parseFloat(q.get("lat")), lon = parseFloat(q.get("lon"));
  let first = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { name: (q.get("name") || "Shared place").slice(0, 60), admin: (q.get("admin") || "").slice(0, 60), country: (q.get("country") || "").slice(0, 60), lat, lon } : store.get("last")?.place;
  const old = !first && localStorage.getItem("lastCity"); // kept by the previous version of this app
  if (old) try { const r = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(old)}&count=1&language=en`); if (r.results) first = toPlace(r.results[0]); } catch { /* falls back below */ }
  await load(first || DHAKA);
  loadChips();
})();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
