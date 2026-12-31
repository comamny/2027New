(() => {
  "use strict";

  const S = window.SITE;
  // The single-file preview carries its assets as data URIs; the folder version uses plain paths.
  const A = (path) => (window.ASSETS && window.ASSETS[path]) || path;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const backOut = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

  function tween(ms, step) {
    return new Promise((done) => {
      const start = performance.now();
      const frame = (now) => {
        const t = clamp((now - start) / ms);
        step(t);
        if (t < 1) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });
  }

  function observeOnce(el, callback, threshold = 0.3) {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      callback(el);
    }, { threshold });
    io.observe(el);
  }

  $$("img[data-asset]").forEach((img) => { img.src = A(img.dataset.asset); });

  // Show focus rings to people using a keyboard, not after a tap.
  let usingKeyboard = false;
  document.addEventListener("keydown", () => { usingKeyboard = true; }, true);
  document.addEventListener("pointerdown", () => { usingKeyboard = false; }, true);
  const focusOn = (el) => el.focus({ preventScroll: true, focusVisible: usingKeyboard });

  /* ---------- Flowers ---------- */
  const HEADS = ["rose-burgundy", "rose-crimson", "peony-blush", "rose-burgundy", "ranunculus-ivory",
    "rose-crimson", "rose-champagne", "rose-burgundy", "anemone-white", "rose-crimson"];
  const LEAVES = ["leaf-1", "leaf-2"];
  const PETALS = ["petal-burgundy", "petal-crimson", "petal-blush"];
  const WREATH = ["rose-burgundy", "ranunculus-ivory", "rose-crimson", "anemone-white",
    "peony-blush", "rose-burgundy", "rose-champagne", "rose-crimson"];
  const flowerPath = (name) => `assets/flowers/${name}.webp`;

  const imageCache = new Map();
  function loadImage(path) {
    if (!imageCache.has(path)) {
      imageCache.set(path, new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = A(path);
      }));
    }
    return imageCache.get(path);
  }
  const FLOWER_NAMES = [...new Set(HEADS), ...LEAVES, ...PETALS];
  FLOWER_NAMES.forEach((n) => loadImage(flowerPath(n)));

  /* ---------- Music ---------- */
  const audio = $("#bg-music");
  const musicBtn = $("#music");
  if (S.music) audio.src = A(S.music);

  function startMusic() {
    if (!S.music) return;
    audio.play().then(() => { musicBtn.hidden = false; }).catch(() => {});
  }
  function syncMusicButton() {
    const playing = !audio.paused;
    $("use", musicBtn).setAttribute("href", playing ? "#i-music" : "#i-mute");
    musicBtn.setAttribute("aria-label", playing ? "Pause music" : "Play music");
  }
  audio.addEventListener("play", syncMusicButton);
  audio.addEventListener("pause", syncMusicButton);
  musicBtn.addEventListener("click", () => {
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });

  /* ---------- Envelope ---------- */
  const landing = $("#landing");
  const envelope = $("#envelope");
  const flap = $(".env-flap");
  const flapFront = $(".flap-front");
  const flapBack = $(".flap-back");
  const page2 = $("#page2");
  const FLAP_OPEN = 228; // degrees; matches the open flap in the photograph
  let opening = false;

  function setFlap(deg, depth) {
    const behind = deg > 90; // swapped while the flap is edge-on, so the change is invisible
    flap.style.transform = `perspective(${depth}px) rotateX(${deg}deg)`;
    flap.style.zIndex = behind ? "1" : "4";
    flap.style.filter = `brightness(${1 - 0.2 * Math.sin((Math.min(deg, 180) * Math.PI) / 180)})`;
    flapFront.style.visibility = behind ? "hidden" : "visible";
    flapBack.style.visibility = behind ? "visible" : "hidden";
  }

  function showPage2() {
    page2.hidden = false;
    landing.hidden = true;
    document.body.classList.remove("on-landing");
    window.scrollTo(0, 0);
  }

  function enterPage2() {
    page2.classList.add("entered");
    observeOnce($(".poem"), (el) => el.classList.add("in"), 0.7);
  }

  async function openLetter() {
    if (opening) return;
    opening = true;
    startMusic();

    if (reduceMotion.matches) {
      showPage2();
      enterPage2();
      return;
    }

    envelope.classList.add("pressed");
    if (navigator.vibrate) navigator.vibrate(12);
    await wait(160);
    envelope.classList.remove("pressed");
    envelope.classList.add("broken");
    landing.classList.add("opening");
    await wait(360);
    envelope.classList.add("unsealed"); // the closed photograph dissolves into its layers
    await wait(280);
    const depth = envelope.offsetWidth * 4;
    await tween(950, (t) => setFlap(FLAP_OPEN * easeInOut(t), depth));
    envelope.classList.add("risen");
    await wait(1100);
    await bloom();
  }
  envelope.addEventListener("click", openLetter);

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    landing.addEventListener("pointermove", (e) => {
      if (opening) return;
      envelope.style.setProperty("--ry", `${(e.clientX / window.innerWidth - 0.5) * 12}deg`);
      envelope.style.setProperty("--rx", `${(0.5 - e.clientY / window.innerHeight) * 9}deg`);
    });
  }

  /* ---------- The bloom: flowers pour out of the envelope, fill the screen, then part ---------- */
  function makeSprite(img, px) {
    const pad = Math.ceil(px * 0.14);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px + pad * 2;
    const g = canvas.getContext("2d");
    g.shadowColor = "rgba(12, 0, 3, .6)";
    g.shadowBlur = px * 0.075;
    g.shadowOffsetY = px * 0.04;
    g.drawImage(img, pad, pad, px, px);
    return { canvas, px };
  }

  function scatter(W, H, origin) {
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const d = clamp(Math.min(W, H) * 0.37, 124, 215);
    const reach = Math.hypot(W, H);
    const list = [];
    const add = (name, x, y, size, layer) => {
      list.push({
        name, x, y, size,
        layer: layer + rand(),
        rot: (rand() - 0.5) * 1.4,
        spin: (rand() < 0.5 ? -1 : 1) * (1.1 + rand() * 1.8),
        delay: (Math.hypot(x - origin.x, y - origin.y) / reach) * 600 + rand() * 150,
        life: 720 + rand() * 250,
        arc: (0.03 + rand() * 0.09) * H,
        leave: (Math.hypot(x - W / 2, y - H / 2) / reach) * 460 + rand() * 80,
        angle: Math.atan2(y - H / 2, x - W / 2) + (rand() - 0.5) * 0.5,
      });
    };
    const stepX = d * 0.58;
    const stepY = d * 0.52;
    for (let row = 0, i = 0; row * stepY < H + stepY; row++) {
      for (let col = 0; col * stepX < W + stepX; col++, i++) {
        const x = col * stepX + (row % 2 ? stepX / 4 : -stepX / 4) + (rand() - 0.5) * stepX * 0.4;
        const y = row * stepY + (rand() - 0.5) * stepY * 0.4;
        add(HEADS[(col * 3 + row * 7) % HEADS.length], x, y, d * (0.84 + rand() * 0.34), 1);
        if (i % 3 === 0) add(LEAVES[i % 2], x + stepX * 0.5, y + stepY * 0.4, d * 0.95, 0);
      }
    }
    for (let k = 0; k < 24; k++) add(PETALS[k % 3], rand() * W, rand() * H, d * (0.24 + rand() * 0.2), 2);
    return list.sort((a, b) => a.layer - b.layer);
  }

  async function bloom() {
    const sprites = {};
    await Promise.all(FLOWER_NAMES.map(async (name) => {
      const img = await loadImage(flowerPath(name));
      if (img) sprites[name] = makeSprite(img, Math.min(img.naturalWidth, 440));
    }));

    const canvas = $("#bloom");
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.hidden = false;
    const g = canvas.getContext("2d");
    const box = envelope.getBoundingClientRect();
    const origin = { x: box.left + box.width / 2, y: box.top + box.height * 0.18 };
    const flowers = scatter(W, H, origin).filter((f) => sprites[f.name]);

    const RISE = 1650;
    const HOLD = 180;
    const LEAVE = 1300;
    const push = Math.max(W, H) * 0.95;
    let swapped = false;
    let entered = false;

    await tween(RISE + HOLD + LEAVE, (t) => {
      const ms = t * (RISE + HOLD + LEAVE);
      if (!swapped && ms >= RISE) { swapped = true; showPage2(); }
      if (!entered && ms >= RISE + HOLD + 120) { entered = true; enterPage2(); }

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);

      for (const f of flowers) {
        let { x, y, size, rot } = f;
        let alpha = 1;
        if (ms < RISE + HOLD) {
          const k = clamp((ms - f.delay) / f.life);
          if (k <= 0) continue;
          const e = easeOut(k);
          x = lerp(origin.x, f.x, e);
          y = lerp(origin.y, f.y, e) - Math.sin(Math.PI * k) * f.arc;
          size = f.size * (0.14 + 0.86 * backOut(k));
          rot = f.rot - (1 - e) * f.spin;
          alpha = clamp(k * 7);
        } else {
          const k = clamp((ms - RISE - HOLD - f.leave) / (LEAVE - 420));
          const e = Math.pow(k, 2.4);
          const distance = push * (0.7 + f.layer * 0.2);
          x += Math.cos(f.angle) * distance * e;
          y += Math.sin(f.angle) * distance * e;
          size *= 1 + e * (0.4 + f.layer * 0.25);
          rot += e * f.spin * 0.35;
          alpha = 1 - clamp((k - 0.72) / 0.28);
        }
        if (alpha <= 0) continue;
        const sprite = sprites[f.name];
        const half = (sprite.canvas.width * (size / sprite.px)) / 2;
        g.globalAlpha = alpha;
        g.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
        g.rotate(rot);
        g.drawImage(sprite.canvas, -half, -half, half * 2, half * 2);
      }
      g.globalAlpha = 1;
    });

    canvas.hidden = true;
    canvas.width = canvas.height = 0;
    if (!entered) enterPage2();
  }

  /* ---------- Passkey ---------- */
  const lockBtn = $("#lock-btn");
  const lockHint = $("#lock-hint");
  const lockDone = $("#lock-done");
  const passkey = $("#passkey");
  const pkTitle = $("#pk-title");
  const pkDots = $(".pk-dots");
  const pkError = $(".pk-error");
  const CODE = String(S.passcode);
  let entry = "";
  let pkBusy = false;
  let pkSession = 0;

  pkDots.innerHTML = "<i></i>".repeat(CODE.length);
  const renderDots = () => [...pkDots.children].forEach((dot, i) => dot.classList.toggle("on", i < entry.length));

  async function openPasskey() {
    const session = ++pkSession;
    entry = "";
    pkBusy = false;
    renderDots();
    passkey.classList.remove("success");
    pkDots.classList.remove("shake");
    pkTitle.textContent = "Enter Passkey";
    pkError.textContent = "";
    pkError.classList.remove("show");
    passkey.hidden = false;
    document.body.classList.add("locked");
    await nextFrame();
    if (session !== pkSession) return;
    passkey.classList.add("show");
    focusOn($(".pk-close"));
  }

  async function closePasskey() {
    const session = ++pkSession;
    passkey.classList.remove("show");
    document.body.classList.remove("locked");
    focusOn(lockBtn);
    await wait(360);
    if (session === pkSession) passkey.hidden = true;
  }

  async function press(key) {
    if (pkBusy || passkey.hidden) return;
    if (key === "del") {
      entry = entry.slice(0, -1);
      renderDots();
      return;
    }
    if (entry.length >= CODE.length) return;
    pkError.classList.remove("show");
    entry += key;
    renderDots();
    if (entry.length < CODE.length) return;

    pkBusy = true;
    const session = pkSession;
    await wait(180);
    if (session !== pkSession) return;
    if (entry === CODE) {
      passkey.classList.add("success");
      pkTitle.textContent = "Unlocked";
      await wait(850);
      if (session !== pkSession) return;
      closePasskey();
      unlock();
    } else {
      pkDots.classList.add("shake");
      pkError.textContent = "wrong passkey, try again";
      pkError.classList.add("show");
      if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
      await wait(650);
      if (session !== pkSession) return;
      pkDots.classList.remove("shake");
      entry = "";
      renderDots();
      pkBusy = false;
    }
  }

  lockBtn.addEventListener("click", openPasskey);
  $(".pk-close").addEventListener("click", closePasskey);
  $(".pk-pad").addEventListener("click", (e) => {
    const button = e.target.closest("button[data-key]");
    if (button) press(button.dataset.key);
  });

  async function unlock() {
    lockBtn.disabled = true;
    lockBtn.classList.add("open");
    await showLoading();
    lockHint.hidden = true;
    lockDone.hidden = false;
    await wait(700);
    showPage3();
  }

  /* ---------- Loading wreath ---------- */
  const loading = $("#loading");
  async function showLoading() {
    const ring = $(".wreath-ring");
    if (!ring.childElementCount) {
      WREATH.forEach((name, i) => {
        const img = new Image();
        img.alt = "";
        img.src = A(flowerPath(name));
        img.style.setProperty("--a", `${i * (360 / WREATH.length)}deg`);
        img.style.setProperty("--d", `${i * 90}ms`);
        ring.append(img);
      });
    }
    const total = S.loadingMs || 3000;
    loading.style.setProperty("--t", `${total - 450}ms`);
    loading.hidden = false;
    document.body.classList.add("locked");
    await nextFrame();
    loading.classList.add("show");
    await wait(total - 450);
    loading.classList.remove("show");
    await wait(450);
    loading.hidden = true;
    document.body.classList.remove("locked");
  }

  /* ---------- Our moments ---------- */
  const page3 = $("#page3");
  const RATIOS = ["1 / 1", "3 / 4", "3 / 4", "4 / 5", "4 / 5", "3 / 4", "3 / 4", "1 / 1", "4 / 5", "3 / 4"];
  let savedScroll = 0;
  let built = false;

  function showPage3() {
    savedScroll = window.scrollY;
    page2.hidden = true;
    page3.hidden = false;
    window.scrollTo(0, 0);
    if (built) return;
    built = true;
    buildGrid();
    buildLetter();
    observeOnce($("#letter"), revealLetter, 0.12);
    observeOnce($(".outro"), (el) => el.classList.add("in"), 0.5);
  }

  $("#back").addEventListener("click", () => {
    page3.hidden = true;
    page2.hidden = false;
    window.scrollTo(0, savedScroll);
    lockBtn.disabled = false;
    lockBtn.classList.remove("open");
    lockHint.hidden = false;
    lockDone.hidden = true;
  });

  function buildGrid() {
    const grid = $("#grid");
    S.photos.forEach((src, i) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "tile";
      tile.setAttribute("aria-label", `Open photo ${i + 1} of ${S.photos.length}`);
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.src = A(src);
      const frame = document.createElement("span");
      frame.className = "tile-frame";
      frame.style.aspectRatio = RATIOS[i % RATIOS.length];
      frame.append(img);
      tile.append(frame);
      tile.addEventListener("click", () => openViewer(i, tile));
      grid.append(tile);
    });
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e, n) => {
        io.unobserve(e.target);
        setTimeout(() => e.target.classList.add("in"), n * 110);
      });
    }, { threshold: 0.1 });
    $$(".tile", grid).forEach((tile) => io.observe(tile));
  }

  function buildLetter() {
    const letter = $("#letter");
    const block = (text, className) => {
      const p = document.createElement("p");
      if (className) p.className = className;
      text.split(/\s+/).forEach((word) => {
        const span = document.createElement("span");
        span.className = "word";
        span.textContent = word;
        p.append(span, " ");
      });
      letter.append(p);
    };
    block(S.letter.salutation, "salutation");
    S.letter.paragraphs.forEach((text) => block(text));
    block(S.letter.closing, "closing");
    block(S.letter.signature, "signature");
  }

  // The letter writes itself one word at a time, keeping pace with the reader:
  // it waits below the fold, fills in anything already scrolled past, and a tap shows the rest.
  function revealLetter(letter) {
    const words = $$(".word", letter);
    const showAll = () => words.forEach((w) => w.classList.add("in"));
    if (reduceMotion.matches) return showAll();
    let i = 0;
    const onScreen = (w) => Boolean(w) && w.getBoundingClientRect().top < window.innerHeight - 24;
    const timer = setInterval(() => {
      if (page3.hidden) return;
      while (i < words.length && words[i].getBoundingClientRect().bottom < 0) words[i++].classList.add("in");
      // write faster when a lot of blank page is in view
      const pace = onScreen(words[i + 40]) ? 3 : onScreen(words[i + 18]) ? 2 : 1;
      for (let n = 0; n < pace && onScreen(words[i]); n++) words[i++].classList.add("in");
      if (i >= words.length) clearInterval(timer);
    }, 80);
    letter.addEventListener("click", () => { clearInterval(timer); showAll(); }, { once: true });
  }

  /* ---------- Photo viewer ---------- */
  const viewer = $("#viewer");
  const track = $(".vw-track");
  const count = $(".vw-count");
  const total = S.photos.length;
  const wrapIndex = (n) => ((n % total) + total) % total;
  const slideImages = () => $$(".vw-slide img", track);
  let index = 0;
  let sliding = false;
  let drag = null;

  function fillSlides() {
    slideImages().forEach((img, k) => {
      const src = A(S.photos[wrapIndex(index + k - 1)]);
      if (img.getAttribute("src") !== src) img.src = src;
      img.alt = k === 1 ? "Memory" : "";
      img.style.transform = "";
      img.style.visibility = "";
    });
    count.textContent = `${index + 1} of ${total}`;
  }

  // Grow from (or shrink back into) the thumbnail, the way a photo library does.
  async function zoom(tile, opening, fromRect) {
    const thumb = $("img", tile);
    const slide = $$(".vw-slide", track)[1];
    const img = $("img", slide);
    if (!thumb.naturalWidth) return;
    const small = tile.getBoundingClientRect();
    const box = slide.getBoundingClientRect();
    const scale = Math.min(1, box.width / thumb.naturalWidth, box.height / thumb.naturalHeight);
    const w = thumb.naturalWidth * scale;
    const h = thumb.naturalHeight * scale;
    const big = fromRect || { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
    const frame = (r, radius) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
    const frames = [frame(small, "18px"), frame(big, "14px")];
    if (!opening) frames.reverse();

    const ghost = new Image();
    ghost.src = thumb.src;
    ghost.alt = "";
    ghost.className = "zoom-ghost";
    Object.assign(ghost.style, frames[0]);
    document.body.append(ghost);
    img.style.visibility = "hidden";
    tile.style.visibility = "hidden";
    try {
      await ghost.animate(frames, { duration: 400, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }).finished;
    } catch (_) { /* animation cancelled */ }
    ghost.remove();
    img.style.visibility = "";
    tile.style.visibility = "";
  }

  async function openViewer(i, tile) {
    index = i;
    fillSlides();
    viewer.style.removeProperty("--veil");
    viewer.hidden = false;
    document.body.classList.add("locked");
    if (!reduceMotion.matches) slideImages()[1].style.visibility = "hidden";
    await nextFrame();
    viewer.classList.add("show");
    focusOn($(".vw-close"));
    if (!reduceMotion.matches) await zoom(tile, true);
    slideImages()[1].style.visibility = "";
  }

  async function closeViewer(fromRect) {
    if (viewer.hidden || !viewer.classList.contains("show")) return;
    const tile = $$(".tile")[index];
    viewer.classList.remove("show");
    document.body.classList.remove("locked");
    const r = tile.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight && !reduceMotion.matches) await zoom(tile, false, fromRect);
    else await wait(300);
    viewer.hidden = true;
    focusOn(tile);
  }

  async function go(dir, from = 0) {
    if (sliding) return;
    sliding = true;
    const slideOut = track.animate(
      [{ transform: `translateX(${from}px)` }, { transform: `translateX(${-dir * window.innerWidth}px)` }],
      { duration: reduceMotion.matches ? 1 : 340, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }
    );
    try { await slideOut.finished; } catch (_) { /* cancelled: still move on */ }
    index = wrapIndex(index + dir);
    // rotate the three slides so the photo on screen never reloads
    if (dir > 0) track.append(track.firstElementChild);
    else track.prepend(track.lastElementChild);
    slideOut.cancel();
    track.style.transform = "";
    fillSlides();
    sliding = false;
  }

  $(".vw-close").addEventListener("click", () => closeViewer());
  $(".vw-prev").addEventListener("click", () => go(-1));
  $(".vw-next").addEventListener("click", () => go(1));

  viewer.addEventListener("pointerdown", (e) => {
    if (sliding || e.button > 0 || e.target.closest("button")) return;
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, dy: 0, axis: null, onImage: e.target.tagName === "IMG" };
    viewer.setPointerCapture(e.pointerId);
  });
  viewer.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.dx = e.clientX - drag.x;
    drag.dy = e.clientY - drag.y;
    if (!drag.axis && Math.hypot(drag.dx, drag.dy) > 8) drag.axis = Math.abs(drag.dx) > Math.abs(drag.dy) ? "x" : "y";
    if (drag.axis === "x") track.style.transform = `translateX(${drag.dx}px)`;
    if (drag.axis === "y") {
      const d = Math.max(0, drag.dy);
      slideImages()[1].style.transform = `translateY(${d}px) scale(${1 - Math.min(d / 1200, 0.2)})`;
      viewer.style.setProperty("--veil", String(Math.max(0.3, 1 - d / 450)));
    }
  });
  function release(e) {
    if (!drag) return;
    const { dx, dy, axis, onImage, t } = drag;
    drag = null;
    const img = slideImages()[1];
    const flick = performance.now() - t < 300;
    if (axis === "x") {
      track.style.transform = "";
      if (Math.abs(dx) > 70 || (flick && Math.abs(dx) > 30)) return go(dx < 0 ? 1 : -1, dx);
      track.animate([{ transform: `translateX(${dx}px)` }, { transform: "translateX(0)" }], { duration: 260, easing: "ease-out" });
    } else if (axis === "y") {
      const rect = img.getBoundingClientRect();
      const from = img.style.transform;
      img.style.transform = "";
      if (dy > 110 || (flick && dy > 50)) return closeViewer(rect);
      viewer.style.removeProperty("--veil");
      img.animate([{ transform: from }, { transform: "none" }], { duration: 260, easing: "ease-out" });
    } else if (!onImage && e.type === "pointerup") {
      closeViewer();
    }
  }
  viewer.addEventListener("pointerup", release);
  viewer.addEventListener("pointercancel", release);

  /* ---------- Keyboard ---------- */
  function keepFocusInside(e, root) {
    const items = $$("button", root).filter((b) => b.getClientRects().length);
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  document.addEventListener("keydown", (e) => {
    if (!passkey.hidden) {
      // Persian and Arabic keyboards type their own digits
      const fa = "۰۱۲۳۴۵۶۷۸۹".indexOf(e.key);
      const ar = "٠١٢٣٤٥٦٧٨٩".indexOf(e.key);
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (fa >= 0) press(String(fa));
      else if (ar >= 0) press(String(ar));
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Escape") closePasskey();
      else if (e.key === "Tab") keepFocusInside(e, passkey);
    } else if (!viewer.hidden) {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") closeViewer();
      else if (e.key === "Tab") keepFocusInside(e, viewer);
    }
  });

  document.addEventListener("contextmenu", (e) => e.preventDefault());
})();
