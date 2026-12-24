// The page background: a sky drawn from the hour, the sun's times and the weather code.
const Sky = (() => {
  const cv = document.getElementById("sky"), g = cv.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let W = 0, H = 0, R = 1, last = 0;

  const NIGHT = [[7, 14, 38], [16, 30, 66], [36, 52, 92]];
  const DAY = [[18, 78, 142], [36, 108, 172], [84, 142, 186]];
  const DUSK = [[44, 40, 96], [142, 70, 104], [206, 112, 78]];
  const GREY_DAY = [[62, 78, 96], [82, 99, 116], [108, 122, 134]];
  const GREY_NIGHT = [[14, 19, 32], [25, 32, 48], [40, 48, 64]];

  const mix = (a, b, t) => a + (b - a) * t;
  const mixSet = (A, B, t) => A.map((c, i) => c.map((v, j) => mix(v, B[i][j], t)));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

  const blank = { col: NIGHT, stars: 1, cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, sun: 0, moon: 1, day: 0, orb: 0.5 };
  let cur = structuredClone(blank), goal = blank;

  // o: { min, rise, set, isDay, code, cloud } with times in minutes of the city's day
  function target(o) {
    const normal = o.set - o.rise > 60 && o.set - o.rise < 1430;
    const day = normal ? smooth((o.min - o.rise + 40) / 80) * smooth((o.set - o.min + 40) / 80) : (o.isDay ? 1 : 0);
    const glow = normal ? Math.max(clamp(1 - Math.abs(o.min - o.rise) / 70), clamp(1 - Math.abs(o.min - o.set) / 70)) : 0;
    const c = o.code, wet = c >= 51 && c <= 67 || c >= 80 && c <= 82 || c >= 95, snow = c >= 71 && c <= 77 || c === 85 || c === 86;
    const fog = c === 45 || c === 48;
    const heavy = [55, 65, 67, 82, 95, 96, 99].includes(c) ? 1 : [53, 63, 81].includes(c) ? 0.65 : 0.35;
    const cloud = wet || snow || c === 3 ? 1 : c === 2 ? 0.5 : c === 1 ? 0.2 : fog ? 0.8 : 0;
    const grey = clamp((cloud - 0.35) / 0.65) * (wet || snow ? 0.95 : 0.7);
    let col = mixSet(NIGHT, DAY, day);
    col = mixSet(col, DUSK, glow * 0.85);
    col = mixSet(col, mixSet(GREY_NIGHT, GREY_DAY, day), grey);
    if (c >= 95) col = col.map((r) => r.map((v) => v * 0.7));
    const nightLen = o.rise + 1440 - o.set, since = (o.min - o.set + 1440) % 1440;
    const orb = day > 0.5 ? (normal ? clamp((o.min - o.rise) / (o.set - o.rise)) : 0.5) : normal ? clamp(since / nightLen) : 0.5;
    return { col, stars: (1 - day) * (1 - glow) * (1 - grey), cloud, rain: wet ? heavy : 0, snow: snow ? 0.8 : 0, fog: fog ? 1 : 0,
      storm: c >= 95 ? 1 : 0, sun: day * clamp(1 - grey * 1.2), moon: (1 - day) * clamp(1 - grey * 1.4), day, orb };
  }

  // Fixed pseudo-random sets, so nothing jumps when the size changes.
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const puff = document.createElement("canvas");
  puff.width = 640; puff.height = 300;
  (() => {
    const p = puff.getContext("2d");
    for (let i = 0; i < 46; i++) {
      const x = 90 + rnd(i, 1) * 460, r = 40 + rnd(i, 2) * 60 * (1 - Math.abs(x - 320) / 420), y = 190 - rnd(i, 3) * 80 * (1 - Math.abs(x - 320) / 330);
      const q = p.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, "rgba(255,255,255,.16)"); q.addColorStop(1, "rgba(255,255,255,0)");
      p.fillStyle = q; p.fillRect(x - r, y - r, r * 2, r * 2);
    }
  })();

  function size() {
    R = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = W * R; cv.height = H * R; draw(performance.now(), true);
  }

  const rgb = (c) => `rgb(${c.map(Math.round)})`;
  function draw(t) {
    const s = t / 1000;
    g.setTransform(R, 0, 0, R, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(cur.col[0])); bg.addColorStop(0.55, rgb(cur.col[1])); bg.addColorStop(1, rgb(cur.col[2]));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    if (cur.stars > 0.02) for (let i = 0; i < 150; i++) {
      g.globalAlpha = cur.stars * (0.25 + 0.6 * rnd(i, 5)) * (0.75 + 0.25 * Math.sin(s * (0.4 + rnd(i, 6)) + i));
      g.fillStyle = "#fff"; g.beginPath(); g.arc(rnd(i, 7) * W, rnd(i, 8) * H * 0.75, 0.5 + rnd(i, 9) * 1.1, 0, 7); g.fill();
    }

    const ox = W * (0.1 + 0.8 * cur.orb), oy = 90 + H * 0.5 * (1 - Math.sin(Math.PI * cur.orb));
    if (cur.sun > 0.02) {
      const r = Math.max(W, H) * 0.42, q = g.createRadialGradient(ox, oy, 0, ox, oy, r);
      q.addColorStop(0, "rgba(255,236,190,.75)"); q.addColorStop(0.09, "rgba(255,224,160,.42)"); q.addColorStop(0.35, "rgba(255,214,150,.13)"); q.addColorStop(1, "rgba(255,214,150,0)");
      g.globalAlpha = cur.sun; g.fillStyle = q; g.fillRect(0, 0, W, H);
      g.fillStyle = "#fff3d2"; g.beginPath(); g.arc(ox, oy, 30, 0, 7); g.fill();
    }
    if (cur.moon > 0.02) {
      const q = g.createRadialGradient(ox, oy, 0, ox, oy, 210);
      q.addColorStop(0, "rgba(214,226,255,.32)"); q.addColorStop(1, "rgba(214,226,255,0)");
      g.globalAlpha = cur.moon; g.fillStyle = q; g.fillRect(ox - 210, oy - 210, 420, 420);
      g.fillStyle = "#e9eefc"; g.beginPath(); g.arc(ox, oy, 21, 0, 7); g.fill();
      g.fillStyle = "rgba(150,165,200,.35)";
      for (const [x, y, r] of [[-6, -5, 5], [6, 4, 4], [-3, 8, 3]]) { g.beginPath(); g.arc(ox + x, oy + y, r, 0, 7); g.fill(); }
    }

    if (cur.cloud > 0.02) for (let i = 0; i < 9; i++) {
      const w = 460 + rnd(i, 11) * 520, span = W + w * 2;
      const x = ((rnd(i, 12) * span + s * (4 + rnd(i, 13) * 7)) % span) - w, y = -70 + rnd(i, 14) * H * 0.5;
      g.globalAlpha = clamp(cur.cloud * 1.7 - i * 0.12) * (0.16 + 0.32 * cur.day); g.drawImage(puff, x, y, w, w * 0.47);
    }
    if (cur.fog > 0.02) for (let i = 0; i < 4; i++) {
      const y = H * (0.2 + i * 0.22) + Math.sin(s * 0.12 + i) * 20, q = g.createLinearGradient(0, y - 110, 0, y + 110);
      q.addColorStop(0, "rgba(220,226,232,0)"); q.addColorStop(0.5, "rgba(220,226,232,.2)"); q.addColorStop(1, "rgba(220,226,232,0)");
      g.globalAlpha = cur.fog; g.fillStyle = q; g.fillRect(0, y - 110, W, 220);
    }
    if (cur.rain > 0.02) {
      const n = Math.round((W / 8) * cur.rain); g.globalAlpha = 0.34; g.strokeStyle = "#dcebff"; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i < n; i++) {
        const v = 620 + rnd(i, 21) * 420, len = 12 + rnd(i, 22) * 16, y = ((rnd(i, 23) * (H + 60) + s * v) % (H + 60)) - 30, x = rnd(i, 24) * (W + 120) - y * 0.12;
        g.moveTo(x, y); g.lineTo(x - len * 0.12, y + len);
      }
      g.stroke();
    }
    if (cur.snow > 0.02) for (let i = 0; i < W / 9; i++) {
      const y = ((rnd(i, 31) * (H + 20) + s * (26 + rnd(i, 32) * 40)) % (H + 20)) - 10;
      g.globalAlpha = cur.snow * (0.35 + 0.5 * rnd(i, 33)); g.fillStyle = "#fff"; g.beginPath();
      g.arc((rnd(i, 34) * W + Math.sin(s * 0.7 + i) * 16 + W) % W, y, 1 + rnd(i, 35) * 2, 0, 7); g.fill();
    }
    // One soft flash every several seconds, never a strobe.
    if (cur.storm > 0.5 && !still.matches) {
      const k = s % 9; if (k < 0.5) { g.globalAlpha = (0.5 - k) * 0.4; g.fillStyle = "#dfe8ff"; g.fillRect(0, 0, W, H); }
    }
    g.globalAlpha = 1;
  }

  function step(k) {
    cur.col = mixSet(cur.col, goal.col, k);
    for (const p in goal) if (p !== "col") cur[p] = mix(cur[p], goal[p], k);
  }
  function loop(t) {
    requestAnimationFrame(loop);
    if (still.matches || document.hidden || t - last < 30) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t; step(1 - Math.exp(-dt * 5)); draw(t);
  }
  addEventListener("resize", size); size(); requestAnimationFrame(loop);
  return { set(o) { goal = target(o); if (still.matches) { step(1); draw(0); } } };
})();
