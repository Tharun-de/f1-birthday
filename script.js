/* =========================================================
   CONFIG — edit everything here
   ========================================================= */
const CONFIG = {
  herName: "Anu",
  myName: "Tharun",

  // Her date of birth, YYYY-MM-DD (with the real birth year, so her age = car number).
  // Leave "" until you know it: the car number then shows 1 and the lock is skipped.
  birthday: "",

  // "A" = locked until midnight IST on her birthday (shows a race-clock countdown)
  // "B" = open any time
  unlockMode: "B",

  plan: "Surprise. Details on a need-to-know basis.",
  message: "Another lap around the sun, and you still make it look easy. Happy birthday, Anu. Now pick a date: the paddock is waiting.",

  sound: false,                    // starting-light beeps (she can also switch them on)

  stats: [
    { label: "Overtaking", value: 10, max: 10 },
    { label: "Charm", value: 11, max: 10 },
    { label: "Design eye", value: 10, max: 10 },
    { label: "Beach pace", value: 10, max: 10 },
    { label: "Replying to texts", value: 2, max: 10, text: "slow lol" },
  ],

  times: [
    { label: "Morning", time: "10:00" },
    { label: "4 PM", time: "16:00" },
    { label: "Sunset 6 PM", time: "18:00" },
    { label: "8 PM", time: "20:00" },
  ],
  vibes: ["Beach day", "Sunflower field", "Dinner", "Drive + chai", "Surprise me"],
  monthsAhead: 12,                 // how far ahead the calendar can go
  eventHours: 3,                   // .ics event length

  errors: {
    date: "Pick a date. Even the safety car needs a schedule.",
    time: "Pick a time. “Whenever” isn't on the race calendar.",
    vibe: "Pick a vibe. “Surprise me” counts.",
  },

  // Your WhatsApp number with country code, no + (e.g. "919876543210").
  // Leave "" and WhatsApp will ask her to pick the chat.
  whatsappNumber: "",

  // Telegram notification. PASTE YOUR VALUES HERE.
  // Warning: on a static site anyone can read this token in the page source.
  // Revoke it in @BotFather (/revoke) after the birthday.
  telegram: {
    botToken: "PASTE_BOT_TOKEN_HERE",
    chatId: "PASTE_CHAT_ID_HERE",
  },
};

/* ========================================================= */

(() => {
  "use strict";

  document.documentElement.classList.add("js");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pad = (n) => String(n).padStart(2, "0");
  const IST_OFFSET = 330 * 60 * 1000; // Asia/Kolkata = UTC+05:30, no daylight saving

  /* ---------- Test hooks: ?now=2026-12-25T00:00:05%2B05:30&bday=2000-12-25&mode=A ---------- */
  const qs = new URLSearchParams(location.search);
  const fakeNow = qs.get("now") ? Date.parse(qs.get("now")) : NaN;
  const clockOffset = Number.isNaN(fakeNow) ? 0 : fakeNow - Date.now();
  const now = () => Date.now() + clockOffset;
  if (qs.get("bday")) CONFIG.birthday = qs.get("bday");
  if (qs.get("mode")) CONFIG.unlockMode = qs.get("mode").toUpperCase();

  /* ---------- Text from CONFIG ---------- */
  $$("[data-bind]").forEach((el) => {
    const v = CONFIG[el.dataset.bind];
    if (v) el.textContent = v;
  });

  /* ---------- Birthday maths (all in IST) ---------- */
  // Midnight IST on a given calendar day, as a UTC timestamp
  const istMidnight = (y, m, d) => Date.UTC(y, m - 1, d) - IST_OFFSET;
  const istParts = (ts) => {
    const d = new Date(ts + IST_OFFSET);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  };

  function birthdayInfo() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(CONFIG.birthday || "");
    if (!m) return null;
    const [by, bm, bd] = [+m[1], +m[2], +m[3]];
    const t = now();
    const year = istParts(t).y;
    // most recent birthday (on or before now) and the next one
    const prevYear = t >= istMidnight(year, bm, bd) ? year : year - 1;
    const nextYear = prevYear + 1;
    // for 30 days after her birthday the page stays open and celebrates it;
    // after that it looks ahead to the next one
    const celebrating = t - istMidnight(prevYear, bm, bd) < 30 * 864e5;
    const target = celebrating ? prevYear : nextYear;
    return { unlockAt: istMidnight(target, bm, bd), age: target - by, year: target, month: bm, day: bd };
  }
  const bday = birthdayInfo();

  /* ---------- Super licence ---------- */
  const carNumber = bday && bday.age > 0 && bday.age < 100 ? bday.age : 1;
  $("#driverNumber").textContent = carNumber;
  $$(".car-num, .car-num-text").forEach((t) => { t.textContent = carNumber; });
  $("#licenceNo").textContent = `BDAY-${bday ? bday.year : new Date(now()).getFullYear()}`;

  const statsEl = $("#stats");
  CONFIG.stats.forEach((s) => {
    const row = document.createElement("div");
    const max = s.max || 10;
    const ratio = s.value / max;
    row.className = "stat-row" + (ratio > 1 ? " over" : "") + (s.text ? " slow" : "");
    row.innerHTML =
      `<span class="stat-name"></span><span class="stat-val"></span>` +
      `<span class="stat-track" role="img"><span class="stat-fill"></span></span>`;
    $(".stat-name", row).textContent = s.label;
    $(".stat-val", row).textContent = s.text || `${s.value}/${max}`;
    $(".stat-track", row).setAttribute("aria-label", `${s.label}: ${s.text || `${s.value} out of ${max}`}`);
    row.dataset.fill = String(Math.min(ratio, 1.12) * 100);
    statsEl.appendChild(row);
  });
  function fillStats() {
    $$(".stat-row", statsEl).forEach((r, i) => {
      setTimeout(() => { $(".stat-fill", r).style.width = `${r.dataset.fill}%`; }, reduced.matches ? 0 : i * 120);
    });
  }

  /* ---------- Flow: lock → lights → page ---------- */
  const lockEl = $("#lock");
  const startEl = $("#start");
  const app = $("#app");
  let pageOpened = false;

  function openPage() {
    if (pageOpened) return;
    pageOpened = true;
    app.inert = false;
    document.body.classList.remove("no-scroll");
    startEl.classList.add("leaving");
    setTimeout(() => { startEl.hidden = true; }, reduced.matches ? 0 : 900);
    window.scrollTo(0, 0);
    observeOnce($("#stats"), fillStats);
    startMotion();
  }

  function showStart() {
    lockEl.hidden = true;
    startEl.hidden = false;
    document.body.classList.add("no-scroll");
    $("#startBtn").focus({ preventScroll: true });
  }

  // Lock screen (mode A, before midnight IST on her birthday)
  let lockTimer = null;
  function showLock() {
    lockEl.hidden = false;
    document.body.classList.add("no-scroll");
    const d = new Date(bday.unlockAt + IST_OFFSET);
    $("#lockSub").textContent = `Lights out at 00:00 IST, ${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
    const tick = () => {
      const left = Math.max(0, bday.unlockAt - now());
      const s = Math.floor(left / 1000);
      $("#cdDays").textContent = pad(Math.floor(s / 86400));
      $("#cdHours").textContent = pad(Math.floor((s % 86400) / 3600));
      $("#cdMins").textContent = pad(Math.floor((s % 3600) / 60));
      $("#cdSecs").textContent = pad(s % 60);
      if (left <= 0) {
        clearInterval(lockTimer);
        showStart();
      }
    };
    tick();
    lockTimer = setInterval(tick, 250);
  }

  const locked = CONFIG.unlockMode === "A" && bday && now() < bday.unlockAt;
  window.__f1 = { locked, bday, now }; // handy for testing in the console
  if (locked) showLock();
  else showStart();

  /* ---------- Lights out sequence ---------- */
  const pods = $$(".pod");
  let soundOn = !!CONFIG.sound;
  let audio = null;
  const soundBtn = $("#soundBtn");
  const syncSoundBtn = () => {
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundBtn.textContent = `Sound: ${soundOn ? "on" : "off"}`;
  };
  syncSoundBtn();
  soundBtn.addEventListener("click", () => { soundOn = !soundOn; syncSoundBtn(); });

  function beep(freq, ms) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "square";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.06, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + ms / 1000);
    } catch { /* no audio, no problem */ }
  }

  let running = false;
  $("#startBtn").addEventListener("click", () => {
    if (running) return;
    running = true;
    if (soundOn) { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume && audio.resume(); }
    const btn = $("#startBtn");
    btn.disabled = true;
    btn.textContent = "Engines on…";
    $("#startSub").textContent = "Five lights. Hold your breath.";

    const step = reduced.matches ? 450 : 900;
    pods.forEach((p, i) => setTimeout(() => { p.classList.add("on"); beep(440, 160); }, step * (i + 1)));
    const hold = step * 5 + 700 + Math.random() * 1600; // real starts wait a random moment
    setTimeout(() => {
      pods.forEach((p) => p.classList.remove("on"));
      beep(880, 380);
      const title = $("#startTitle");
      title.textContent = "Lights out and away we go!";
      $(".start-title").classList.add("go");
      $("#startSub").textContent = "Happy birthday, " + CONFIG.herName + ".";
      setTimeout(openPage, reduced.matches ? 400 : 1400);
    }, hold);
  });
  $("#skipBtn").addEventListener("click", openPage);

  /* ---------- Reveal-on-scroll helper ---------- */
  function observeOnce(el, fn) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { threshold: 0.35 });
    io.observe(el);
  }

  /* ---------- Podium: confetti + champagne + crackers ---------- */
  function celebrate() {
    if (reduced.matches) return;
    FX.fireworks(6, 1400);
    setTimeout(confetti, 500);
    champagne();
  }
  $("#sprayBtn").addEventListener("click", () => {
    if (reduced.matches) return;
    champagne();
    confetti();
    FX.fireworks(3, 800);
  });

  function champagne() {
    const box = $("#bubbles");
    const w = box.clientWidth;
    for (let i = 0; i < 36; i++) {
      const b = document.createElement("span");
      b.className = "bubble";
      b.style.left = `${w / 2 + (Math.random() - 0.5) * 70}px`;
      b.style.setProperty("--s", `${4 + Math.random() * 9}px`);
      b.style.setProperty("--x", `${(Math.random() - 0.5) * 220}px`);
      b.style.setProperty("--d", `${1.6 + Math.random() * 1.6}s`);
      b.style.animationDelay = `${Math.random() * 0.6}s`;
      box.appendChild(b);
      setTimeout(() => b.remove(), 4000);
    }
  }

  /* ---------- FX engine: fireworks ("crackers") + confetti on one canvas ---------- */
  const FX = (() => {
    const canvas = $("#confetti");
    const ctx = canvas.getContext("2d");
    const colors = ["#e10600", "#ffffff", "#ff5e62", "#ff9966", "#ffd56b", "#3dd6c6"];
    const pick = () => colors[(Math.random() * colors.length) | 0];
    let w = 0, h = 0, raf = null, pending = 0;
    const rockets = [], sparks = [], bits = [];

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    window.addEventListener("resize", size);
    const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

    // launch a rocket; with x/y it bursts right there (tap-to-launch)
    function launch(x, y) {
      if (sparks.length > 3200) return; // keep phones smooth
      const tx = x ?? w * (0.12 + Math.random() * 0.76);
      const height = y == null ? h * (0.42 + Math.random() * 0.3) : Math.max(60, h + 10 - y);
      rockets.push({
        x: tx,
        y: h + 10,
        vx: y == null ? (Math.random() - 0.5) * 1.4 : 0,
        vy: -Math.sqrt(2 * 0.12 * height),
        c: pick(),
      });
      start();
    }

    function explode(r) {
      const n = 64 + ((Math.random() * 40) | 0);
      const c2 = Math.random() < 0.45 ? pick() : r.c;
      const power = 2.4 + Math.random() * 3;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.12;
        const sp = power * (0.55 + Math.random() * 0.6);
        sparks.push({
          x: r.x, y: r.y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 55 + ((Math.random() * 35) | 0), max: 90,
          c: i % 2 ? r.c : c2, s: 2, g: 0.045, f: 0.975,
          crackle: Math.random() < 0.35, // the twinkly "cracker" sparks
        });
      }
    }

    function loop() {
      ctx.clearRect(0, 0, w, h);

      // rockets climbing, with a little gold tail
      ctx.lineCap = "round";
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy += 0.12; r.x += r.vx; r.y += r.vy;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#ffd56b";
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(r.x - r.vx * 3, r.y - r.vy * 3); ctx.lineTo(r.x, r.y); ctx.stroke();
        if (Math.random() < 0.6) sparks.push({ x: r.x, y: r.y, vx: (Math.random() - 0.5) * 0.6, vy: Math.random() * 0.8, life: 18, max: 18, c: "#ffb36b", s: 1.4, g: 0.02, f: 0.96, crackle: false });
        if (r.vy >= -0.8) { explode(r); rockets.splice(i, 1); }
      }

      // sparks (additive glow)
      ctx.globalCompositeOperation = "lighter";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        const px = p.x, py = p.y;
        p.vx *= p.f; p.vy *= p.f; p.vy += p.g; p.x += p.vx; p.y += p.vy;
        if (--p.life <= 0) { sparks.splice(i, 1); continue; }
        let a = Math.min(1, p.life / (p.max * 0.6));
        if (p.crackle && Math.random() < 0.35) a *= Math.random();
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.c;
        ctx.lineWidth = p.s;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(p.x, p.y); ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";

      // confetti
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (--p.life <= 0 || p.y > h + 40) { bits.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life / 50);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      if (rockets.length || sparks.length || bits.length || pending > 0) raf = requestAnimationFrame(loop);
      else { raf = null; ctx.clearRect(0, 0, w, h); }
    }

    return {
      launchAt(x, y) { launch(x, y); },
      // force = she pressed a button for it, so it plays even with reduced motion
      fireworks(count = 5, spread = 1500, force = false) {
        if (reduced.matches && !force) return;
        for (let i = 0; i < count; i++) {
          pending++;
          setTimeout(() => { pending--; launch(); }, i === 0 ? 0 : Math.random() * spread);
        }
        start();
      },
      confetti(force = false) {
        if (reduced.matches && !force) return;
        const n = w < 500 ? 150 : 240;
        for (let i = 0; i < n; i++) {
          bits.push({
            x: w / 2 + (Math.random() - 0.5) * 80, y: h * 0.45,
            vx: (Math.random() - 0.5) * (w < 500 ? 15 : 22), vy: -Math.random() * 17 - 6,
            s: Math.random() * 7 + 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
            c: pick(), life: 200,
          });
        }
        start();
      },
    };
  })();
  function confetti() { FX.confetti(); }

  /* ---------- Scroll motion: race car, parallax, card tilt, reveals ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  // crowd camera flashes + LED board text
  (function buildStands() {
    const crowd = $("#crowd");
    for (let i = 0; i < 28; i++) {
      const f = document.createElement("span");
      f.className = "flash";
      f.style.left = `${Math.random() * 100}%`;
      f.style.top = `${10 + Math.random() * 80}%`;
      f.style.setProperty("--fd", `${2 + Math.random() * 4}s`);
      f.style.setProperty("--fdel", `${-Math.random() * 6}s`);
      crowd.appendChild(f);
    }
    const name = CONFIG.herName.toUpperCase();
    const led = `HAPPY BIRTHDAY ${name}  ·  LIGHTS OUT  ·  P1 FOREVER  ·  BIRTHDAY GRAND PRIX  · `;
    $("#ledText").textContent = led;
    $("#ledText2").textContent = led;
  })();

  let motionStarted = false;
  function startMotion() {
    if (motionStarted) return;
    motionStarted = true;
    // the sheet draws itself: sun, masts, grandstand, track
    setTimeout(() => $("#scene").classList.add("scene-drawn"), reduced.matches ? 0 : 250);

    const circuit = $("#circuit");
    const car = $("#car");
    const wheels = [$("#wheelR"), $("#wheelF")];
    const wheelPos = [[54, 52], [196, 52]];
    const stands = $("#stands");
    const lane = $("#lane");
    const kerbs = [$("#kerbTop"), $("#kerbBottom")];
    const copy = $("#circuitCopy");
    const finish = $("#finishCopy");
    const fill = $("#progressFill");
    const pcar = $("#progressCar");
    const sections = ["#circuit", "#licence", "#weekend", "#podium", "#party", "#garden", "#build", "#grandprix"].map((s) => $(s));
    const card = $("#licenceCard");
    const stage = $("#licenceStage");

    let lastX = null, speed = 0, fired = false, ticking = false, podiumDone = false;
    const pendingReveals = $$("[data-reveal]");
    let tilt = { x: 0, y: 0 }; // from pointer

    function frame() {
      ticking = false;
      const vh = window.innerHeight;
      const docH = document.documentElement.scrollHeight - vh;
      const y = window.scrollY;

      // top bar race progress + lap counter
      const p = docH > 0 ? clamp(y / docH) : 0;
      fill.style.transform = `scaleX(${p})`;
      const barW = fill.parentElement.clientWidth;
      pcar.style.transform = `translateX(${p * (barW - 38)}px)`;
      let lap = 1;
      sections.forEach((s, i) => { if (s.getBoundingClientRect().top < vh * 0.5) lap = i + 1; });
      $("#lapNow").textContent = lap;

      // backup for the reveal observer: anything already on (or above) the screen is shown
      for (let i = pendingReveals.length - 1; i >= 0; i--) {
        if (pendingReveals[i].getBoundingClientRect().top < vh * 0.92) { reveal(pendingReveals[i]); pendingReveals.splice(i, 1); }
      }
      if (!podiumDone && $("#podiumStage").getBoundingClientRect().top < vh * 0.75) startPodium();

      if (reduced.matches) return;

      // circuit scene: the car's position is tied to scroll
      const rect = circuit.getBoundingClientRect();
      const total = circuit.offsetHeight - vh;
      const cp = total > 0 ? clamp(-rect.top / total) : 0;
      const sceneW = circuit.clientWidth;
      const carW = car.offsetWidth;
      // 1) 0–0.20: the car slides in while it's sketched in ink, then painted
      // 2) 0.20–0.26: parked on the grid, callouts on
      // 3) 0.26–0.86: launches, accelerates through the chequered line and away
      const grid = sceneW * 0.06;
      let x;
      if (cp < 0.2) x = -carW * 1.3 + (1 - Math.pow(1 - cp / 0.2, 3)) * (grid + carW * 1.3);
      else if (cp < 0.26) x = grid;
      else x = grid + Math.pow(clamp((cp - 0.26) / 0.6), 2) * (sceneW + carW * 0.3 - grid);
      car.style.setProperty("--draw", (1 - clamp((cp - 0.01) / 0.15)).toFixed(3));
      car.style.setProperty("--paint", clamp((cp - 0.15) / 0.07).toFixed(3));
      car.style.setProperty("--callouts", (clamp((cp - 0.12) / 0.06) * (1 - clamp((cp - 0.3) / 0.05))).toFixed(3));
      const dx = lastX === null ? 0 : x - lastX;
      lastX = x;
      speed = speed * 0.8 + clamp(Math.abs(dx) / 28) * 0.2;
      car.style.transform = `translateX(${x}px)`;
      car.style.setProperty("--speed", speed.toFixed(3));
      car.style.setProperty("--pitch", `${(-speed * 1.6).toFixed(2)}deg`);
      const scale = carW / 240;
      const deg = (x / (2 * Math.PI * 15 * scale)) * 360;
      wheels.forEach((wEl, i) => wEl.setAttribute("transform", `translate(${wheelPos[i][0]} ${wheelPos[i][1]}) rotate(${deg % 360})`));

      // camera pan / parallax
      stands.style.transform = `translateX(${-cp * 4}%)`;
      lane.style.backgroundPosition = `${-cp * 500}px 0`;
      kerbs.forEach((k) => { k.style.backgroundPosition = `${-cp * 260}px 0`; });
      const copyOut = clamp((cp - 0.22) / 0.1);
      copy.style.opacity = String(1 - copyOut);
      copy.style.transform = `translateY(${-copyOut * 60}px)`;
      // "Happy birthday" appears as the car's nose crosses the chequered line (80% across)
      const past = x + carW * 0.92 - sceneW * 0.8;
      const fin = clamp(past / (sceneW * 0.22));
      finish.style.opacity = String(fin);
      finish.style.transform = `translateY(${(1 - fin) * 20}px) scale(${0.92 + fin * 0.08})`;
      finish.style.setProperty("--fin", fin.toFixed(3));
      if (fin > 0.05) $("#trackFlowers").classList.add("bloom");

      // crackers the moment it crosses the line
      if (past > 0 && !fired && rect.bottom > vh * 0.6) { fired = true; FX.fireworks(7, 1600); }
      if (past < -sceneW * 0.3) fired = false;

      // licence card: swings in as it scrolls into view, then follows her finger
      const sr = stage.getBoundingClientRect();
      const t = clamp(1 - (sr.top - vh * 0.15) / (vh * 0.75));
      const e = 1 - Math.pow(1 - t, 3);
      card.style.setProperty("--rx", `${((1 - e) * 32 + tilt.x).toFixed(2)}deg`);
      card.style.setProperty("--ry", `${((1 - e) * -22 + tilt.y).toFixed(2)}deg`);
      card.style.setProperty("--s", (0.86 + 0.14 * e).toFixed(3));
      card.style.setProperty("--hx", `${(sr.top / vh) * 100}%`);
    }
    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);

    // pointer / touch tilt on the card
    if (!reduced.matches) {
      const setTilt = (e) => {
        const r = card.getBoundingClientRect();
        const nx = clamp((e.clientX - r.left) / r.width) - 0.5;
        const ny = clamp((e.clientY - r.top) / r.height) - 0.5;
        tilt = { x: -ny * 16, y: nx * 20 };
        card.style.setProperty("--mx", `${(nx + 0.5) * 100}%`);
        card.style.setProperty("--my", `${(ny + 0.5) * 100}%`);
        request();
      };
      const resetTilt = () => { tilt = { x: 0, y: 0 }; card.style.setProperty("--mx", "30%"); card.style.setProperty("--my", "20%"); request(); };
      card.addEventListener("pointermove", setTilt);
      card.addEventListener("pointerdown", setTilt);
      card.addEventListener("pointerleave", resetTilt);
      card.addEventListener("pointercancel", resetTilt);
      card.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") resetTilt(); });
    }

    // reveal on scroll (staggered within each group)
    const revealIO = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        reveal(en.target);
        const i = pendingReveals.indexOf(en.target);
        if (i > -1) pendingReveals.splice(i, 1);
      });
    }, { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
    function reveal(el) {
      if (el.classList.contains("is-in")) return;
      const sibs = $$("[data-reveal]", el.parentElement).filter((s) => s.parentElement === el.parentElement);
      el.style.setProperty("--d", `${Math.max(0, sibs.indexOf(el)) * 0.09}s`);
      el.classList.add("is-in");
      revealIO.unobserve(el);
    }
    pendingReveals.forEach((el) => revealIO.observe(el));

    // podium rises, then crackers + confetti + champagne
    function startPodium() {
      if (podiumDone) return;
      podiumDone = true;
      $("#podiumStage").classList.add("is-in");
      setTimeout(celebrate, reduced.matches ? 0 : 1300);
    }
    observeOnce($("#podiumStage"), startPodium);
    frame();
  }

  /* ---------- Fireworks on demand ---------- */
  const skyPad = $("#skyPad");
  function launchInSky(e) {
    const r = skyPad.getBoundingClientRect();
    // a real tap bursts where she tapped; keyboard "clicks" pick a spot
    const tapped = e && e.detail > 0 && e.clientX;
    const x = tapped ? e.clientX : r.left + r.width * (0.2 + Math.random() * 0.6);
    const y = tapped ? e.clientY : r.top + r.height * (0.15 + Math.random() * 0.35);
    FX.launchAt(x, Math.min(y, r.bottom - r.height * 0.3));
    skyPad.classList.add("used");
  }
  skyPad.addEventListener("click", launchInSky);
  $("#oneBtn").addEventListener("click", () => launchInSky());
  $("#finaleBtn").addEventListener("click", () => { FX.fireworks(16, 2600, true); setTimeout(() => FX.confetti(true), 1800); });
  $("#fab").addEventListener("click", () => FX.fireworks(3, 700, true));

  /* ---------- Cake: a round red-velvet cake in 3/4 view ---------- */
  // Geometry in the 300×270 drawing: top ellipse centre, radii, height
  const CK = { cx: 150, cy: 112, rx: 118, ry: 38, H: 82 };
  const rad = (d) => (d * Math.PI) / 180;
  // a point on the cake at angle d (90° = facing her), at radius s, dropped dy
  const pt = (d, s = 1, dy = 0) => [CK.cx + CK.rx * s * Math.cos(rad(d)), CK.cy + CK.ry * s * Math.sin(rad(d)) + dy];
  const arc = (a, b, s = 1, dy = 0) => {
    const n = Math.max(2, Math.ceil(Math.abs(b - a) / 3));
    return Array.from({ length: n + 1 }, (_, i) => pt(a + ((b - a) * i) / n, s, dy));
  };
  const poly = (pts) => pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
  const inGap = (d, w, pad = 0) => !!w && d > w[0] - pad && d < w[1] + pad;
  const CANDLE_DEG = [205, 238, 270, 302, 335];    // five candles along the back
  const LAYERS = [ // the inside, top to bottom: ganache, frosting, red velvet, cream cheese…
    [0, 0.05, "#3a2017"], [0.05, 0.13, "#f6ecdc"], [0.13, 0.37, "#a3172a"], [0.37, 0.45, "#f6ecdc"],
    [0.45, 0.69, "#a3172a"], [0.69, 0.77, "#f6ecdc"], [0.77, 1, "#a3172a"],
  ];
  // deterministic sprinkles so the cake looks the same every time
  const SPRINKLES = Array.from({ length: 34 }, (_, i) => {
    const a = (i * 137.5) % 360, s = 0.25 + ((i * 53) % 60) / 100;
    return { d: a, s, rot: (i * 47) % 180, c: ["#ffb35c", "#e10600", "#f6ecdc"][i % 3] };
  });

  function cakeSVG({ wedge = null, cuts = [], candles = true } = {}) {
    const { cx, cy, rx, ry, H } = CK;
    const out = [];
    out.push(`<defs>
      <linearGradient id="ckFrost" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cdbda2"/><stop offset=".42" stop-color="#f6ecdc"/><stop offset=".55" stop-color="#fff8ec"/><stop offset="1" stop-color="#c8b799"/></linearGradient>
      <linearGradient id="ckGanache" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3324"/><stop offset="1" stop-color="#2c1710"/></linearGradient>
      <radialGradient id="ckShine" cx=".35" cy=".3" r=".6"><stop offset="0" stop-color="rgba(255,255,255,.22)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></radialGradient>
      <pattern id="ckStripe" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="7" height="7" fill="#f6ecdc"/><rect width="3.2" height="7" fill="#e10600"/></pattern>
      <linearGradient id="ckFlame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5e62"/><stop offset=".45" stop-color="#ffb35c"/><stop offset="1" stop-color="#fff3c8"/></linearGradient>
      <clipPath id="ckTopClip"><path d="${topPath(wedge)}"/></clipPath>
    </defs>`);

    // plate + soft shadow
    out.push(`<ellipse cx="${cx}" cy="${cy + H + 6}" rx="${rx + 24}" ry="${ry + 12}" fill="#17181d" stroke="#edeae3" stroke-width="1"/>`);
    out.push(`<ellipse cx="${cx}" cy="${cy + H + 4}" rx="${rx + 12}" ry="${ry + 6}" fill="none" stroke="rgba(237,234,227,.22)"/>`);
    out.push(`<ellipse cx="${cx}" cy="${cy + H + 2}" rx="${rx + 2}" ry="${ry + 2}" fill="rgba(0,0,0,.55)"/>`);

    // frosted side wall (front half), with a gap where the slice was
    const ranges = wedge ? [[0, wedge[0]], [wedge[1], 180]] : [[0, 180]];
    ranges.forEach(([a, b]) => {
      out.push(`<polygon points="${poly([...arc(a, b), ...arc(b, a, 1, H)])}" fill="url(#ckFrost)" stroke="#edeae3" stroke-width=".8"/>`);
    });

    // the cut faces: red velvet layers, visible through the gap
    if (wedge) {
      [wedge[1], wedge[0]].forEach((d) => {
        const p = pt(d);
        LAYERS.forEach(([f1, f2, col]) => {
          out.push(`<polygon points="${poly([[cx, cy + f1 * H], [p[0], p[1] + f1 * H], [p[0], p[1] + f2 * H], [cx, cy + f2 * H]])}" fill="${col}"/>`);
        });
        // crumb texture on the sponge
        for (let i = 0; i < 18; i++) {
          const t = ((i * 37) % 100) / 100, f = 0.15 + ((i * 61) % 80) / 100;
          if (f > 0.98) continue;
          out.push(`<circle cx="${(cx + (p[0] - cx) * t).toFixed(1)}" cy="${(cy + (p[1] - cy) * t + f * H).toFixed(1)}" r=".9" fill="rgba(0,0,0,.25)"/>`);
        }
        out.push(`<polygon points="${poly([[cx, cy], p, [p[0], p[1] + H], [cx, cy + H]])}" fill="none" stroke="#edeae3" stroke-width=".8"/>`);
      });
    }

    // piped border at the base
    for (let d = 0; d <= 180; d += 9) {
      if (inGap(d, wedge, 3)) continue;
      const [x, y] = pt(d, 1, H);
      out.push(`<circle cx="${x.toFixed(1)}" cy="${(y - 1).toFixed(1)}" r="4.4" fill="#f6ecdc" stroke="rgba(0,0,0,.18)" stroke-width=".8"/>`);
    }

    // ganache top
    out.push(`<path d="${topPath(wedge)}" fill="url(#ckGanache)" stroke="#edeae3" stroke-width=".8"/>`);
    out.push(`<path d="${topPath(wedge)}" fill="url(#ckShine)"/>`);

    // ganache drips down the front
    ranges.forEach(([a, b]) => {
      out.push(`<polyline points="${poly(arc(a, b))}" fill="none" stroke="#3a2017" stroke-width="5" stroke-linecap="round"/>`);
    });
    for (let d = 8; d <= 172; d += 11) {
      if (inGap(d, wedge, 5)) continue;
      const [x, y] = pt(d);
      const len = 8 + ((d * 37) % 17) + (d % 3) * 7;
      out.push(`<rect x="${(x - 3.6).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="7.2" height="${len}" rx="3.6" fill="#3a2017"/>`);
    }

    // her name piped on top + sprinkles (clipped to the top, so the cut cuts them too)
    out.push(`<g clip-path="url(#ckTopClip)">`);
    out.push(`<text x="0" y="0" transform="translate(${cx} ${cy + 16}) scale(1 .36)" text-anchor="middle" font-family="Big Shoulders Display, Arial Narrow, sans-serif" font-weight="900" font-size="66" fill="#f6ecdc" letter-spacing="4">${escapeXml(CONFIG.herName.toUpperCase())}</text>`);
    SPRINKLES.forEach((s) => {
      const [x, y] = pt(s.d, s.s);
      out.push(`<rect x="${(x - 2.5).toFixed(1)}" y="${(y - 0.8).toFixed(1)}" width="5" height="1.6" rx=".8" fill="${s.c}" transform="rotate(${s.rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`);
    });
    out.push(`</g>`);

    // cream rosettes around the rim (back half first, so candles sit in front of them)
    const rosette = (d) => {
      const [x, y] = pt(d, 0.9);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.8" fill="#f6ecdc" stroke="rgba(0,0,0,.2)" stroke-width=".7"/><circle cx="${(x - 1.2).toFixed(1)}" cy="${(y - 1.4).toFixed(1)}" r="1.6" fill="#fff"/>`;
    };
    for (let d = 180; d < 360; d += 22.5) out.push(rosette(d));

    // candles (back to front)
    if (candles) {
      CANDLE_DEG.map((d) => pt(d, 0.6)).sort((a, b) => a[1] - b[1]).forEach(([x, y]) => {
        const top = y - 38;
        out.push(`<g class="candle">
          <rect x="${(x - 3.5).toFixed(1)}" y="${top.toFixed(1)}" width="7" height="38" rx="1.5" fill="url(#ckStripe)" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>
          <path d="M${x.toFixed(1)} ${top.toFixed(1)} v-5" stroke="#111" stroke-width="1.4"/>
          <path class="flame" d="M${x.toFixed(1)} ${(top - 24).toFixed(1)} C${(x + 5.5).toFixed(1)} ${(top - 15).toFixed(1)} ${(x + 5.5).toFixed(1)} ${(top - 9).toFixed(1)} ${x.toFixed(1)} ${(top - 5).toFixed(1)} C${(x - 5.5).toFixed(1)} ${(top - 9).toFixed(1)} ${(x - 5.5).toFixed(1)} ${(top - 15).toFixed(1)} ${x.toFixed(1)} ${(top - 24).toFixed(1)} Z"/>
        </g>`);
      });
    }
    for (let d = 0; d <= 180; d += 22.5) if (!inGap(d, wedge, 4)) out.push(rosette(d));

    // knife marks
    cuts.forEach((d) => {
      const p = pt(d);
      out.push(`<path class="cut-mark" d="M${cx} ${cy} L${p[0].toFixed(1)} ${p[1].toFixed(1)} L${p[0].toFixed(1)} ${(p[1] + H).toFixed(1)}"/>`);
    });
    return out.join("");
  }
  function topPath(wedge) {
    const { cx, cy, rx, ry } = CK;
    if (!wedge) return `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
    return `M${cx} ${cy} L${poly(arc(wedge[1], wedge[0] + 360)).replace(/ /g, " L")} Z`;
  }
  function escapeXml(s) { return String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]); }

  // her slice on its own plate: the cut face shows the layers
  (function drawSlice() {
    const tipT = [22, 54], backT = [136, 38], tipB = [22, 96], backB = [136, 84];
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const parts = [];
    // outer frosted back (the curved outside of the slice)
    parts.push(`<path d="M136 38 C143 35 148 31 152 27 L152 73 C148 77 143 81 136 84 Z" fill="url(#slFrost)" stroke="#edeae3" stroke-width=".8"/>`);
    parts.push(`<path d="M136 38 C143 35 148 31 152 27" stroke="#3a2017" stroke-width="4" fill="none" stroke-linecap="round"/>`);
    parts.push(`<rect x="141" y="33" width="5" height="14" rx="2.5" fill="#3a2017"/><rect x="147" y="29" width="5" height="9" rx="2.5" fill="#3a2017"/>`);
    // top (ganache) sliver
    parts.push(`<path d="M22 54 L152 27 L136 38 Z" fill="#3a2017" stroke="#edeae3" stroke-width=".8"/>`);
    // cut face, layer by layer
    LAYERS.forEach(([f1, f2, col]) => {
      const a = lerp(tipT, tipB, f1), b = lerp(backT, backB, f1), c = lerp(backT, backB, f2), d = lerp(tipT, tipB, f2);
      parts.push(`<polygon points="${poly([a, b, c, d])}" fill="${col}"/>`);
    });
    for (let i = 0; i < 22; i++) {
      const t = ((i * 37) % 100) / 100, f = 0.16 + ((i * 61) % 80) / 100;
      if (f > 0.97) continue;
      const top = lerp(tipT, backT, t), bot = lerp(tipB, backB, t), p = lerp(top, bot, f);
      parts.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1" fill="rgba(0,0,0,.25)"/>`);
    }
    parts.push(`<polygon points="${poly([tipT, backT, backB, tipB])}" fill="none" stroke="#edeae3" stroke-width=".8"/>`);
    parts.push(`<circle cx="120" cy="38" r="4" fill="#f6ecdc"/><circle cx="118.8" cy="36.6" r="1.3" fill="#fff"/>`);
    $("#sliceArt").innerHTML = parts.join("");
  })();

  const cake = {
    stage: $("#cakeStage"),
    svg: $("#cakeSvg"),
    plate: $("#slicePlate"),
    knife: $("#knife"),
    msg: $("#cakeMsg"),
    blowBtn: $("#blowBtn"),
    micBtn: $("#micBtn"),
    cutBtn: $("#cutBtn"),
    resetBtn: $("#cakeReset"),
    state: "lit",          // lit → blown → cut1 → served
    cuts: [],
  };
  const renderCake = (opts) => { cake.svg.innerHTML = cakeSVG(opts); };
  renderCake();

  const cakeText = {
    lit: "Five candles, like the five start lights. Make a wish.",
    blown: "Lights out! Now cut the cake: swipe down across the front with the knife.",
    cut1: "One more cut and you've got a slice.",
    narrow: "Make the slice a little wider.",
    first: "Blow out the candles first.",
    served: `First slice is yours. Save the second one for ${CONFIG.myName}.`,
  };
  const say = (t) => { cake.msg.textContent = t; };

  function blowOut() {
    if (cake.state !== "lit") return;
    stopMic();
    cake.state = "blown";
    cake.stage.classList.add("blown", "cutting");
    const W = cake.stage.clientWidth, Hs = cake.svg.getBoundingClientRect().height;
    CANDLE_DEG.forEach((d, i) => {
      const [x, y] = pt(d, 0.6);
      const s = document.createElement("span");
      s.className = "smoke-wisp";
      s.style.left = `${(x / 300) * W}px`;
      s.style.top = `${((y - 66) / 270) * Hs}px`;
      s.style.setProperty("--sx", `${(i % 2 ? 1 : -1) * (4 + Math.random() * 8)}px`);
      s.style.animationDelay = `${i * 0.06}s`;
      cake.stage.appendChild(s);
      setTimeout(() => s.remove(), 3000);
    });
    say(cakeText.blown);
    cake.blowBtn.hidden = true;
    cake.micBtn.hidden = true;
    cake.cutBtn.hidden = false;
  }
  cake.blowBtn.addEventListener("click", blowOut);

  // Blow into the phone: the flames lean with her breath, then go out
  let mic = null;
  cake.micBtn.addEventListener("click", async () => {
    if (mic || cake.state !== "lit") return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say("This browser can't use the microphone. Tap the button instead."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      let loud = 0;
      mic = { stream, ctx, timer: null, giveUp: null };
      cake.stage.dataset.wind = "";
      say("Listening… blow on the bottom of your phone.");
      mic.timer = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        cake.stage.style.setProperty("--wind", clamp(rms * 5).toFixed(2));
        loud = rms > 0.11 ? loud + 1 : 0;
        if (loud >= 4) blowOut();
      }, 50);
      mic.giveUp = setTimeout(() => {
        if (cake.state === "lit") { stopMic(); say("Didn't catch that. Tap “Blow out the candles” instead."); }
      }, 20000);
    } catch {
      stopMic();
      say("Microphone is blocked. Tap “Blow out the candles” instead.");
    }
  });
  function stopMic() {
    if (!mic) return;
    clearInterval(mic.timer);
    clearTimeout(mic.giveUp);
    mic.stream.getTracks().forEach((t) => t.stop());
    mic.ctx.close && mic.ctx.close();
    mic = null;
    delete cake.stage.dataset.wind;
    cake.stage.style.removeProperty("--wind");
  }

  // The knife: swipe down across the front of the cake; each swipe cuts centre → edge
  let stroke = null;
  const stagePoint = (e) => { const r = cake.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const moveKnife = (p) => { cake.knife.style.transform = `translate(${p.x}px, ${p.y}px) rotate(8deg)`; };
  cake.stage.addEventListener("pointerdown", (e) => {
    if (cake.state === "served") return;
    if (cake.state === "lit") { say(cakeText.first); return; }
    const p = stagePoint(e);
    stroke = { minY: p.y, maxY: p.y, xs: [p.x] };
    cake.stage.setPointerCapture(e.pointerId);
    cake.knife.classList.add("on");
    moveKnife(p);
  });
  cake.stage.addEventListener("pointermove", (e) => {
    if (cake.state === "lit" || cake.state === "served") return;
    const p = stagePoint(e);
    if (e.pointerType === "mouse") { cake.knife.classList.add("on"); moveKnife(p); }
    if (!stroke) return;
    moveKnife(p);
    stroke.minY = Math.min(stroke.minY, p.y);
    stroke.maxY = Math.max(stroke.maxY, p.y);
    stroke.xs.push(p.x);
  });
  const endStroke = (e) => {
    if (!stroke) return;
    const Hs = cake.svg.getBoundingClientRect().height;
    const xs = stroke.xs.slice().sort((a, b) => a - b);
    const x = xs[Math.floor(xs.length / 2)];
    const long = stroke.maxY - stroke.minY > Hs * 0.3;
    stroke = null;
    if (e.pointerType !== "mouse") cake.knife.classList.remove("on");
    if (long) cutAtX(x);
  };
  cake.stage.addEventListener("pointerup", endStroke);
  cake.stage.addEventListener("pointercancel", endStroke);
  cake.stage.addEventListener("pointerleave", () => { if (!stroke) cake.knife.classList.remove("on"); });

  // screen x → angle on the front of the cake
  function cutAtX(xPx) {
    const W = cake.stage.clientWidth;
    const xs = (xPx / W) * 300;
    const deg = (Math.acos(clamp((xs - CK.cx) / (CK.rx * 0.95), -1, 1)) * 180) / Math.PI;
    cutAt(clamp(deg, 28, 152));
  }
  function cutAt(deg) {
    if (cake.state === "cut1" && Math.abs(deg - cake.cuts[0]) < 22) { say(cakeText.narrow); return; }
    cake.cuts.push(deg);
    if (cake.state === "blown") {
      cake.state = "cut1";
      renderCake({ cuts: cake.cuts });
      say(cakeText.cut1);
    } else if (cake.state === "cut1") {
      renderCake({ cuts: cake.cuts });
      const w = [Math.min(...cake.cuts), Math.max(...cake.cuts)];
      setTimeout(() => serve(w), 380);
    }
  }

  function serve(w) {
    cake.state = "served";
    renderCake({ wedge: w, candles: false });
    // the slice travels from the gap to its plate
    const mid = pt((w[0] + w[1]) / 2, 0.6, CK.H * 0.5);
    cake.plate.style.setProperty("--fromX", `${((mid[0] / 300) * 100 - 72).toFixed(1)}%`);
    cake.plate.classList.remove("served");
    void cake.plate.offsetWidth;
    cake.plate.classList.add("served");
    cake.knife.classList.remove("on");
    cake.stage.classList.remove("cutting");
    cake.stage.classList.add("done");
    say(cakeText.served);
    cake.cutBtn.hidden = true;
    cake.resetBtn.hidden = false;
    FX.fireworks(6, 1500, true);
    setTimeout(() => FX.confetti(true), 500);
  }

  cake.cutBtn.addEventListener("click", () => {
    if (cake.state === "blown") { cutAt(70); setTimeout(() => cutAt(112), 450); }
    else if (cake.state === "cut1") cutAt(cake.cuts[0] < 90 ? cake.cuts[0] + 40 : cake.cuts[0] - 40);
  });

  cake.resetBtn.addEventListener("click", () => {
    cake.cuts = [];
    cake.state = "lit";
    renderCake();
    cake.plate.classList.remove("served");
    cake.stage.classList.remove("blown", "done", "cutting");
    say(cakeText.lit);
    cake.blowBtn.hidden = false;
    cake.micBtn.hidden = false;
    cake.cutBtn.hidden = true;
    cake.resetBtn.hidden = true;
  });

  /* ---------- Sunflowers: drawn with the golden angle ---------- */
  const GOLDEN = 137.508; // degrees between consecutive seeds
  const petalPath = (r0, L, w) =>
    `M0 ${-r0} C${w} ${-r0 - L * 0.3} ${w * 0.7} ${-r0 - L * 0.85} 0 ${-r0 - L} C${-w * 0.7} ${-r0 - L * 0.85} ${-w} ${-r0 - L * 0.3} 0 ${-r0} Z`;
  const seedColor = (t) => {
    // dark centre → warm outer seeds
    const a = [58, 30, 14], b = [138, 88, 32];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
  };

  // a small sunflower head (for planting + the finish line)
  function smallFlowerSVG() {
    const out = [`<svg viewBox="-42 -42 84 84">`];
    for (let i = 0; i < 13; i++) out.push(`<path d="${petalPath(11, 24, 8)}" fill="#e39a0b" transform="rotate(${i * (360 / 13) + 14})"/>`);
    for (let i = 0; i < 21; i++) out.push(`<path d="${petalPath(11, 27, 7)}" fill="#ffc21a" stroke="#c97c00" stroke-width=".5" transform="rotate(${i * (360 / 21)})"/>`);
    out.push(`<circle r="14" fill="#2b170e"/>`);
    for (let i = 0; i < 60; i++) {
      const r = 1.72 * Math.sqrt(i + 0.5), t = rad(i * GOLDEN);
      out.push(`<circle cx="${(r * Math.cos(t)).toFixed(2)}" cy="${(r * Math.sin(t)).toFixed(2)}" r="${(0.7 + (i / 60) * 0.6).toFixed(2)}" fill="${seedColor(i / 60)}"/>`);
    }
    out.push(`</svg>`);
    return out.join("");
  }
  const SMALL_FLOWER = smallFlowerSVG();

  /* ---------- The flower library: seven flowers, drawn by hand in SVG ---------- */
  const PAL = {
    tulip: [["#e0243a", "#ff6b7a", "#9e1428"], ["#ff6fa3", "#ffb3cd", "#c9447a"], ["#ffc21a", "#ffe485", "#d98e00"], ["#8b5cf6", "#c4a8ff", "#5b36b8"], ["#ff7a3d", "#ffb08a", "#c9531c"], ["#f6ecdc", "#ffffff", "#cdbda2"]],
    rose: [["#d0122e", "#ef4a5e", "#7d0a1d"], ["#ff7aa2", "#ffc2d4", "#c94a76"], ["#ff9e7a", "#ffd0b8", "#d9684a"], ["#f6ecdc", "#ffffff", "#c9b9a0"]],
    hibiscus: [["#ff4f8b", "#ffb3cd", "#b01350"], ["#e0243a", "#ff8a8a", "#7d0a1d"], ["#ff7a3d", "#ffc08a", "#c03a12"]],
  };
  const tulipSVG = ([b, l, d]) => `<svg viewBox="-40 -44 80 84">
    <path d="M-15 8 C-19 -14 -8 -32 0 -34 C8 -32 19 -14 15 8 C9 16 -9 16 -15 8Z" fill="${d}"/>
    <path d="M-3 14 C-22 10 -25 -18 -12 -33 C-5 -20 0 -5 -3 14Z" fill="${b}"/>
    <path d="M3 14 C22 10 25 -18 12 -33 C5 -20 0 -5 3 14Z" fill="${b}"/>
    <path d="M0 16 C-13 12 -13 -14 0 -28 C13 -14 13 12 0 16Z" fill="${l}"/>
    <path d="M-4 8 C-7 -4 -6 -14 -1 -22" stroke="rgba(255,255,255,.5)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  const rosePetal = (r) => `M0 0 C${r * 0.75} ${-r * 0.25} ${r * 0.7} ${-r} 0 ${-r} C${-r * 0.7} ${-r} ${-r * 0.75} ${-r * 0.25} 0 0Z`;
  const roseSVG = ([b, l, d]) => {
    const o = [`<svg viewBox="-40 -40 80 80">`];
    for (let i = 0; i < 6; i++) o.push(`<path d="${rosePetal(34)}" fill="${d}" stroke="rgba(0,0,0,.18)" stroke-width=".8" transform="rotate(${i * 60 + 10})"/>`);
    for (let i = 0; i < 5; i++) o.push(`<path d="${rosePetal(25)}" fill="${b}" stroke="rgba(0,0,0,.15)" stroke-width=".8" transform="rotate(${i * 72 + 40})"/>`);
    for (let i = 0; i < 4; i++) o.push(`<path d="${rosePetal(16)}" fill="${l}" stroke="rgba(0,0,0,.12)" stroke-width=".7" transform="rotate(${i * 90 + 20})"/>`);
    o.push(`<path d="M0 -1 C4 -4 7 0 5 4 C2 8 -5 7 -6 1 C-7 -6 1 -10 7 -7" fill="none" stroke="${d}" stroke-width="1.8" stroke-linecap="round"/></svg>`);
    return o.join("");
  };
  const daisySVG = () => {
    const o = [`<svg viewBox="-40 -40 80 80">`];
    for (let i = 0; i < 18; i++) o.push(`<ellipse cx="0" cy="-19" rx="4.6" ry="14" fill="#ffffff" stroke="#d9d4c7" stroke-width=".6" transform="rotate(${i * 20})"/>`);
    o.push(`<circle r="9" fill="#ffc21a" stroke="#d98e00" stroke-width=".8"/>`);
    for (let i = 0; i < 21; i++) { const r = 1.8 * Math.sqrt(i + 0.5), t = rad(i * GOLDEN); o.push(`<circle cx="${(r * Math.cos(t)).toFixed(1)}" cy="${(r * Math.sin(t)).toFixed(1)}" r=".8" fill="#c97c00"/>`); }
    o.push(`</svg>`);
    return o.join("");
  };
  const hibiscusSVG = ([b, l, d], k) => {
    const o = [`<svg viewBox="-42 -42 84 84"><defs><radialGradient id="hib${k}" r=".75"><stop offset=".1" stop-color="${d}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${l}"/></radialGradient></defs>`];
    for (let i = 0; i < 5; i++) {
      o.push(`<g transform="rotate(${i * 72})"><path d="M0 0 C20 -6 32 -26 15 -38 C6 -42 -6 -42 -15 -38 C-32 -26 -20 -6 0 0Z" fill="url(#hib${k})" stroke="rgba(0,0,0,.15)" stroke-width=".7"/>
        <path d="M0 -4 V-30 M0 -12 L-7 -26 M0 -12 L7 -26" stroke="${d}" stroke-width=".7" opacity=".6"/></g>`);
    }
    o.push(`<circle r="6" fill="${d}"/><path d="M0 0 C3 -10 8 -18 13 -26" stroke="#ffe07a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="13" cy="-27" r="2.6" fill="#ffc21a"/><circle cx="16" cy="-24" r="1.6" fill="#ffc21a"/><circle cx="10" cy="-29" r="1.6" fill="#ffc21a"/></svg>`);
    return o.join("");
  };
  const lavenderSVG = () => {
    const o = [`<svg viewBox="-16 -62 32 124"><path d="M0 62 V-58" stroke="#6f8f4a" stroke-width="1.6"/>`];
    const tones = ["#8e6bd6", "#b39af0", "#6a4bb0"];
    for (let i = 0; i < 15; i++) {
      const y = -56 + i * 6.2, sp = 2.5 + i * 0.18;
      o.push(`<ellipse cx="${-sp}" cy="${y}" rx="3.2" ry="5" fill="${tones[i % 3]}" transform="rotate(-24 ${-sp} ${y})"/>`);
      o.push(`<ellipse cx="${sp}" cy="${y + 2}" rx="3.2" ry="5" fill="${tones[(i + 1) % 3]}" transform="rotate(24 ${sp} ${y + 2})"/>`);
    }
    o.push(`</svg>`);
    return o.join("");
  };
  const frangipaniSVG = () => {
    const o = [`<svg viewBox="-40 -40 80 80"><defs><radialGradient id="frg" r=".7"><stop offset=".08" stop-color="#ffc21a"/><stop offset=".42" stop-color="#fff3c8"/><stop offset="1" stop-color="#ffffff"/></radialGradient></defs>`];
    for (let i = 0; i < 5; i++) o.push(`<path d="M0 0 C11 -4 20 -19 11 -32 C4 -38 -7 -34 -7 -23 C-7 -12 -3 -5 0 0Z" fill="url(#frg)" stroke="#e6dcc4" stroke-width=".8" transform="rotate(${i * 72})"/>`);
    o.push(`<circle r="3" fill="#f2a20c"/></svg>`);
    return o.join("");
  };

  // name, plural, colour variants, head drawing, size, where the stem meets the head
  const FLOWERS = {
    sunflower: { name: "Sunflower", plural: "sunflowers", n: 1, draw: () => SMALL_FLOWER, size: 1.15, w: 1, h: 1, anchor: 0.22, leaf: "broad" },
    tulip: { name: "Tulip", plural: "tulips", n: PAL.tulip.length, draw: (v) => tulipSVG(PAL.tulip[v]), size: 0.95, w: 0.95, h: 1, anchor: 0.29, leaf: "blade" },
    rose: { name: "Rose", plural: "roses", n: PAL.rose.length, draw: (v) => roseSVG(PAL.rose[v]), size: 0.95, w: 1, h: 1, anchor: 0.32, leaf: "broad" },
    daisy: { name: "Daisy", plural: "daisies", n: 1, draw: daisySVG, size: 0.85, w: 1, h: 1, anchor: 0.3, leaf: "thin" },
    hibiscus: { name: "Hibiscus", plural: "hibiscus", n: PAL.hibiscus.length, draw: (v) => hibiscusSVG(PAL.hibiscus[v], v), size: 1.1, w: 1, h: 1, anchor: 0.35, leaf: "broad" },
    lavender: { name: "Lavender", plural: "lavender sprigs", n: 1, draw: lavenderSVG, size: 1, w: 0.34, h: 1.35, anchor: 0.02, leaf: "none" },
    frangipani: { name: "Frangipani", plural: "frangipani", n: 1, draw: frangipaniSVG, size: 0.85, w: 1, h: 1, anchor: 0.3, leaf: "broad" },
  };
  const KINDS = Object.keys(FLOWERS);
  const headCache = {};
  const headSVG = (kind, v) => (headCache[kind + v] ??= FLOWERS[kind].draw(v));
  const randKind = () => KINDS[(Math.random() * KINDS.length) | 0];
  const randVariant = (kind) => (Math.random() * FLOWERS[kind].n) | 0;

  // a flower that grows out of the ground at (x, y)
  function makeSprout(x, y, scale, delay = 0, kind = "sunflower", v = randVariant(kind)) {
    const F = FLOWERS[kind];
    const s = document.createElement("span");
    s.className = `sprout leaf-${F.leaf}`;
    const stem = Math.round((46 + Math.random() * 26) * scale);
    const head = 38 * scale * F.size;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.zIndex = String(Math.round(y));
    s.style.setProperty("--stem", `${stem}px`);
    s.style.setProperty("--hw", `${Math.round(head * F.w)}px`);
    s.style.setProperty("--hh", `${Math.round(head * F.h)}px`);
    s.style.setProperty("--anchor", F.anchor);
    s.style.setProperty("--d", `${delay}s`);
    s.innerHTML = `<span class="stem"><i class="leaf l"></i><i class="leaf r"></i></span><span class="head">${headSVG(kind, v)}</span>`;
    return s;
  }

  // Detail C: the big plan-view sunflower
  const SEEDS = 377; // a Fibonacci number
  (function drawBigFlower() {
    const svg = $("#bigFlower");
    const o = [];
    o.push(`<defs><linearGradient id="petalGrad" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f2a20c"/><stop offset=".6" stop-color="#ffc21a"/><stop offset="1" stop-color="#ffe07a"/></linearGradient></defs>`);
    // construction lines, like a drawing
    o.push(`<g class="guide">
      <circle r="66" stroke-dasharray="3 4"/><circle r="158" stroke-dasharray="3 4"/>
      <path d="M-168 0 H168 M0 -168 V168"/>
      <path d="M0 0 L150 0"/><path d="M0 0 L${(150 * Math.cos(rad(GOLDEN))).toFixed(1)} ${(-150 * Math.sin(rad(GOLDEN))).toFixed(1)}"/>
      <path class="angle-arc" d="M40 0 A40 40 0 0 0 ${(40 * Math.cos(rad(GOLDEN))).toFixed(1)} ${(-40 * Math.sin(rad(GOLDEN))).toFixed(1)}"/>
    </g>`);
    // petals: an outer ring of 34 and an inner ring of 21 (both Fibonacci numbers)
    o.push(`<g class="petals">`);
    for (let i = 0; i < 21; i++) o.push(`<g transform="rotate(${(i * 360) / 21 + 8})"><path class="petal back" style="--d:${(i * 0.025).toFixed(3)}s" d="${petalPath(60, 92, 24)}"/></g>`);
    for (let i = 0; i < 34; i++) o.push(`<g transform="rotate(${(i * 360) / 34})"><path class="petal" style="--d:${(0.2 + i * 0.02).toFixed(3)}s" d="${petalPath(60, 100, 15)}"/><path class="petal-rib" style="--d:${(0.2 + i * 0.02).toFixed(3)}s" d="M0 -64 V-150"/></g>`);
    o.push(`</g>`);
    o.push(`<circle r="68" fill="#24130b"/>`);
    // seeds: each one 137.5° from the last
    o.push(`<g class="seeds">`);
    for (let i = 0; i < SEEDS; i++) {
      const r = 3.35 * Math.sqrt(i + 0.5), t = rad(i * GOLDEN);
      o.push(`<circle class="seed" style="--i:${i}" cx="${(r * Math.cos(t)).toFixed(2)}" cy="${(r * Math.sin(t)).toFixed(2)}" r="${(1.1 + (i / SEEDS) * 1.35).toFixed(2)}" fill="${seedColor(i / SEEDS)}"/>`);
    }
    o.push(`</g>`);
    svg.innerHTML = o.join("");
  })();

  // seeds appear as she scrolls, then the petals open
  (function flowerOnScroll() {
    const svg = $("#bigFlower");
    const stage = $("#flowerPanel .flower-stage");
    const count = $("#seedCount");
    let ticking = false;
    function update() {
      ticking = false;
      const vh = window.innerHeight;
      const r = stage.getBoundingClientRect();
      const p = reduced.matches ? 1 : clamp((vh * 0.92 - r.top) / (vh * 0.7));
      const shown = Math.min(SEEDS, Math.floor(p * SEEDS * 1.1));
      svg.style.setProperty("--p", p.toFixed(4));
      count.textContent = shown;
      if (shown >= SEEDS) svg.classList.add("bloomed");
    }
    const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", req, { passive: true });
    window.addEventListener("resize", req);
    update();
  })();

  // little flower icons for the pickers
  const iconFor = (kind) => `<span class="fl-icon fl-${kind}" aria-hidden="true">${headSVG(kind, 0)}</span>`;

  /* ---------- Design your bouquet (wrapped in a blueprint) ---------- */
  const bouquet = [];        // [{kind, v}] in the order she added them
  const bouquetSummary = () => {
    const counts = {};
    bouquet.forEach((f) => { counts[f.kind] = (counts[f.kind] || 0) + 1; });
    return Object.entries(counts).map(([k, n]) => `${n} ${n === 1 ? FLOWERS[k].name.toLowerCase() : FLOWERS[k].plural}`).join(" · ");
  };
  (function bouquetDesigner() {
    const stage = $("#bqStage");
    const stems = $("#bqStems");
    const heads = $("#bqHeads");
    const sum = $("#bqSummary");
    const MAX = 15;
    const B = [150, 248];                      // where the ribbon ties the stems (in the 300×330 drawing)
    const SLOTS = [[150, 138], [112, 154], [188, 154], [150, 98], [98, 118], [202, 118], [130, 182], [172, 182],
      [70, 158], [230, 158], [122, 66], [178, 66], [62, 110], [238, 110], [150, 42]];
    const SIZE = { sunflower: 70, tulip: 56, rose: 60, daisy: 50, hibiscus: 64, lavender: 62, frangipani: 52 };

    const picker = $("#bqPicker");
    KINDS.forEach((k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fl-chip";
      b.innerHTML = `${iconFor(k)}<span>${FLOWERS[k].name}</span>`;
      b.setAttribute("aria-label", `Add a ${FLOWERS[k].name.toLowerCase()}`);
      b.addEventListener("click", () => add(k));
      picker.appendChild(b);
    });

    function render() {
      const s = [], h = [];
      bouquet.forEach((f, i) => {
        const [sx, sy] = SLOTS[i];
        const x = sx + f.jx, y = sy + f.jy;
        // stem: a gentle curve from the head down to the tie
        const mx = (x + B[0]) / 2 + (x - B[0]) * 0.15;
        s.push(`<path class="bq-stem${f.fresh ? " fresh" : ""}" d="M${x} ${y} Q${mx.toFixed(1)} ${((y + B[1]) / 2).toFixed(1)} ${B[0] + (x - B[0]) * 0.08} ${B[1] + 30}"/>`);
        const F = FLOWERS[f.kind];
        const w = SIZE[f.kind] * F.w * (F.w < 1 ? 1.6 : 1), hh = SIZE[f.kind] * F.h * (F.h > 1 ? 1.6 : 1);
        h.push(`<span class="bq-head${F.h > 1 ? " tall" : ""}${f.fresh ? " fresh" : ""}" style="left:${((x / 300) * 100).toFixed(2)}%;top:${((y / 330) * 100).toFixed(2)}%;width:${((w / 300) * 100).toFixed(2)}%;height:${((hh / 330) * 100).toFixed(2)}%;z-index:${Math.round(y)};--rot:${f.rot}deg">${headSVG(f.kind, f.v)}</span>`);
        f.fresh = false;
      });
      stems.innerHTML = s.join("");
      heads.innerHTML = h.join("");
      stage.classList.toggle("has-flowers", bouquet.length > 0);
      sum.textContent = bouquet.length
        ? `${bouquetSummary()}${bouquet.length >= MAX ? ". Full bouquet. Designer's choice!" : ""}`
        : `Pick flowers below. ${CONFIG.myName} will get this exact bouquet made.`;
      $$(".fl-chip", picker).forEach((c) => { c.disabled = bouquet.length >= MAX; });
    }
    function add(kind) {
      if (bouquet.length >= MAX) return;
      bouquet.push({ kind, v: randVariant(kind), jx: (Math.random() - 0.5) * 10, jy: (Math.random() - 0.5) * 8, rot: Math.round((Math.random() - 0.5) * 30), fresh: true });
      render();
    }
    $("#bqUndo").addEventListener("click", () => { bouquet.pop(); render(); });
    $("#bqClear").addEventListener("click", () => { bouquet.length = 0; render(); });
    render();
  })();

  /* ---------- The beach: tap the sand to plant flowers ---------- */
  (function beachGarden() {
    const beach = $("#beach");
    const field = $("#field");
    const msg = $("#beachMsg");
    const SAND_TOP = 0.64;
    let planted = 0;
    let pick = "mix";

    const picker = $("#beachPicker");
    ["mix", ...KINDS].forEach((k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fl-chip small";
      b.setAttribute("aria-pressed", String(k === pick));
      b.innerHTML = k === "mix" ? `<span class="fl-icon fl-mix" aria-hidden="true">✿</span><span>Mix</span>` : `${iconFor(k)}<span>${FLOWERS[k].name}</span>`;
      b.addEventListener("click", () => {
        pick = k;
        $$(".fl-chip", picker).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      });
      picker.appendChild(b);
    });

    function plant(x, y, delay = 0) {
      const W = beach.clientWidth, H = beach.clientHeight;
      const sandTop = H * SAND_TOP;
      const py = clamp(y, sandTop + 10, H - 6);
      const px = clamp(x, 14, W - 14);
      const depth = (py - sandTop) / (H - sandTop);
      const kind = pick === "mix" ? randKind() : pick;
      const s = makeSprout(px, py, 0.6 + depth * 0.65, delay, kind);
      // heads turn toward the sun (centre of the horizon)
      s.style.setProperty("--tilt", `${clamp(((W / 2 - px) / W) * 50, -24, 24).toFixed(1)}deg`);
      field.appendChild(s);
      if (field.children.length > 60) field.firstElementChild.remove();
      planted++;
      const n = planted, pl = n === 1 ? "" : "s";
      msg.textContent = `${n} flower${pl} planted. ${CONFIG.myName} owes you ${n} real one${pl}.`;
      beach.classList.add("used");
    }

    beach.addEventListener("click", (e) => {
      const r = beach.getBoundingClientRect();
      if (e.detail > 0) plant(e.clientX - r.left, e.clientY - r.top);
      else plant(Math.random() * r.width, r.height * (SAND_TOP + 0.1 + Math.random() * 0.25)); // keyboard
    });
    $("#rowBtn").addEventListener("click", () => {
      const W = beach.clientWidth, H = beach.clientHeight;
      for (let i = 0; i < 7; i++) {
        plant(W * (0.08 + (i / 6) * 0.84) + (Math.random() - 0.5) * 12, H * (SAND_TOP + 0.2 + Math.random() * 0.14), i * 0.12);
      }
    });
  })();

  // a mixed row of flowers along the finish straight, ready to bloom
  (function trackFlowers() {
    const box = $("#trackFlowers");
    const row = ["sunflower", "tulip", "rose", "daisy", "hibiscus", "lavender", "tulip", "frangipani", "sunflower", "rose"];
    row.forEach((kind, i) => {
      const s = makeSprout(0, 0, 0.55 + (i % 3) * 0.08, 0.15 + i * 0.08, kind);
      s.style.left = `${4 + i * 10.4}%`;
      s.style.top = "100%";
      s.style.setProperty("--tilt", `${(i - 4.5) * -3}deg`);
      box.appendChild(s);
    });
  })();

  /* ---------- Build mode: a block builder she can spin through 360° ---------- */
  const build = (() => {
    const N = 8, HMAX = 7, MAX_BLOCKS = 420;
    const canvas = $("#buildCanvas");
    const ctx = canvas.getContext("2d");
    const status = $("#buildStatus");

    // tiny seeded random so textures look the same every time
    const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const shade = (hex, amt) => {
      const n = parseInt(hex.slice(1), 16);
      const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v + amt))));
      return `rgb(${c.join(",")})`;
    };
    function tex(seed, paint) {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const g = c.getContext("2d");
      const r = rng(seed);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const col = paint(x, y, r);
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
      return c;
    }
    const noisy = (seed, hex, amt = 18) => tex(seed, (x, y, r) => shade(hex, (r() - 0.5) * amt));
    const turf = (seed) => tex(seed, (x, y, r) => r() < 0.12 ? shade("#4f8a2e", -18) : shade("#5f9e3a", (r() - 0.5) * 22));

    // original block textures, 16×16 pixels each
    const MATS = {
      turf: { name: "Turf", top: turf(1), side: turf(2) },
      sand: { name: "Sand", top: tex(3, (x, y, r) => r() < 0.08 ? "#c9a868" : shade("#e3c88f", (r() - 0.5) * 18)), side: noisy(4, "#d6b87c") },
      concrete: {
        name: "Concrete",
        top: noisy(5, "#d9d6cf", 10),
        side: tex(6, (x, y, r) => (y === 7 ? "#bdb9b0" : (x % 8 === 3 && (y === 3 || y === 11)) ? "#9d9990" : shade("#d2cec6", (r() - 0.5) * 10))),
      },
      glass: {
        name: "Glass", alpha: 0.55,
        top: tex(7, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15) ? "#eef8ff" : (x + y === 9 || x + y === 11) ? "#ffffff" : "#9fd3ea"),
        side: tex(8, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 || x === 8) ? "#eef8ff" : (x - y === 4 || x - y === 6) ? "#ffffff" : "#8cc6e0"),
      },
      brick: {
        name: "Brick",
        top: noisy(9, "#a8432f"),
        side: tex(10, (x, y, r) => (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 7) ? "#cdbfa9" : shade("#a8432f", (r() - 0.5) * 24)),
      },
      timber: {
        name: "Timber",
        top: tex(11, (x, y, r) => (y % 4 === 3) ? "#7a5130" : shade(y % 8 < 4 ? "#b07a45" : "#a06d3c", (r() - 0.5) * 14 + (x % 5 === 0 ? -8 : 0))),
        side: tex(12, (x, y, r) => (y % 4 === 3) ? "#7a5130" : shade("#a87341", (r() - 0.5) * 14)),
      },
      water: {
        name: "Water", alpha: 0.86,
        top: tex(13, (x, y, r) => ((x + y * 2) % 7 === 0 && r() < 0.7) ? "#8fd0f2" : shade("#2f78b7", (r() - 0.5) * 16)),
        side: noisy(14, "#286aa3", 14),
      },
      flowers: {
        name: "Flower bed",
        top: (() => {
          const base = turf(15), g = base.getContext("2d");
          [[3, 3, "#ffc21a"], [11, 2, "#ff6fa3"], [7, 8, "#e0243a"], [2, 12, "#ffffff"], [12, 11, "#ffc21a"], [8, 14, "#b39af0"]].forEach(([x, y, c]) => {
            g.fillStyle = c; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3);
            g.fillStyle = "#5a3a12"; g.fillRect(x, y, 1, 1);
          });
          return base;
        })(),
        side: turf(16),
      },
      stone: {
        name: "Stone",
        top: tex(17, (x, y, r) => ((x * 7 + y * 3) % 11 === 0) ? "#6f6c66" : shade("#8e8a83", (r() - 0.5) * 26)),
        side: tex(18, (x, y, r) => (y % 5 === 4 || (x + (Math.floor(y / 5) % 2) * 5) % 10 === 9) ? "#5e5b55" : shade("#8e8a83", (r() - 0.5) * 22)),
      },
      hedge: {
        name: "Hedge",
        top: tex(19, (x, y, r) => r() < 0.18 ? "#2f5a1d" : r() < 0.1 ? "#7fb24a" : shade("#3f7426", (r() - 0.5) * 24)),
        side: tex(20, (x, y, r) => r() < 0.2 ? "#2a5019" : shade("#3b6d24", (r() - 0.5) * 24)),
      },
      gold: {
        name: "Gold",
        top: tex(21, (x, y, r) => (x === y || x === y + 1) ? "#fff3c8" : shade("#f2b01e", (r() - 0.5) * 16)),
        side: tex(22, (x, y, r) => (x === 0 || y === 0) ? "#ffe07a" : (x === 15 || y === 15) ? "#b57a06" : shade("#e9a514", (r() - 0.5) * 14)),
      },
      chequer: {
        name: "Chequered",
        top: tex(23, (x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? "#111" : "#edeae3")),
        side: tex(24, (x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? "#111" : "#edeae3")),
      },
      lantern: {
        name: "Lantern", glow: true,
        top: tex(25, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15) ? "#5a3a12" : ((x - 7.5) ** 2 + (y - 7.5) ** 2 < 14) ? "#fff6dc" : "#ffc76b"),
        side: tex(26, (x, y) => (x < 2 || x > 13 || y < 2 || y > 13) ? "#5a3a12" : (x === 7 || x === 8 || y === 7 || y === 8) ? "#7a5130" : ((x - 7.5) ** 2 + (y - 7.5) ** 2 < 20) ? "#fff6dc" : "#ffc76b"),
      },
    };
    const MAT_KEYS = Object.keys(MATS);
    let customCount = 0;

    // state: each column is a stack of materials
    const empty = () => Array.from({ length: N }, () => Array.from({ length: N }, () => []));
    let cols = empty();
    let history = [];
    let tool = "concrete";
    let cursor = { x: 3, y: 3 };
    let angle = Math.PI / 4;     // view rotation; 45° is the classic isometric view
    let geo = null;
    let faces = [];              // what was drawn, for working out what she tapped

    function layout() {
      const W = canvas.parentElement.clientWidth;
      const k = (W * 0.9) / (N * Math.SQRT2);       // fits the plot at any rotation
      const bh = k * Math.SQRT1_2;
      const H = Math.ceil(N * Math.SQRT2 * k * 0.5 + HMAX * bh + 28);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      geo = { W, H, k, bh, dpr, ox: W / 2, oy: HMAX * bh + 12 + (N * Math.SQRT2 * k * 0.25) };
      draw();
    }

    // world (grid x, grid y, height z) → screen, at the current rotation
    function P(X, Y, Z) {
      const dx = X - N / 2, dy = Y - N / 2;
      const c = Math.cos(angle), s = Math.sin(angle);
      return [geo.ox + (dx * c - dy * s) * geo.k, geo.oy + (dx * s + dy * c) * geo.k * 0.5 - Z * geo.bh];
    }
    const depth = (X, Y) => (X - N / 2) * Math.sin(angle) + (Y - N / 2) * Math.cos(angle);

    function quad(img, o, a, b, alpha, dark) {
      // map the 16×16 texture onto a parallelogram (origin o, edges to a and b)
      ctx.save();
      ctx.globalAlpha = alpha;
      const d = geo.dpr;
      ctx.setTransform(((a[0] - o[0]) / 16) * d, ((a[1] - o[1]) / 16) * d, ((b[0] - o[0]) / 16) * d, ((b[1] - o[1]) / 16) * d, o[0] * d, o[1] * d);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, 16, 16); }
      ctx.restore();
    }
    function outline(poly, color = "rgba(14,15,19,.55)", width = 1) {
      ctx.save();
      ctx.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
      ctx.beginPath();
      poly.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.restore();
    }

    // the four sides of a block: normal, and the corners (origin, along-the-top, down)
    const SIDES = [
      { n: [1, 0], c: (x, y, z) => [[x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x + 1, y, z], [x + 1, y + 1, z]] },
      { n: [-1, 0], c: (x, y, z) => [[x, y + 1, z + 1], [x, y, z + 1], [x, y + 1, z], [x, y, z]] },
      { n: [0, 1], c: (x, y, z) => [[x + 1, y + 1, z + 1], [x, y + 1, z + 1], [x + 1, y + 1, z], [x, y + 1, z]] },
      { n: [0, -1], c: (x, y, z) => [[x, y, z + 1], [x + 1, y, z + 1], [x, y, z], [x + 1, y, z]] },
    ];
    const solidAt = (x, y, z) => x >= 0 && y >= 0 && x < N && y < N && z < cols[x][y].length;

    let anim = null; // the newest block drops in
    function draw() {
      if (!geo) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      faces = [];
      const c = Math.cos(angle), s = Math.sin(angle);

      // the plot: a drafting grid on the ground
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
        const poly = [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)];
        ctx.save();
        ctx.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
        ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath();
        ctx.fillStyle = (x + y) % 2 ? "rgba(237,234,227,.05)" : "rgba(237,234,227,.09)";
        ctx.fill();
        ctx.strokeStyle = "rgba(237,234,227,.16)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
        faces.push({ poly, x, y, z: -1, kind: "ground" });
      }

      // painter's order: far columns first, bottom to top
      const blocks = [];
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) cols[x][y].forEach((m, z) => blocks.push({ x, y, z, m, d: depth(x + 0.5, y + 0.5) }));
      blocks.sort((a, b) => a.d - b.d || a.z - b.z);

      blocks.forEach(({ x, y, z, m }) => {
        const M = MATS[m];
        const alpha = M.alpha || 1;
        const lift = anim && anim.x === x && anim.y === y && anim.z === z ? anim.off : 0;
        const p = (X, Y, Z) => { const q = P(X, Y, Z); q[1] -= lift; return q; };
        SIDES.forEach((S) => {
          const nv = S.n[0] * s + S.n[1] * c;           // does this side face her?
          if (nv <= 0.001) return;
          if (solidAt(x + S.n[0], y + S.n[1], z) && !M.alpha) return; // hidden behind a neighbour
          const [o, a, b, ab] = S.c(x, y, z).map((q) => p(...q));
          const nu = S.n[0] * c - S.n[1] * s;
          const dot = nu * -0.6 + nv * 0.8;              // light from the front left
          quad(M.side, o, a, b, alpha, M.glow ? 0 : 0.36 - 0.24 * dot);
          const poly = [o, a, ab, b];
          outline(poly);
          faces.push({ poly, x, y, z, kind: "side", n: S.n });
        });
        if (!solidAt(x, y, z + 1) || M.alpha) {
          const o = p(x, y, z + 1), a = p(x + 1, y, z + 1), b = p(x, y + 1, z + 1), ab = p(x + 1, y + 1, z + 1);
          quad(M.top, o, a, b, alpha, 0);
          const poly = [o, a, ab, b];
          outline(poly);
          faces.push({ poly, x, y, z, kind: "top" });
        }
        if (M.glow) {
          const q = p(x + 0.5, y + 0.5, z + 0.5);
          ctx.save();
          ctx.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
          const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], geo.k * 1.6);
          g.addColorStop(0, "rgba(255,214,140,.35)"); g.addColorStop(1, "rgba(255,214,140,0)");
          ctx.fillStyle = g; ctx.fillRect(q[0] - geo.k * 2, q[1] - geo.k * 2, geo.k * 4, geo.k * 4);
          ctx.restore();
        }
      });

      // keyboard cursor
      if (document.activeElement === canvas) {
        const h = cols[cursor.x][cursor.y].length;
        outline([P(cursor.x, cursor.y, h), P(cursor.x + 1, cursor.y, h), P(cursor.x + 1, cursor.y + 1, h), P(cursor.x, cursor.y + 1, h)], "#ffb35c", 2);
      }
    }
    function dropIn(x, y, z) {
      if (reduced.matches) { draw(); return; }
      const t0 = performance.now(), from = geo.bh * 2.2;
      const step = (t) => {
        const kk = Math.min(1, (t - t0) / 220);
        anim = { x, y, z, off: from * (1 - kk * kk) };
        draw();
        if (kk < 1) requestAnimationFrame(step); else { anim = null; draw(); }
      };
      requestAnimationFrame(step);
    }

    const total = () => cols.flat().reduce((n, c) => n + c.length, 0);
    function summary() {
      const counts = {};
      cols.flat().forEach((c) => c.forEach((m) => { counts[m] = (counts[m] || 0) + 1; }));
      const parts = Object.keys(MATS).filter((k) => counts[k]).map((k) => `${counts[k]} ${MATS[k].name.toLowerCase()}`);
      const n = total();
      return n ? `${n} block${n === 1 ? "" : "s"} (${parts.join(", ")})` : "";
    }
    function report(text) {
      const n = total();
      status.textContent = text || (n ? `Project: ${CONFIG.herName}'s build · ${summary()}` : "Pick a block, then tap the plot. Drag sideways to spin it.");
      canvas.setAttribute("aria-label", n ? `Building plot with ${summary()}` : "Empty building plot");
    }

    function place(x, y, mat = tool) {
      if (x < 0 || y < 0 || x >= N || y >= N) return report("That's outside the plot.");
      if (cols[x][y].length >= HMAX) return report("Height limit reached. Even architects need planning permission.");
      if (total() >= MAX_BLOCKS) return report("The plot is full. Impressive.");
      cols[x][y].push(mat);
      history.push({ op: "add", x, y });
      dropIn(x, y, cols[x][y].length - 1);
      report();
    }
    function remove(x, y) {
      const c = cols[x][y];
      if (!c.length) return;
      history.push({ op: "remove", x, y, mat: c.pop() });
      draw();
      report();
    }

    function pointIn(p, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
    function tapAt(px, py) {
      // the last thing drawn under her finger is the one on top
      for (let i = faces.length - 1; i >= 0; i--) {
        const f = faces[i];
        if (!pointIn([px, py], f.poly)) continue;
        cursor = { x: f.x, y: f.y };
        if (tool === "erase") { if (f.kind !== "ground") remove(f.x, f.y); return; }
        if (f.kind === "side") place(f.x + f.n[0], f.y + f.n[1]);
        else place(f.x, f.y);
        return;
      }
    }

    // spin: drag sideways (a short tap still places a block)
    let drag = null, spinning = false, spinRaf = null;
    canvas.addEventListener("pointerdown", (e) => {
      stopSpin();
      drag = { x: e.clientX, a: angle, moved: false, id: e.pointerId };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 8) { drag.moved = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* keep spinning anyway */ } }
      if (drag.moved) { angle = drag.a + dx * 0.012; draw(); }
    });
    const endDrag = (e) => {
      if (!drag) return;
      const wasTap = !drag.moved && e.type === "pointerup";
      drag = null;
      if (wasTap) { const r = canvas.getBoundingClientRect(); tapAt(e.clientX - r.left, e.clientY - r.top); }
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    function turnTo(target) {
      stopSpin();
      if (reduced.matches) { angle = target; draw(); return; }
      const from = angle, t0 = performance.now();
      const step = (t) => {
        const kk = Math.min(1, (t - t0) / 350), e = 1 - Math.pow(1 - kk, 3);
        angle = from + (target - from) * e;
        draw();
        if (kk < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    $("#rotL").addEventListener("click", () => turnTo(angle - Math.PI / 4));
    $("#rotR").addEventListener("click", () => turnTo(angle + Math.PI / 4));
    const spinBtn = $("#spinBtn");
    function stopSpin() {
      spinning = false;
      cancelAnimationFrame(spinRaf);
      spinBtn.setAttribute("aria-pressed", "false");
    }
    spinBtn.addEventListener("click", () => {
      if (spinning) { stopSpin(); return; }
      spinning = true;
      spinBtn.setAttribute("aria-pressed", "true");
      let last = performance.now();
      const step = (t) => {
        if (!spinning) return;
        angle += (t - last) * 0.0006;   // one turn every ~10 seconds
        last = t;
        draw();
        spinRaf = requestAnimationFrame(step);
      };
      spinRaf = requestAnimationFrame(step);
    });

    canvas.addEventListener("keydown", (e) => {
      const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (mv) {
        e.preventDefault();
        cursor = { x: clamp(cursor.x + mv[0], 0, N - 1), y: clamp(cursor.y + mv[1], 0, N - 1) };
        draw();
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tool === "erase" ? remove(cursor.x, cursor.y) : place(cursor.x, cursor.y); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(cursor.x, cursor.y); }
      else if (e.key === "q" || e.key === "Q") turnTo(angle - Math.PI / 4);
      else if (e.key === "e" || e.key === "E") turnTo(angle + Math.PI / 4);
    });
    canvas.addEventListener("focus", draw);
    canvas.addEventListener("blur", draw);

    // block picker with pixel swatches
    const picker = $("#blockPicker");
    const customBtn = $("#customBlock");
    function addChip(k) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fl-chip small block-chip";
      b.dataset.mat = k;
      b.setAttribute("aria-pressed", String(k === tool));
      const sw = k === "erase" ? `<span class="swatch erase" aria-hidden="true">✕</span>` : `<span class="swatch" aria-hidden="true" style="background-image:url(${MATS[k].top.toDataURL()})"></span>`;
      b.innerHTML = `${sw}<span>${k === "erase" ? "Remove" : MATS[k].name}</span>`;
      b.addEventListener("click", () => select(k));
      picker.insertBefore(b, customBtn);
      return b;
    }
    function select(k) {
      tool = k;
      $$(".block-chip", picker).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.mat === k)));
      report(k === "erase" ? "Remove mode: tap a column to take its top block off." : undefined);
    }
    [...MAT_KEYS, "erase"].forEach(addChip);

    // make a block: any colour becomes a new pixel block
    $("#customColor").addEventListener("change", (e) => {
      const hex = e.target.value;
      customCount++;
      const key = `custom${customCount}`;
      MATS[key] = {
        name: `Custom ${customCount}`,
        top: tex(100 + customCount, (x, y, r) => shade(hex, (r() - 0.5) * 22 + 6)),
        side: tex(200 + customCount, (x, y, r) => (y % 8 === 7 ? shade(hex, -26) : shade(hex, (r() - 0.5) * 22))),
      };
      addChip(key);
      select(key);
      report(`New block “Custom ${customCount}” made. Tap the plot to use it.`);
    });

    $("#buildUndo").addEventListener("click", () => {
      const h = history.pop();
      if (!h) return;
      if (h.op === "add") cols[h.x][h.y].pop(); else cols[h.x][h.y].push(h.mat);
      draw(); report();
    });
    $("#buildClear").addEventListener("click", () => { cols = empty(); history = []; draw(); report(); });

    // a starting point she can edit: modernist beach house with a deck, a lantern and the sea
    $("#sampleBtn").addEventListener("click", () => {
      cols = empty();
      history = [];
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) cols[x][y].push(x >= 6 ? "water" : (x + y) % 5 === 0 && x < 5 && (y > 5 || y === 0) ? "flowers" : "sand");
      for (let x = 1; x <= 3; x++) for (let y = 1; y <= 4; y++) {
        cols[x][y].push("concrete");
        const edge = x === 1 || x === 3 || y === 1 || y === 4;
        cols[x][y].push(edge ? (y === 1 ? "brick" : "glass") : "timber");
        cols[x][y].push("concrete");
      }
      for (let y = 1; y <= 4; y++) cols[4][y].push("timber");
      cols[4][1].push("lantern");
      cols[0][6].push("hedge"); cols[0][7].push("hedge", "flowers");
      cols[5][6].push("stone"); cols[5][7].push("stone", "gold");
      draw(); report();
    });

    // export: the plot on a dark sheet with a title line
    function exportCanvas() {
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height + Math.round(60 * geo.dpr);
      const g = out.getContext("2d");
      g.fillStyle = "#0e0f13";
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(canvas, 0, 0);
      g.fillStyle = "#edeae3";
      g.font = `600 ${12 * geo.dpr}px "IBM Plex Mono", monospace`;
      g.fillText(`PROJECT: ${CONFIG.herName.toUpperCase()}'S BUILD · ${total()} BLOCKS · DESIGNED BY ${CONFIG.herName.toUpperCase()}`, 16 * geo.dpr, canvas.height + 34 * geo.dpr);
      return out;
    }
    $("#saveBuildBtn").addEventListener("click", () => {
      if (!total()) { report("Build something first, then download the drawing."); return; }
      exportCanvas().toBlob((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${CONFIG.herName.toLowerCase()}-build.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, "image/png");
    });

    window.addEventListener("resize", () => { if (geo && canvas.parentElement.clientWidth !== geo.W) layout(); });
    layout();
    report();
    return {
      summary,
      count: total,
      blob: () => new Promise((res) => exportCanvas().toBlob(res, "image/png")),
      relayout: layout,
      _test: { get angle() { return angle; }, faces: () => faces, tapAt },
    };
  })();
  window.__build = build; // handy for testing in the console

  /* ---------- Calendar ---------- */
  const state = { date: null, time: null, vibe: null };
  const todayParts = (() => { const d = new Date(now()); return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() }; })();
  const todayKey = todayParts.y * 10000 + todayParts.m * 100 + todayParts.d;
  let view = { y: todayParts.y, m: todayParts.m };
  const lastView = (() => { const d = new Date(todayParts.y, todayParts.m + CONFIG.monthsAhead, 1); return { y: d.getFullYear(), m: d.getMonth() }; })();
  const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`; // m is 0-based

  const calDays = $("#calDays");
  function renderCalendar(focusDay) {
    const first = new Date(view.y, view.m, 1);
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    $("#calMonth").textContent = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    $("#calPrev").disabled = view.y === todayParts.y && view.m === todayParts.m;
    $("#calNext").disabled = view.y === lastView.y && view.m === lastView.m;

    calDays.innerHTML = "";
    for (let i = 0; i < lead; i++) {
      const b = document.createElement("span");
      b.className = "cal-blank";
      calDays.appendChild(b);
    }
    for (let d = 1; d <= days; d++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cal-day";
      b.textContent = d;
      const key = view.y * 10000 + view.m * 100 + d;
      const value = iso(view.y, view.m, d);
      const date = new Date(view.y, view.m, d);
      b.dataset.value = value;
      b.setAttribute("aria-label", date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
      if (key < todayKey) b.disabled = true;
      if (key === todayKey) b.classList.add("today");
      b.setAttribute("aria-pressed", String(state.date === value));
      calDays.appendChild(b);
    }
    if (focusDay) {
      const target = $$(".cal-day:not(:disabled)", calDays).find((x) => +x.textContent === focusDay)
        || $$(".cal-day:not(:disabled)", calDays)[0];
      target && target.focus();
    }
  }
  calDays.addEventListener("click", (e) => {
    const b = e.target.closest(".cal-day");
    if (!b || b.disabled) return;
    state.date = b.dataset.value;
    $$(".cal-day", calDays).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    clearErrorIfFixed();
  });
  // arrow keys move by day / week
  calDays.addEventListener("keydown", (e) => {
    const b = e.target.closest(".cal-day");
    if (!b) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!delta) return;
    e.preventDefault();
    const target = new Date(view.y, view.m, +b.textContent + delta);
    const tKey = target.getFullYear() * 10000 + target.getMonth() * 100 + target.getDate();
    if (tKey < todayKey) return;
    if (target.getMonth() !== view.m) {
      if (target > new Date(lastView.y, lastView.m + 1, 0)) return;
      view = { y: target.getFullYear(), m: target.getMonth() };
      renderCalendar(target.getDate());
    } else {
      $$(".cal-day", calDays).find((x) => +x.textContent === target.getDate()).focus();
    }
  });
  $("#calPrev").addEventListener("click", () => {
    const d = new Date(view.y, view.m - 1, 1);
    view = { y: d.getFullYear(), m: d.getMonth() };
    renderCalendar();
  });
  $("#calNext").addEventListener("click", () => {
    const d = new Date(view.y, view.m + 1, 1);
    view = { y: d.getFullYear(), m: d.getMonth() };
    renderCalendar();
  });
  renderCalendar();

  /* ---------- Chips ---------- */
  function chipGroup(container, items, key) {
    const buttons = items.map((it) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = it.label;
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        state[key] = it;
        buttons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        clearErrorIfFixed();
      });
      container.appendChild(b);
      return b;
    });
    container.addEventListener("keydown", (e) => {
      const i = buttons.indexOf(document.activeElement);
      if (i < 0) return;
      const n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!n) return;
      e.preventDefault();
      buttons[(i + n + buttons.length) % buttons.length].focus();
    });
  }
  chipGroup($("#timeChips"), CONFIG.times, "time");
  chipGroup($("#vibeChips"), CONFIG.vibes.map((v) => ({ label: v })), "vibe");

  const note = $("#note");
  note.addEventListener("input", () => { $("#noteCount").textContent = note.value.length; });

  /* ---------- Validation ---------- */
  const errEl = $("#formError");
  let errKind = null;
  const missing = () => (!state.date ? "date" : !state.time ? "time" : !state.vibe ? "vibe" : null);
  function showError(kind) {
    errKind = kind;
    errEl.textContent = "";
    setTimeout(() => { errEl.textContent = CONFIG.errors[kind]; }, 30);
  }
  function clearErrorIfFixed() {
    if (!errKind) return;
    const m = missing();
    if (!m) { errEl.textContent = ""; errKind = null; }
    else if (m !== errKind) showError(m);
  }

  /* ---------- Submit ---------- */
  let booking = null;
  $("#gpForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const m = missing();
    if (m) { showError(m); return; }

    const [y, mo, d] = state.date.split("-").map(Number);
    booking = {
      name: CONFIG.herName,
      date: state.date,
      dateLabel: new Date(y, mo - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      timeLabel: state.time.label,
      time: state.time.time,
      vibe: state.vibe.label,
      bouquet: bouquetSummary(),
      build: build.summary(),
      note: note.value.trim().slice(0, 300),
    };

    const btn = $("#lockBtn");
    btn.disabled = true;
    btn.textContent = "Locking it in…";

    const isBot = $("#company").value.trim() !== "";
    const sent = isBot ? false : await sendTelegram(booking);
    showConfirmed(booking, sent);
  });

  async function sendTelegram(b) {
    const { botToken, chatId } = CONFIG.telegram;
    if (!botToken || !chatId || botToken.startsWith("PASTE_") || chatId.startsWith("PASTE_")) return null;
    const text =
      `🏁 ${b.name} locked in her Birthday Grand Prix!\n` +
      `Date: ${b.dateLabel}\nTime: ${b.timeLabel}\nVibe: ${b.vibe}` +
      (b.bouquet ? `\nBouquet she designed: ${b.bouquet}` : "") +
      (b.build ? `\nShe built: ${b.build}` : "") +
      (b.note ? `\nNote: ${b.note}` : "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        body: new URLSearchParams({ chat_id: chatId, text }), // simple request, no CORS preflight
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && data.ok === true;
      // and the picture of what she built (doesn't hold up the confirmation)
      if (ok && b.build) {
        build.blob().then((png) => {
          const fd = new FormData();
          fd.append("chat_id", chatId);
          fd.append("caption", `🧱 ${b.name}'s build: ${b.build}`);
          fd.append("photo", png, "build.png");
          return fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, { method: "POST", body: fd });
        }).catch(() => {});
      }
      return ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  function showConfirmed(b, sent) {
    $("#gpForm").hidden = true;
    const box = $("#confirmed");
    box.hidden = false;

    // chequered flag: 12 x 4 squares, each column waves slightly later
    const flag = $("#chequered");
    flag.innerHTML = "";
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 12; c++) {
        const i = document.createElement("i");
        i.className = (r + c) % 2 ? "w" : "k";
        i.style.setProperty("--c", c);
        flag.appendChild(i);
      }
    }

    const rows = [["Date", b.dateLabel], ["Time", b.timeLabel], ["Vibe", b.vibe]];
    if (b.bouquet) rows.push(["Bouquet", b.bouquet]);
    if (b.build) rows.push(["Build", b.build]);
    if (b.note) rows.push(["Note", b.note]);
    const dl = $("#summary");
    dl.innerHTML = "";
    rows.forEach(([k, v]) => {
      const div = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = k;
      dd.textContent = v;
      div.append(dt, dd);
      dl.appendChild(div);
    });

    $("#waBtn").href = whatsappLink(b);
    $("#sendStatus").textContent = sent === true
      ? `${CONFIG.myName} has the team radio message. See you on the grid.`
      : `Tap “Tell ${CONFIG.myName} on WhatsApp” so ${CONFIG.myName} knows it's locked in.`;

    $("#grandprix").scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
    $("#confirmedTitle").focus({ preventScroll: true });
    if (!reduced.matches) { setTimeout(confetti, 300); FX.fireworks(5, 1200); }
  }

  /* ---------- WhatsApp ---------- */
  function whatsappLink(b) {
    const msg =
      `🏁 Lights out! I've locked in my Birthday Grand Prix:\n` +
      `${b.dateLabel}, ${b.timeLabel}, ${b.vibe}.` +
      (b.bouquet ? `\nMy bouquet: ${b.bouquet}` : "") +
      (b.build ? `\nMy build: ${b.build}` : "") +
      (b.note ? `\nTeam radio: ${b.note}` : "") +
      `\nSee you on the grid, ${CONFIG.myName}.`;
    const base = CONFIG.whatsappNumber ? `https://wa.me/${CONFIG.whatsappNumber}` : "https://wa.me/";
    return `${base}?text=${encodeURIComponent(msg)}`;
  }

  /* ---------- .ics calendar file (Asia/Kolkata) ---------- */
  const icsEscape = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  function fold(line) {
    // RFC 5545: lines over 75 octets are folded with CRLF + space
    const out = [];
    let cur = "";
    let bytes = 0;
    for (const ch of line) {
      const n = new TextEncoder().encode(ch).length;
      if (bytes + n > 74) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch;
      bytes += n;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function buildIcs(b) {
    const [y, mo, d] = b.date.split("-").map(Number);
    const [hh, mm] = b.time.split(":").map(Number);
    // wall-clock arithmetic in UTC so an end time past midnight rolls over correctly
    const start = new Date(Date.UTC(y, mo - 1, d, hh, mm));
    const end = new Date(start.getTime() + CONFIG.eventHours * 3600e3);
    const local = (t) => `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const desc = `Vibe: ${b.vibe}` + (b.note ? `\nNote: ${b.note}` : "") + `\nDesigned with love by ${CONFIG.myName}.`;
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//f1-birthday//Birthday Grand Prix//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Kolkata",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0530",
      "TZOFFSETTO:+0530",
      "TZNAME:IST",
      "END:STANDARD",
      "END:VTIMEZONE",
      "BEGIN:VEVENT",
      `UID:${Date.now()}-${Math.random().toString(36).slice(2, 10)}@f1-birthday`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${local(start)}`,
      `DTEND;TZID=Asia/Kolkata:${local(end)}`,
      `SUMMARY:${icsEscape(`${b.name}'s Birthday Grand Prix`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT2H",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsEscape("Lights out in 2 hours 🏁")}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    return lines.map(fold).join("\r\n") + "\r\n";
  }
  window.__buildIcs = buildIcs; // for testing

  $("#icsBtn").addEventListener("click", () => {
    if (!booking) return;
    const blob = new Blob([buildIcs(booking)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${CONFIG.herName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-birthday-grand-prix.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
})();
