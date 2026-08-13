(() => {
  "use strict";

  const cfg = window.GAME_CONFIG;
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const madieSprites = {};
  const madieSpriteFiles = {
    front: "assets/madie_front.png",
    back: "assets/madie_back.png",
    rightIdle: "assets/madie_right_idle.png",
    rightWalk: "assets/madie_right_walk.png",
    leftIdle: "assets/madie_left_idle.png",
    leftWalk: "assets/madie_left_walk.png"
  };
  Object.entries(madieSpriteFiles).forEach(([key, src]) => {
    const image = new Image();
    image.src = src;
    image.onload = () => draw(performance.now() / 1000);
    madieSprites[key] = image;
  });
  const jdSprite = new Image(); jdSprite.src = "assets/jd_sheet.png";
  const messageStarImg = new Image(); messageStarImg.src = "assets/message_star.png";
  const secretWishStoneImg = new Image(); secretWishStoneImg.src = "assets/secret_wish_stone.png";
  const SPRITE_CELL_W = 384;
  const SPRITE_CELL_H = 512;
  const DIR_COL = { down: 0, up: 1, left: 2, right: 3 };
  jdSprite.onload = messageStarImg.onload = secretWishStoneImg.onload = () => draw(performance.now() / 1000);

  const startScreen = document.getElementById("start-screen");
  const startBtn = document.getElementById("start-btn");
  const resetBtn = document.getElementById("reset-btn");
  const hud = document.getElementById("hud");
  const promptEl = document.getElementById("interaction-prompt");
  const progressText = document.getElementById("progress-text");
  const starDots = document.getElementById("star-dots");
  const modal = document.getElementById("story-modal");
  const storyNumber = document.getElementById("story-number");
  const storyTitle = document.getElementById("story-title");
  const storyDate = document.getElementById("story-date");
  const storyMessage = document.getElementById("story-message");
  const storyClose = document.getElementById("story-close");
  const endingScreen = document.getElementById("ending-screen");
  const endingTitle = document.getElementById("ending-title");
  const endingMessage = document.getElementById("ending-message");
  const endingSignature = document.getElementById("ending-signature");
  const endingRestart = document.getElementById("ending-restart");
  const soundBtn = document.getElementById("sound-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const touchAction = document.getElementById("touch-action");

  document.getElementById("title-text").textContent = cfg.title;
  document.getElementById("subtitle-text").textContent = cfg.subtitle;
  document.getElementById("intro-text").textContent = cfg.intro;
  endingTitle.textContent = cfg.finalTitle;
  endingMessage.textContent = cfg.finalMessage;
  endingSignature.textContent = cfg.finalSignature;

  const WORLD = { w: 2800, h: 1900 };
  const stars = [
    { x: 790, y: 1510, r: 42 },
    { x: 1480, y: 1295, r: 42 },
    { x: 1915, y: 870, r: 42 },
    { x: 2425, y: 475, r: 42 }
  ];
  const moon = { x: 2425, y: 265, r: 62 };
  const secretStone = { x: 835, y: 95, r: 48 };
  const castle = { x: 2040, y: 55, w: 760, h: 610, gateX1: 2350, gateX2: 2500, frontY: 600 };
  const startPos = { x: 330, y: 1640 };
  const bridge = { x1: 1130, x2: 1325, y1: 1215, y2: 1395 };
  const river = { x: 1160, w: 130 };

  const keys = new Set();
  let running = false;
  let paused = false;
  let ending = false;
  let activeStar = -1;
  let dialogMode = null;
  let nearby = null;
  let lastTime = performance.now();
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const savedState = loadProgress();
  let collected = savedState.collected;
  let secretStoneFound = savedState.secretStoneFound;
  let secretKnightSeen = savedState.secretKnightSeen;
  let player = { x: startPos.x, y: startPos.y, r: 30, speed: 230, facing: 1, bob: 0, dir: "right", moving: false };
  let camera = { x: 0, y: 0 };
  let particles = [];
  let ambient = null;
  let audioEnabled = true;

  function loadProgress() {
    try {
      const value = JSON.parse(localStorage.getItem("reino-madie-progress-v3") || localStorage.getItem("reino-madie-progress-v2") || "null");
      if (value && Array.isArray(value.collected) && value.collected.length === 4) {
        return {
          collected: value.collected.map(Boolean),
          secretStoneFound: !!value.secretStoneFound,
          secretKnightSeen: !!value.secretKnightSeen
        };
      }
    } catch (_) {}
    return { collected: [false, false, false, false], secretStoneFound: false, secretKnightSeen: false };
  }

  function saveProgress() {
    try {
      localStorage.setItem("reino-madie-progress-v3", JSON.stringify({
        collected,
        secretStoneFound,
        secretKnightSeen
      }));
    } catch (_) {}
  }

  function clearProgress() {
    collected = [false, false, false, false];
    secretStoneFound = false;
    secretKnightSeen = false;
    saveProgress();
    player.x = startPos.x;
    player.y = startPos.y;
    player.dir = "right";
    player.moving = false;
    ending = false;
    updateUI();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function updateUI() {
    const count = collected.filter(Boolean).length;
    progressText.textContent = `${count} de 4 estrellas`;
    starDots.innerHTML = "";
    collected.forEach((done, i) => {
      const dot = document.createElement("span");
      dot.className = `star-dot${done ? " on" : ""}`;
      dot.textContent = "★";
      dot.title = done ? `Estrella ${i + 1} encontrada` : `Estrella ${i + 1} pendiente`;
      starDots.appendChild(dot);
    });
    const hasProgress = count > 0;
    startBtn.textContent = hasProgress ? "Continuar el viaje" : "Comenzar el viaje";
    resetBtn.hidden = !hasProgress;
  }
  updateUI();

  function mulberry32(seed) {
    return function() {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32(231125);
  const decorations = { trees: [], flowers: [], rocks: [], lanterns: [], clouds: [] };

  function onPath(x, y) {
    const points = [
      [250, 1690], [760, 1510], [1170, 1310], [1480, 1295],
      [1700, 1080], [1915, 870], [2130, 700], [2425, 610], [2425, 475], [2425, 265]
    ];
    for (let i = 0; i < points.length - 1; i++) {
      if (distanceToSegment(x, y, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]) < 115) return true;
    }
    return false;
  }

  function distanceToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const wx = px - x1, wy = py - y1;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return Math.hypot(px - x1, py - y1);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return Math.hypot(px - x2, py - y2);
    const b = c1 / c2;
    return Math.hypot(px - (x1 + b * vx), py - (y1 + b * vy));
  }

  function generateWorld() {
    for (let i = 0; i < 150; i++) {
      const x = 70 + rand() * (WORLD.w - 140);
      const y = 70 + rand() * (WORLD.h - 140);
      if (!onPath(x, y) && !(x > 1080 && x < 1370) && !(x > castle.x - 70 && y < castle.y + castle.h + 80)) {
        decorations.trees.push({ x, y, s: .72 + rand() * .72, type: rand() > .45 ? 0 : 1 });
      }
    }
    for (let i = 0; i < 520; i++) {
      const x = 35 + rand() * (WORLD.w - 70);
      const y = 35 + rand() * (WORLD.h - 70);
      if (!(x > river.x - 45 && x < river.x + river.w + 45)) {
        decorations.flowers.push({ x, y, s: .5 + rand() * .8, c: Math.floor(rand() * 5) });
      }
    }
    for (let i = 0; i < 45; i++) {
      decorations.rocks.push({ x: 50 + rand() * (WORLD.w - 100), y: 50 + rand() * (WORLD.h - 100), s: .55 + rand() * .7 });
    }
    decorations.lanterns = [
      { x: 580, y: 1540 }, { x: 1050, y: 1370 }, { x: 1450, y: 1375 },
      { x: 1740, y: 1030 }, { x: 2030, y: 775 }, { x: 2320, y: 420 }
    ];
    for (let i = 0; i < 14; i++) {
      decorations.clouds.push({ x: rand() * WORLD.w, y: 30 + rand() * 420, s: .8 + rand() * 1.4, a: .16 + rand() * .14 });
    }
  }
  generateWorld();

  function startGame() {
    startScreen.classList.add("hidden");
    hud.hidden = false;
    running = true;
    paused = false;
    ending = false;
    lastTime = performance.now();
    initAudio();
    requestAnimationFrame(loop);
  }

  startBtn.addEventListener("click", startGame);
  resetBtn.addEventListener("click", () => {
    clearProgress();
    startBtn.textContent = "Comenzar el viaje";
    resetBtn.hidden = true;
  });

  function initAudio() {
    if (!audioEnabled || ambient) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ac = new AudioCtx();
      const gain = ac.createGain();
      gain.gain.value = .035;
      gain.connect(ac.destination);
      const notes = [261.63, 329.63, 392, 523.25, 392, 329.63, 293.66, 392];
      let step = 0;
      const playNote = () => {
        if (!audioEnabled || ac.state === "closed") return;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = notes[step % notes.length];
        g.gain.setValueAtTime(0, ac.currentTime);
        g.gain.linearRampToValueAtTime(.45, ac.currentTime + .08);
        g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + 1.35);
        osc.connect(g); g.connect(gain);
        osc.start(); osc.stop(ac.currentTime + 1.4);
        step++;
      };
      playNote();
      const timer = setInterval(playNote, 980);
      ambient = { ac, gain, timer };
    } catch (_) {}
  }

  function playChime(type = "star") {
    if (!audioEnabled || !ambient) return;
    const { ac, gain } = ambient;
    const seq = type === "ending" ? [392, 493.88, 587.33, 783.99] : [523.25, 659.25, 783.99];
    seq.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t = ac.currentTime + i * .16;
      g.gain.setValueAtTime(.001, t);
      g.gain.linearRampToValueAtTime(.7, t + .03);
      g.gain.exponentialRampToValueAtTime(.001, t + .55);
      o.connect(g); g.connect(gain); o.start(t); o.stop(t + .6);
    });
  }

  soundBtn.addEventListener("click", () => {
    audioEnabled = !audioEnabled;
    soundBtn.textContent = audioEnabled ? "♫" : "♩";
    soundBtn.title = audioEnabled ? "Silenciar música" : "Activar música";
    if (audioEnabled) {
      if (!ambient) initAudio();
      else ambient.ac.resume();
    } else if (ambient) {
      ambient.ac.suspend();
    }
  });

  fullscreenBtn.addEventListener("click", () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  window.addEventListener("keydown", e => {
    const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "Space"];
    if (gameKeys.includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === "KeyE" && !e.repeat) {
      if (!modal.classList.contains("hidden")) closeStory();
      else interact();
    } else if (e.code === "Space" && !e.repeat && modal.classList.contains("hidden")) {
      interact();
    }
  });
  window.addEventListener("keyup", e => keys.delete(e.code));

  document.querySelectorAll("[data-key]").forEach(btn => {
    const key = btn.dataset.key;
    const down = e => { e.preventDefault(); keys.add(key); };
    const up = e => { e.preventDefault(); keys.delete(key); };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("pointerleave", up);
  });
  touchAction.addEventListener("pointerdown", e => { e.preventDefault(); interact(); });

  function interact() {
    if (!running || paused || ending || !nearby) return;
    if (nearby.type === "star") {
      const index = nearby.index;
      if (collected[index]) {
        showToast("Este recuerdo ya vive contigo.");
        return;
      }
      const firstMissing = collected.findIndex(v => !v);
      if (index !== firstMissing) {
        showToast(`Primero encuentra la estrella ${firstMissing + 1}. Su luz te guiará hasta aquí.`);
        return;
      }
      openStory(index);
    } else if (nearby.type === "secretStone") {
      if (secretStoneFound) {
        showToast("La piedra secreta de los deseos ya viaja contigo.");
      } else {
        openSecretStoneDialog();
      }
    } else if (nearby.type === "moon") {
      if (secretStoneFound && !secretKnightSeen) {
        openSecretKnightDialog();
      } else if (collected.every(Boolean)) {
        beginEnding();
      } else {
        showToast("Tu Luna te espera dentro del castillo, detrás de la última estrella.");
      }
    }
  }

  function openDialog({ mode, number, title, date, message, buttonText }) {
    dialogMode = mode;
    paused = true;
    storyNumber.textContent = number || "";
    storyTitle.textContent = title || "";
    storyDate.textContent = date || "";
    storyMessage.textContent = message || "";
    storyClose.textContent = buttonText || "Continuar";
    modal.classList.remove("hidden");
  }

  function openStory(index) {
    activeStar = index;
    const data = cfg.stars[index];
    openDialog({
      mode: "star",
      number: String(index + 1),
      title: data.title,
      date: data.date,
      message: data.message,
      buttonText: "Guardar esta estrella"
    });
    playChime("star");
  }

  function openSecretStoneDialog() {
    openDialog({
      mode: "secretStone",
      number: "✦",
      title: "Piedra secreta de los deseos",
      date: "Secreto del Reino de Madie",
      message: "¡Felicidades! Has encontrado la piedra secreta de los deseos. Llévala a Juandi para ver qué te dice sobre ella.",
      buttonText: "Guardar la piedra"
    });
    playChime("star");
  }

  function openSecretKnightDialog() {
    openDialog({
      mode: "secretKnight",
      number: "♡",
      title: "Un secreto entre Reina y Caballero",
      date: "Dentro del castillo",
      message: "Wow Amorcita! Has encontrado la piedra secreta de los deseos! Debí suponer que jamás se te escaparía un ítem tan importante como ese. Me enamora cómo en todos los juegos eres tan buena. Como recompensa te daré un regalo especial... pero no aquí. Hablamos en la vida real para ponernos de acuerdo. Estoy seguro que prefieres un regalo real que simplemente uno aquí.",
      buttonText: collected.every(Boolean) ? "¡Alaaa!¡Qué emoción!" : "Continuar"
    });
    playChime("ending");
  }

  storyClose.addEventListener("click", closeStory);
  function closeStory() {
    if (dialogMode === "star" && activeStar >= 0) {
      collected[activeStar] = true;
      burst(stars[activeStar].x, stars[activeStar].y, 38, "gold");
      saveProgress();
      updateUI();
    } else if (dialogMode === "secretStone") {
      secretStoneFound = true;
      burst(secretStone.x, secretStone.y, 42, "mixed");
      saveProgress();
    } else if (dialogMode === "secretKnight") {
      secretKnightSeen = true;
      saveProgress();
    }
    activeStar = -1;
    dialogMode = null;
    modal.classList.add("hidden");
    paused = false;
    storyClose.textContent = "Guardar esta estrella";
    if (secretKnightSeen && collected.every(Boolean) && Math.hypot(player.x - moon.x, player.y - moon.y) < 140) {
      beginEnding();
    }
  }

  let toastTimer = 0;
  function showToast(text) {
    promptEl.textContent = text;
    promptEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => promptEl.classList.remove("visible"), 2400);
  }

  function beginEnding() {
    ending = true;
    paused = true;
    playChime("ending");
    burst(moon.x, moon.y, 110, "mixed");
    setTimeout(() => endingScreen.classList.remove("hidden"), 600);
  }

  endingRestart.addEventListener("click", () => {
    endingScreen.classList.add("hidden");
    clearProgress();
    player.x = startPos.x;
    player.y = startPos.y;
    paused = false;
    ending = false;
  });

  function burst(x, y, count, palette) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 150;
      particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 20,
        life: .8 + Math.random() * 1.1, max: 1.9, size: 3 + Math.random() * 6,
        color: palette === "gold" ? ["#ffd65a", "#fff1a8", "#ffb84b"][i % 3] : ["#ffd65a", "#f8a9bb", "#b8b2ee", "#fff6ce"][i % 4]
      });
    }
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min((now - lastTime) / 1000, .033);
    lastTime = now;
    if (!paused) update(dt);
    updateParticles(dt);
    draw(now / 1000);
    requestAnimationFrame(loop);
  }

  function update(dt) {
    let dx = 0, dy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) dx--;
    if (keys.has("ArrowRight") || keys.has("KeyD")) dx++;
    if (keys.has("ArrowUp") || keys.has("KeyW")) dy--;
    if (keys.has("ArrowDown") || keys.has("KeyS")) dy++;
    player.moving = !!(dx || dy);
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      if (Math.abs(dx) > Math.abs(dy)) {
        player.dir = dx < 0 ? "left" : "right";
        player.facing = dx;
      } else {
        player.dir = dy < 0 ? "up" : "down";
        if (dx) player.facing = dx;
      }
      const nx = player.x + dx * player.speed * dt;
      const ny = player.y + dy * player.speed * dt;
      if (canWalk(nx, player.y)) player.x = nx;
      if (canWalk(player.x, ny)) player.y = ny;
      player.bob += dt * 10;
    }
    player.x = clamp(player.x, player.r, WORLD.w - player.r);
    player.y = clamp(player.y, player.r, WORLD.h - player.r);

    nearby = findNearby();
    updatePrompt();

    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    const targetX = clamp(player.x - vw / 2, 0, Math.max(0, WORLD.w - vw));
    const targetY = clamp(player.y - vh / 2, 0, Math.max(0, WORLD.h - vh));
    camera.x += (targetX - camera.x) * Math.min(1, dt * 5.5);
    camera.y += (targetY - camera.y) * Math.min(1, dt * 5.5);
  }

  function canWalk(x, y) {
    const inRiver = x + player.r > river.x && x - player.r < river.x + river.w;
    const onBridge = y + player.r > bridge.y1 && y - player.r < bridge.y2;
    if (inRiver && !onBridge) return false;
    const inFrontWall = y - player.r < castle.frontY + 42 && y + player.r > castle.frontY - 18 && x > castle.x && x < castle.x + castle.w;
    const inGate = x > castle.gateX1 && x < castle.gateX2;
    if (inFrontWall && !inGate) return false;
    const inLeftWall = x - player.r < castle.x + 32 && x + player.r > castle.x - 12 && y > castle.y && y < castle.frontY;
    const inRightWall = x + player.r > castle.x + castle.w - 32 && x - player.r < castle.x + castle.w + 12 && y > castle.y && y < castle.frontY;
    if (inLeftWall || inRightWall) return false;
    const inKeep = x > 2180 && x < 2670 && y > 65 && y < 225;
    if (inKeep) return false;
    return true;
  }

  function findNearby() {
    for (let i = 0; i < stars.length; i++) {
      if (Math.hypot(player.x - stars[i].x, player.y - stars[i].y) < 100) return { type: "star", index: i };
    }
    if (Math.hypot(player.x - secretStone.x, player.y - secretStone.y) < 66) return { type: "secretStone" };
    if (Math.hypot(player.x - moon.x, player.y - moon.y) < 125) return { type: "moon" };
    return null;
  }

  function updatePrompt() {
    if (!nearby) {
      promptEl.classList.remove("visible");
      return;
    }
    if (nearby.type === "star") {
      if (collected[nearby.index]) {
        promptEl.textContent = `Estrella ${nearby.index + 1} guardada en tu corazón`;
      } else {
        promptEl.textContent = `Pulsa E para leer la estrella ${nearby.index + 1}`;
      }
    } else if (nearby.type === "secretStone") {
      promptEl.textContent = secretStoneFound ? "Ya encontraste la piedra secreta de los deseos" : "Pulsa E para inspeccionar la piedra secreta";
    } else {
      if (secretStoneFound && !secretKnightSeen) {
        promptEl.textContent = "Pulsa E para mostrarle la piedra secreta a Juandi";
      } else {
        promptEl.textContent = collected.every(Boolean) ? "Pulsa E para reunirte con tu Luna" : "Tu Luna te espera cuando guardes las cuatro estrellas";
      }
    }
    promptEl.classList.add("visible");
  }

  function updateParticles(dt) {
    particles.forEach(p => {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 34 * dt; p.vx *= .992;
    });
    particles = particles.filter(p => p.life > 0);
  }

  function draw(t) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    drawGround();
    drawCloudShadows(t);
    drawPath();
    drawRiver(t);
    drawBridge();
    drawCastle(t);
    drawHouses();
    drawDecorations(t);
    drawSigns();
    stars.forEach((s, i) => drawStar(s, i, t));
    drawMoon(t);
    drawPlayer(t);
    drawParticles();

    ctx.restore();
    drawVignette(w, h);
    drawGuideArrow(t, w, h);
  }

  function drawGround() {
    ctx.fillStyle = "#f5c8df";
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);
    const grad = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
    grad.addColorStop(0, "rgba(166,215,246,.56)");
    grad.addColorStop(.42, "rgba(255,255,255,.08)");
    grad.addColorStop(1, "rgba(199,169,238,.28)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
    ctx.fillStyle = "rgba(255,255,255,.22)";
    for (let y = 20; y < WORLD.h; y += 64) for (let x = (y / 64 % 2) * 32; x < WORLD.w; x += 64) {
      ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawCloudShadows(t) {
    decorations.clouds.forEach(c => {
      const x = (c.x + t * 7 * c.s) % (WORLD.w + 500) - 250;
      ctx.save(); ctx.globalAlpha = c.a; ctx.fillStyle = "#e9e7ff";
      ctx.beginPath();
      ctx.ellipse(x, c.y, 105 * c.s, 45 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 75 * c.s, c.y + 4, 80 * c.s, 36 * c.s, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.restore();
    });
  }

  function drawPath() {
    const pts = [
      [170, 1730], [470, 1645], [790, 1510], [1080, 1360], [1215, 1305], [1480, 1295],
      [1670, 1085], [1915, 870], [2110, 705], [2320, 625], [2425, 610], [2425, 475], [2425, 265]
    ];
    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#d39aba"; ctx.lineWidth = 132;
    tracePath(pts); ctx.stroke();
    ctx.strokeStyle = "#fff0fa"; ctx.lineWidth = 116;
    tracePath(pts); ctx.stroke();
    ctx.strokeStyle = "rgba(131,181,235,.28)"; ctx.lineWidth = 15;
    tracePath(pts); ctx.stroke();
    ctx.restore();
  }

  function tracePath(pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  }

  function drawRiver(t) {
    const x = river.x, rw = river.w;
    ctx.save();
    ctx.fillStyle = "#80c9ef";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= WORLD.h; y += 70) ctx.lineTo(x + Math.sin(y * .013) * 16, y);
    for (let y = WORLD.h; y >= 0; y -= 70) ctx.lineTo(x + rw + Math.sin(y * .013 + 1.7) * 16, y);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = "rgba(232,249,255,.6)"; ctx.lineWidth = 5;
    for (let y = 40; y < WORLD.h; y += 78) {
      ctx.beginPath();
      ctx.moveTo(x + 20 + Math.sin(y + t) * 7, y);
      ctx.quadraticCurveTo(x + rw / 2, y + 11, x + rw - 20, y - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBridge() {
    ctx.save();
    ctx.fillStyle = "#7f5334";
    roundRect(bridge.x1 - 16, bridge.y1, bridge.x2 - bridge.x1 + 32, bridge.y2 - bridge.y1, 20); ctx.fill();
    ctx.fillStyle = "#c98b4f";
    for (let y = bridge.y1 + 10; y < bridge.y2 - 8; y += 24) {
      roundRect(bridge.x1, y, bridge.x2 - bridge.x1, 18, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,225,159,.25)"; ctx.fillRect(bridge.x1 + 8, y + 2, bridge.x2 - bridge.x1 - 16, 3);
      ctx.fillStyle = "#c98b4f";
    }
    ctx.strokeStyle = "#68452f"; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(bridge.x1 - 10, bridge.y1); ctx.lineTo(bridge.x1 - 10, bridge.y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bridge.x2 + 10, bridge.y1); ctx.lineTo(bridge.x2 + 10, bridge.y2); ctx.stroke();
    ctx.restore();
  }

  function drawCastle(t) {
    const x=castle.x, y=castle.y, w=castle.w, h=castle.h;
    ctx.save();
    // Courtyard
    ctx.fillStyle="#fcebf6"; roundRect(x+35,y+65,w-70,h-85,42); ctx.fill();
    ctx.strokeStyle="#e59bc3"; ctx.lineWidth=10; roundRect(x+35,y+65,w-70,h-85,42); ctx.stroke();
    // Back keep
    ctx.fillStyle="#fff2f9"; roundRect(2180,95,490,210,30); ctx.fill();
    ctx.strokeStyle="#d989b5"; ctx.lineWidth=8; roundRect(2180,95,490,210,30); ctx.stroke();
    ctx.fillStyle="#7fa9e7";
    for (const tx of [2215,2350,2495,2630]) { ctx.beginPath(); ctx.moveTo(tx-38,112); ctx.lineTo(tx,35); ctx.lineTo(tx+38,112); ctx.closePath(); ctx.fill(); }
    // Towers
    for (const tx of [2110,2730]) {
      ctx.fillStyle="#fff1f8"; roundRect(tx-62,115,124,350,30); ctx.fill();
      ctx.strokeStyle="#d989b5"; ctx.lineWidth=7; roundRect(tx-62,115,124,350,30); ctx.stroke();
      ctx.fillStyle="#729fe3"; ctx.beginPath(); ctx.moveTo(tx-78,145); ctx.lineTo(tx,45); ctx.lineTo(tx+78,145); ctx.closePath(); ctx.fill();
      ctx.fillStyle="#ff8fc4"; ctx.font="bold 44px serif"; ctx.textAlign="center"; ctx.fillText("♥",tx,255);
    }
    // Door and heart crest
    ctx.fillStyle="#6e78b5"; roundRect(2360,205,130,100,48); ctx.fill();
    ctx.fillStyle="#ff84bd"; ctx.font="bold 56px serif"; ctx.textAlign="center"; ctx.fillText("♥",2425,185);
    // Front walls with gate
    ctx.fillStyle="#f8d9eb"; roundRect(x,castle.frontY-22,castle.gateX1-x,78,18); ctx.fill();
    roundRect(castle.gateX2,castle.frontY-22,x+w-castle.gateX2,78,18); ctx.fill();
    ctx.strokeStyle="#d68ab5"; ctx.lineWidth=7;
    roundRect(x,castle.frontY-22,castle.gateX1-x,78,18); ctx.stroke();
    roundRect(castle.gateX2,castle.frontY-22,x+w-castle.gateX2,78,18); ctx.stroke();
    // Gate posts and banner
    for (const gx of [castle.gateX1,castle.gateX2]) { ctx.fillStyle="#fff0f8"; roundRect(gx-22,castle.frontY-72,44,130,16); ctx.fill(); ctx.strokeStyle="#d68ab5"; ctx.lineWidth=5; roundRect(gx-22,castle.frontY-72,44,130,16); ctx.stroke(); }
    ctx.fillStyle="#d965a7"; roundRect(2322,castle.frontY-104,206,50,20); ctx.fill();
    ctx.fillStyle="#fff"; ctx.font="bold 18px Trebuchet MS"; ctx.textAlign="center"; ctx.fillText("CASTILLO DE MADIE",2425,castle.frontY-72);
    // Sparkles
    ctx.fillStyle="rgba(255,255,255,.72)";
    for (let i=0;i<16;i++){ const sx=x+70+(i*97)%620, sy=y+120+(i*73)%420; ctx.globalAlpha=.45+.35*Math.sin(t*2+i); ctx.beginPath(); ctx.arc(sx,sy,3+(i%3),0,Math.PI*2); ctx.fill(); }
    ctx.restore();
  }

  function drawHouses() {
    drawHouse(225, 1435, 1.18, "#ef8fbd", "#fff0f8");
    drawHouse(1535, 1440, .86, "#7ca9e9", "#f7e8ff");
    drawHouse(2060, 1065, .8, "#b392df", "#e9f4ff");
  }

  function drawHouse(x, y, s, roof, wall) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = "rgba(38,45,54,.2)"; ctx.beginPath(); ctx.ellipse(0, 95, 120, 35, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = wall; roundRect(-82, -5, 164, 108, 15); ctx.fill();
    ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-105, 10); ctx.quadraticCurveTo(0, -95, 105, 10); ctx.lineTo(84, 30); ctx.quadraticCurveTo(0, -43, -84, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#79523a"; roundRect(-22, 37, 44, 66, 18); ctx.fill();
    ctx.fillStyle = "#ffe98f"; ctx.beginPath(); ctx.arc(10, 69, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "#8bc4d4"; roundRect(-67, 37, 31, 31, 7); ctx.fill(); roundRect(36, 37, 31, 31, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-52,39); ctx.lineTo(-52,66); ctx.moveTo(-65,52); ctx.lineTo(-39,52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(51,39); ctx.lineTo(51,66); ctx.moveTo(38,52); ctx.lineTo(64,52); ctx.stroke();
    ctx.restore();
  }

  function drawDecorations(t) {
    decorations.flowers.forEach(f => {
      if (!inView(f.x, f.y, 40)) return;
      drawFlower(f.x, f.y, f.s, f.c);
    });
    decorations.rocks.forEach(r => {
      if (Math.hypot(r.x - secretStone.x, r.y - secretStone.y) < 90) return;
      if (!inView(r.x, r.y, 50)) return;
      ctx.save(); ctx.translate(r.x, r.y); ctx.scale(r.s, r.s);
      ctx.fillStyle = "#75847d"; ctx.beginPath(); ctx.ellipse(0, 0, 20, 14, -.2, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.ellipse(-5,-4,7,4,-.2,0,Math.PI*2); ctx.fill(); ctx.restore();
    });
    decorations.trees.slice().sort((a,b) => a.y-b.y).forEach(tree => {
      if (!inView(tree.x, tree.y, 120)) return;
      drawTree(tree.x, tree.y, tree.s, tree.type, t);
    });
    drawSecretWishStone(t);
    decorations.lanterns.forEach(l => drawLantern(l.x, l.y, t));
  }

  function drawSecretWishStone(t) {
    if (!inView(secretStone.x, secretStone.y, 92)) return;
    const pulse = 1 + Math.sin(t * 3.2) * 0.065;
    ctx.save();
    ctx.translate(secretStone.x, secretStone.y);
    ctx.scale(pulse, pulse);

    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 86);
    glow.addColorStop(0, secretStoneFound ? "rgba(255,225,245,.58)" : "rgba(255,185,235,.96)");
    glow.addColorStop(0.45, secretStoneFound ? "rgba(255,195,232,.24)" : "rgba(255,165,225,.36)");
    glow.addColorStop(1, "rgba(255,180,220,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.fill();

    const size = 46;
    if (secretWishStoneImg.complete && secretWishStoneImg.naturalWidth) {
      ctx.globalAlpha = secretStoneFound ? 0.88 : 1;
      ctx.drawImage(secretWishStoneImg, -size / 2, -size / 2 - 1, size, size);
      ctx.globalAlpha = 1;
    }
    if (secretStoneFound) {
      ctx.fillStyle = "rgba(255,255,255,.96)";
      ctx.beginPath(); ctx.arc(15,-14,8,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#f08bbd";
      ctx.font = "bold 10px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓", 15, -13);
    }
    ctx.restore();
  }

  function drawFlower(x, y, s, c) {
    const colors = ["#ff9fcd", "#ffd878", "#b7a9ef", "#78bdec", "#fff2fb"];
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = "#4b8d55"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, 0); ctx.stroke();
    ctx.fillStyle = colors[c];
    for (let i=0;i<5;i++) { const a=i*Math.PI*2/5; ctx.beginPath(); ctx.arc(Math.cos(a)*4, Math.sin(a)*4, 3.3,0,Math.PI*2); ctx.fill(); }
    ctx.fillStyle="#f0a94b"; ctx.beginPath(); ctx.arc(0,0,2.4,0,Math.PI*2); ctx.fill(); ctx.restore();
  }

  function drawTree(x, y, s, type, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = "rgba(68,55,95,.16)"; ctx.beginPath(); ctx.ellipse(5, 31, 49, 20, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "#8d6380"; roundRect(-8, 0, 16, 42, 7); ctx.fill();
    const sway = Math.sin(t * .8 + x * .01) * 1.8; ctx.translate(sway, 0);
    if (type === 0) {
      ctx.fillStyle = "#ec91bf"; ctx.beginPath(); ctx.arc(0,-22,41,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#f6b6d6"; ctx.beginPath(); ctx.arc(-17,-38,27,0,Math.PI*2); ctx.arc(18,-39,28,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.arc(-17,-48,12,0,Math.PI*2); ctx.fill();
    } else {
      ctx.fillStyle = "#82b8e8"; ctx.beginPath(); ctx.arc(0,-22,42,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#acd8f4"; ctx.beginPath(); ctx.arc(-18,-39,27,0,Math.PI*2); ctx.arc(18,-38,28,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }

  function drawLantern(x, y, t) {
    if (!inView(x,y,80)) return;
    ctx.save(); ctx.translate(x,y);
    ctx.fillStyle="#5e493d"; ctx.fillRect(-3,-34,6,45); ctx.fillRect(-13,-34,26,5);
    const glow = ctx.createRadialGradient(0,-24,2,0,-24,34);
    glow.addColorStop(0,"rgba(255,238,150,.72)"); glow.addColorStop(1,"rgba(255,210,80,0)");
    ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,-24,34+Math.sin(t*3+x)*2,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#ffe797"; roundRect(-8,-31,16,18,5); ctx.fill();
    ctx.restore();
  }

  function drawSigns() {
    drawSign(260, 1730, "BIENVENIDA", "AL REINO DE MADIE");
    drawSign(1695, 1155, "SIGUE", "LAS ESTRELLAS");
    drawSign(2265, 705, "CASTILLO", "LA LUNA TE ESPERA");
  }

  function drawSign(x, y, line1, line2) {
    ctx.save(); ctx.translate(x,y);
    ctx.fillStyle="#71472f"; roundRect(-72,-36,144,70,10); ctx.fill();
    ctx.strokeStyle="#a77443"; ctx.lineWidth=5; roundRect(-72,-36,144,70,10); ctx.stroke();
    ctx.fillStyle="#f7d69c"; ctx.textAlign="center"; ctx.font="bold 17px Trebuchet MS"; ctx.fillText(line1,0,-8); ctx.font="bold 12px Trebuchet MS"; ctx.fillText(line2,0,14);
    ctx.fillStyle="#5f3d2b"; ctx.fillRect(-6,34,12,45); ctx.restore();
  }

  function drawStar(s, index, t) {
    if (!inView(s.x,s.y,120)) return;
    const done = collected[index];
    const firstMissing = collected.findIndex(v => !v);
    const active = index === firstMissing;
    const pulse = 1 + Math.sin(t * 3 + index) * .06;
    ctx.save(); ctx.translate(s.x,s.y); ctx.scale(pulse,pulse);
    const glow = ctx.createRadialGradient(0,0,12,0,0,88);
    glow.addColorStop(0, done ? "rgba(255,220,160,.68)" : active ? "rgba(255,190,230,.95)" : "rgba(255,190,230,.35)");
    glow.addColorStop(1,"rgba(255,220,180,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0,0,88,0,Math.PI*2); ctx.fill();

    if (messageStarImg.complete && messageStarImg.naturalWidth) {
      const size = 96;
      ctx.globalAlpha = done ? 0.92 : active ? 1 : 0.72;
      ctx.drawImage(messageStarImg, -size/2, -size/2, size, size);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = done ? "#ffe57e" : active ? "#ffd34f" : "#a79dcc";
      starPath(0,0,42,20,5); ctx.fill();
    }

    if (done) {
      ctx.fillStyle = "rgba(255,255,255,.96)";
      ctx.beginPath(); ctx.arc(28,-28,13,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#f08bbd";
      ctx.font = "bold 15px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓", 28, -27);
    }
    ctx.restore();
  }

  function drawSpriteFrame(img, dir, walking, dx, dy, dw, dh) {
    const col = DIR_COL[dir] ?? 0;
    const row = walking ? 1 : 0;
    const sx = col * SPRITE_CELL_W;
    const sy = row * SPRITE_CELL_H;
    ctx.drawImage(img, sx, sy, SPRITE_CELL_W, SPRITE_CELL_H, dx, dy, dw, dh);
  }

  function drawMoon(t) {
    if (!inView(moon.x, moon.y, 180)) return;
    const unlocked = collected.every(Boolean);
    const p = 1 + Math.sin(t*2.2)*.025;
    ctx.save(); ctx.translate(moon.x, moon.y); ctx.scale(p,p);
    const glow=ctx.createRadialGradient(0,0,18,0,0,120);
    glow.addColorStop(0, unlocked ? "rgba(109,169,243,.65)" : "rgba(150,150,190,.28)"); glow.addColorStop(1,"rgba(120,170,255,0)");
    ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,0,120,0,Math.PI*2); ctx.fill();
    if (jdSprite.complete && jdSprite.naturalWidth) drawSpriteFrame(jdSprite, "down", false, -55, -90, 110, 146);
    else { ctx.fillStyle="#4e80ca"; ctx.beginPath(); ctx.arc(0,-15,42,0,Math.PI*2); ctx.fill(); }
    ctx.fillStyle=unlocked?"#fff8ff":"#eee9f4"; ctx.font="bold 17px Trebuchet MS"; ctx.textAlign="center";
    ctx.fillText(unlocked ? "Tu Luna te espera" : "Encuentra las 4 estrellas",0,92);
    ctx.restore();
  }

  function currentMadieSprite() {
    if (!player.moving) return madieSprites.front;
    if (player.dir === "right") return madieSprites.rightWalk;
    if (player.dir === "left") return madieSprites.leftWalk;
    if (player.dir === "down") return madieSprites.front;
    return madieSprites.back;
  }

  function drawPlayer(t) {
    const bob = Math.sin(player.bob) * 3;
    ctx.save(); ctx.translate(player.x,player.y+bob);
    ctx.fillStyle="rgba(70,50,90,.18)"; ctx.beginPath(); ctx.ellipse(0,31,34,13,0,0,Math.PI*2); ctx.fill();
    const glow=ctx.createRadialGradient(0,-20,8,0,-20,60); glow.addColorStop(0,"rgba(255,166,218,.32)"); glow.addColorStop(1,"rgba(255,180,225,0)"); ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,-20,60,0,Math.PI*2); ctx.fill();
    const sprite = currentMadieSprite();
    if (sprite && sprite.complete && sprite.naturalWidth) {
      // Keep the front/idle pose just a touch larger so it visually matches the side/back poses better.
      if (sprite === madieSprites.front) {
        ctx.drawImage(sprite, -56, -100, 112, 147);
      } else {
        ctx.drawImage(sprite, -53, -96, 106, 139);
      }
    }
    else { ctx.fillStyle="#f39bc9"; ctx.beginPath(); ctx.arc(0,-15,36,0,Math.PI*2); ctx.fill(); }
    ctx.restore();
  }

  function drawParticles() {
    particles.forEach(p => {
      ctx.save(); ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle=p.color;
      starPath(p.x,p.y,p.size,p.size*.45,5); ctx.fill(); ctx.restore();
    });
  }

  function drawVignette(w,h) {
    const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.25,w/2,h/2,Math.max(w,h)*.72);
    g.addColorStop(0,"rgba(70,45,95,0)"); g.addColorStop(1,"rgba(70,45,95,.14)"); ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
  }

  function drawGuideArrow(t,w,h) {
    const targetIndex = collected.findIndex(v=>!v);
    const target = targetIndex >= 0 ? stars[targetIndex] : moon;
    const sx = target.x-camera.x, sy=target.y-camera.y;
    if (sx>65&&sx<w-65&&sy>65&&sy<h-65) return;
    const cx=w/2, cy=h/2;
    const angle=Math.atan2(sy-cy,sx-cx);
    const radius=Math.min(w,h)*.39;
    const ax=clamp(cx+Math.cos(angle)*radius,55,w-55), ay=clamp(cy+Math.sin(angle)*radius,70,h-70);
    ctx.save(); ctx.translate(ax,ay); ctx.rotate(angle+Math.PI/2); ctx.globalAlpha=.86+.12*Math.sin(t*4);
    ctx.fillStyle="#ffe070"; ctx.beginPath(); ctx.moveTo(0,-24); ctx.lineTo(-14,12); ctx.lineTo(0,7); ctx.lineTo(14,12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function inView(x,y,pad) {
    return x > camera.x-pad && x < camera.x+canvas.clientWidth+pad && y > camera.y-pad && y < camera.y+canvas.clientHeight+pad;
  }

  function starPath(x,y,outer,inner,points) {
    ctx.beginPath();
    for(let i=0;i<points*2;i++){
      const r=i%2===0?outer:inner; const a=-Math.PI/2+i*Math.PI/points;
      const px=x+Math.cos(a)*r, py=y+Math.sin(a)*r;
      if(i===0)ctx.moveTo(px,py); else ctx.lineTo(px,py);
    }
    ctx.closePath();
  }

  function roundRect(x,y,w,h,r) {
    const rr=Math.min(r,w/2,h/2); ctx.beginPath(); ctx.moveTo(x+rr,y); ctx.arcTo(x+w,y,x+w,y+h,rr); ctx.arcTo(x+w,y+h,x,y+h,rr); ctx.arcTo(x,y+h,x,y,rr); ctx.arcTo(x,y,x+w,y,rr); ctx.closePath();
  }

  function clamp(v,min,max){ return Math.max(min,Math.min(max,v)); }

  camera.x = Math.max(0, startPos.x - canvas.clientWidth / 2);
  camera.y = Math.max(0, startPos.y - canvas.clientHeight / 2);
  draw(0);
})();
