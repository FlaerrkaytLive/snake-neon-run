const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const comboEl = document.getElementById("combo");
const comboCard = document.getElementById("comboCard");
const comboBurst = document.getElementById("comboBurst");
const overlay = document.getElementById("overlay");
const overlayLabel = document.getElementById("overlayLabel");
const overlayTitle = document.getElementById("overlayTitle");
const missionPreview = document.getElementById("missionPreview");
const missionPreviewText = document.getElementById("missionPreviewText");
const startButton = document.getElementById("startButton");
const soundButton = document.getElementById("soundButton");
const pauseButton = document.getElementById("pauseButton");
const pauseIcon = pauseButton.querySelector(".pause-icon");
const resultStats = document.getElementById("resultStats");
const resultScore = document.getElementById("resultScore");
const resultBest = document.getElementById("resultBest");
const resultFoods = document.getElementById("resultFoods");
const newRecordBadge = document.getElementById("newRecordBadge");
const achievementRow = document.getElementById("achievementRow");
const readyContent = document.querySelector(".ready-content");
const currencyEl = document.getElementById("currency");
const streakCount = document.getElementById("streakCount");
const endReason = document.getElementById("endReason");
const bestCard = document.getElementById("bestCard");
const recordToast = document.getElementById("recordToast");
const boardShell = document.getElementById("boardShell");
const levelName = document.getElementById("levelName");
const shieldPill = document.getElementById("shieldPill");
const shieldCount = document.getElementById("shieldCount");
const missionProgress = document.getElementById("missionProgress");
const missionBar = document.getElementById("missionBar");

const size = 20;
const cell = canvas.width / size;
const vectors = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

let snake = [];
let food = { x: 15, y: 10 };
let bonus = null;
let bonusExpiresAt = 0;
let direction = vectors.right;
let nextDirection = vectors.right;
let score = 0;
let foods = 0;
let combo = 1;
let comboDeadline = 0;
let shield = 0;
let best = Number(localStorage.getItem("snake-best") || 0);
let muted = localStorage.getItem("snake-muted") === "1";
let running = false;
let paused = false;
let lastTick = 0;
let particles = [];
let floaters = [];
let audioContext = null;
let animationFrame = 0;
let runStartBest = best;
let attempts = Number(localStorage.getItem("snake-attempts") || 0);
let achievementState = JSON.parse(localStorage.getItem("snake-achievements") || "{}");
let crystals = Number(localStorage.getItem("snake-crystals") || 0);
let streak = Number(localStorage.getItem("snake-streak") || 0);
let inputQueue = [];
let endPending = false;
let endTimeout = 0;
let numberRaf = 0;

currencyEl.textContent = crystals;
streakCount.textContent = `Серия ${streak}`;

bestEl.textContent = best;
if (muted) soundButton.classList.add("muted");

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getDailyProgress() {
  const stored = JSON.parse(localStorage.getItem("snake-daily") || "{}");
  if (stored.date !== todayKey()) return { date: todayKey(), foods: 0, claimed: false };
  return stored;
}

let daily = getDailyProgress();

function saveProgress() {
  localStorage.setItem("snake-best", String(best));
  localStorage.setItem("snake-daily", JSON.stringify(daily));
  localStorage.setItem("snake-muted", muted ? "1" : "0");
  localStorage.setItem("snake-attempts", String(attempts));
  localStorage.setItem("snake-achievements", JSON.stringify(achievementState));
  localStorage.setItem("snake-crystals", String(crystals));
  localStorage.setItem("snake-streak", String(streak));
}

function updateMission() {
  missionProgress.textContent = `${Math.min(daily.foods, 5)} / 5`;
  missionBar.style.width = `${Math.min(daily.foods / 5 * 100, 100)}%`;
  missionPreviewText.textContent = daily.claimed ? "Награда получена — отлично!" : "Собери 5 кристаллов";
}

function reset() {
  runStartBest = best;
  inputQueue = [];
  endPending = false;
  snake = [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 }
  ];
  direction = vectors.right;
  nextDirection = vectors.right;
  score = 0;
  foods = 0;
  combo = 1;
  comboDeadline = 0;
  shield = 0;
  bonus = null;
  bonusExpiresAt = 0;
  particles = [];
  floaters = [];
  scoreEl.textContent = "0";
  comboEl.textContent = "×1";
  shieldCount.textContent = "0";
  shieldPill.classList.add("empty");
  levelName.textContent = "ЗОНА 1";
  startButton.classList.add("ready-pulse");
  placeFood();
  updateMission();
  draw(performance.now());
}

function isOccupied(x, y) {
  return snake.some(part => part.x === x && part.y === y);
}

function placeFood() {
  const free = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isOccupied(x, y) && (!bonus || bonus.x !== x || bonus.y !== y)) free.push({ x, y });
    }
  }
  food = free[Math.floor(Math.random() * free.length)] || { x: 10, y: 10 };
}

function placeBonus(now) {
  const free = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isOccupied(x, y) && (food.x !== x || food.y !== y)) free.push({ x, y });
    }
  }
  bonus = free[Math.floor(Math.random() * free.length)] || null;
  bonusExpiresAt = now + 8000;
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

function drawGrid(time) {
  ctx.fillStyle = "#111713";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const gradient = ctx.createRadialGradient(300, 300, 30, 300, 300, 430);
  gradient.addColorStop(0, "rgba(186,255,57,.055)");
  gradient.addColorStop(.55, "rgba(186,255,57,.012)");
  gradient.addColorStop(1, "rgba(0,0,0,.28)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(186,255,57,.045)";
  ctx.lineWidth = 1;
  for (let i = 1; i < size; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell);
    ctx.lineTo(canvas.width, i * cell);
    ctx.stroke();
  }

  const pulse = 1 + Math.sin(time / 180) * .08;
  ctx.save();
  ctx.shadowColor = "#baff39";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#baff39";
  ctx.beginPath();
  ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * .34 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#efffd2";
  ctx.beginPath();
  ctx.arc(food.x * cell + cell * .44, food.y * cell + cell * .38, cell * .09, 0, Math.PI * 2);
  ctx.fill();

  if (bonus) {
    ctx.save();
    ctx.translate(bonus.x * cell + cell / 2, bonus.y * cell + cell / 2);
    ctx.rotate(time / 900);
    ctx.shadowColor = "#63f7ff";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#63f7ff";
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 11);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSnake() {
  snake.forEach((part, index) => {
    const inset = index === 0 ? 2 : 3;
    const alpha = 1 - Math.min(index / 55, .32);
    ctx.save();
    if (index === 0) {
      ctx.shadowColor = "#baff39";
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = index === 0 ? "#c7ff59" : `rgba(155,255,57,${alpha})`;
    roundedRect(part.x * cell + inset, part.y * cell + inset, cell - inset * 2, cell - inset * 2, index === 0 ? 8 : 6);
    ctx.restore();
  });

  if (!snake.length) return;
  const head = snake[0];
  ctx.fillStyle = "#10150e";
  const ex = direction.x !== 0 ? (direction.x > 0 ? cell * .68 : cell * .32) : cell * .35;
  const ey = direction.y !== 0 ? (direction.y > 0 ? cell * .68 : cell * .32) : cell * .35;
  ctx.beginPath();
  ctx.arc(head.x * cell + ex, head.y * cell + ey, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(head.x * cell + (direction.x !== 0 ? ex : cell * .65), head.y * cell + (direction.y !== 0 ? ey : cell * .65), 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles() {
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= .97;
    p.vy *= .97;
    p.life -= .035;
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  floaters = floaters.filter(f => f.life > 0);
  floaters.forEach(f => {
    f.y -= .55;
    f.life -= .018;
    ctx.globalAlpha = Math.max(f.life, 0);
    ctx.fillStyle = f.color;
    ctx.font = "900 22px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;
  ctx.textAlign = "start";
}

function draw(time) {
  drawGrid(time);
  drawSnake();
  drawParticles();
}

function spawnParticles(x, y, color, amount) {
  for (let i = 0; i < amount && particles.length < 90; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 3.2;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      radius: 2 + Math.random() * 4,
      color
    });
  }
}

function ensureAudio() {
  if (!audioContext) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioContext = new AudioContext();
  }
  if (audioContext?.state === "suspended") audioContext.resume();
  return audioContext;
}

function beep(frequency, duration, volume = .025) {
  if (muted) return;
  const audio = ensureAudio();
  if (!audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = frequency;
  oscillator.type = "sine";
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}

function vibrate(pattern) {
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}

function bump(element) {
  element.classList.remove("bump", "hot");
  void element.offsetWidth;
  element.classList.add("bump");
  if (comboCard === element) element.classList.toggle("hot", combo > 1);
  setTimeout(() => element.classList.remove("bump"), 230);
}

function showCombo() {
  comboBurst.textContent = `×${combo}`;
  comboBurst.classList.remove("show");
  void comboBurst.offsetWidth;
  comboBurst.classList.add("show");
}

function updateDaily() {
  daily.foods += 1;
  if (daily.foods >= 5 && !daily.claimed) {
    daily.claimed = true;
    crystals += 25;
    currencyEl.textContent = crystals;
    floaters.push({ x: 300, y: 80, text: "+25 КРИСТАЛЛОВ", color: "#63f7ff", life: 1 });
    beep(660, .12, .04);
  }
  saveProgress();
  updateMission();
}

function tick(now) {
  if (inputQueue.length) nextDirection = inputQueue.shift();
  direction = nextDirection;
  const head = snake[0];
  const next = { x: head.x + direction.x, y: head.y + direction.y };
  const wallHit = next.x < 0 || next.x >= size || next.y < 0 || next.y >= size;
  const willEat = next.x === food.x && next.y === food.y;
  const collisionBody = willEat ? snake : snake.slice(0, -1);
  const selfHit = collisionBody.some(part => part.x === next.x && part.y === next.y);

  if (wallHit || selfHit) {
    if (shield > 0) {
      shield -= 1;
      shieldCount.textContent = shield;
      shieldPill.classList.toggle("empty", shield === 0);
      spawnParticles(head.x * cell + cell / 2, head.y * cell + cell / 2, "#63f7ff", 24);
      floaters.push({ x: 300, y: 250, text: "ЩИТ АКТИВЕН", color: "#63f7ff", life: 1 });
      beep(720, .12, .035);
      vibrate([20, 20, 30]);
      const safeVectors = [vectors.up, vectors.right, vectors.down, vectors.left];
      const safe = safeVectors.find(v => {
        const candidate = { x: head.x + v.x, y: head.y + v.y };
        return candidate.x >= 0 && candidate.x < size && candidate.y >= 0 && candidate.y < size &&
          !snake.slice(0, -1).some(part => part.x === candidate.x && part.y === candidate.y);
      });
      if (safe) {
        direction = safe;
        nextDirection = safe;
      }
      return;
    }
    endGame(wallHit ? "Стена остановила змейку" : "Змейка столкнулась сама с собой");
    return;
  }

  snake.unshift(next);
  let ate = false;
  if (next.x === food.x && next.y === food.y) {
    ate = true;
  }

  if (ate) {
    foods += 1;
    crystals += 1;
    currencyEl.textContent = crystals;
    if (now < comboDeadline) combo = Math.min(combo + 1, 5);
    else combo = 1;
    comboDeadline = now + 2800;
    const points = 10 * combo;
    score += points;
    scoreEl.textContent = score;
    comboEl.textContent = `×${combo}`;
    bump(scoreEl.parentElement);
    bump(comboCard);
    if (combo > 1) showCombo();
    if (score > best) {
      best = score;
      bestEl.textContent = best;
      bump(bestCard);
      recordToast.classList.remove("show");
      void recordToast.offsetWidth;
      recordToast.classList.add("show");
    }
    spawnParticles(next.x * cell + cell / 2, next.y * cell + cell / 2, "#baff39", 18);
    floaters.push({ x: next.x * cell + cell / 2, y: next.y * cell + 12, text: `+${points}`, color: "#efffd2", life: 1 });
    beep(420 + combo * 55, .075, .032);
    vibrate(combo > 1 ? [12, 18, 12] : 10);
    updateDaily();
    placeFood();

    if (foods > 0 && foods % 5 === 0) placeBonus(now);
  } else if (bonus && next.x === bonus.x && next.y === bonus.y) {
    snake.pop();
    score += 50;
    shield = Math.min(shield + 1, 3);
    scoreEl.textContent = score;
    comboEl.textContent = "ЩИТ";
    comboCard.classList.add("hot");
    shieldCount.textContent = shield;
    shieldPill.classList.remove("empty");
    spawnParticles(next.x * cell + cell / 2, next.y * cell + cell / 2, "#63f7ff", 36);
    floaters.push({ x: next.x * cell + cell / 2, y: next.y * cell + 8, text: "+50 • ЩИТ", color: "#63f7ff", life: 1 });
    if (score > best) {
      best = score;
      bestEl.textContent = best;
      bump(bestCard);
      recordToast.classList.remove("show");
      void recordToast.offsetWidth;
      recordToast.classList.add("show");
    }
    bonus = null;
    beep(880, .14, .04);
    vibrate([25, 30, 50]);
  } else {
    snake.pop();
  }

  if (bonus && now >= bonusExpiresAt) bonus = null;
  if (now >= comboDeadline && combo !== 1) {
    combo = 1;
    comboEl.textContent = "×1";
    comboCard.classList.remove("hot");
  }

  const level = Math.min(5, 1 + Math.floor(foods / 5));
  levelName.textContent = `ЗОНА ${level}`;
  saveProgress();
}

function loop(time) {
  if (!running) return;
  if (!paused) {
    const level = Math.min(5, 1 + Math.floor(foods / 5));
    const interval = Math.max(68, 116 - foods * 2);
    if (time - lastTick >= interval) {
      tick(time);
      lastTick = time;
    }
  }
  draw(time);
  animationFrame = requestAnimationFrame(loop);
}

function startGame() {
  cancelAnimationFrame(animationFrame);
  cancelAnimationFrame(numberRaf);
  clearTimeout(endTimeout);
  reset();
  attempts += 1;
  streak = attempts;
  streakCount.textContent = `Серия ${streak}`;
  running = true;
  paused = false;
  lastTick = performance.now();
  overlay.classList.add("hidden");
  missionPreview.hidden = true;
  resultStats.hidden = true;
  readyContent.hidden = false;
  readyContent.style.opacity = "1";
  startButton.classList.add("ready-pulse");
  pauseIcon.classList.remove("playing");
  beep(330, .08, .03);
  animationFrame = requestAnimationFrame(loop);
}

function endGame(reason = "Рейс завершён") {
  if (endPending) return;
  endPending = true;
  running = false;
  cancelAnimationFrame(animationFrame);
  boardShell.classList.add("ending");
  endTimeout = setTimeout(() => showEndScreen(reason), 420);
}

function showEndScreen(reason) {
  boardShell.classList.remove("ending");
  endReason.textContent = reason;
  beep(110, .22, .045);
  vibrate([45, 35, 80]);
  const isNewRecord = score > runStartBest;
  missionPreview.hidden = true;
  resultStats.hidden = false;
  readyContent.hidden = false;
  readyContent.style.opacity = "1";
  startButton.classList.remove("ready-pulse");
  resultBest.textContent = best;
  resultFoods.textContent = foods;
  newRecordBadge.hidden = !isNewRecord;
  animateNumber(resultScore, score);
  showAchievements(isNewRecord);
  overlayLabel.textContent = score >= best && score > 0 ? "НОВЫЙ РЕКОРД" : "РЕЙД ЗАВЕРШЁН";
  overlayTitle.textContent = "ЕЩЁ ПОПЫТКА?";
  startButton.querySelector("span").textContent = "ИГРАТЬ СНОВА";
  overlay.classList.remove("hidden");
  spawnParticles(300, 300, isNewRecord ? "#baff39" : "#63f7ff", isNewRecord ? 54 : 28);
  if (isNewRecord) {
    beep(660, .12, .04);
    setTimeout(() => beep(880, .16, .035), 120);
  }
  showResultSparks(isNewRecord);
  saveProgress();
  draw(performance.now());
}

function animateNumber(element, value) {
  element.textContent = "0";
  element.classList.remove("counting");
  const duration = 520;
  const start = performance.now();
  function step(time) {
    const progress = Math.min((time - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = Math.round(value * eased);
    if (progress < 1) numberRaf = requestAnimationFrame(step);
    else {
      element.textContent = value;
      element.classList.add("counting");
      setTimeout(() => element.classList.remove("counting"), 450);
    }
  }
  numberRaf = requestAnimationFrame(step);
}

function showAchievements(isNewRecord) {
  const chips = [];
  if (foods >= 5) chips.push("◆ МАРАТОН 5");
  if (foods >= 10) chips.push("◆ ГОРЯЧИЙ РЕЙД");
  if (shield > 0) chips.push("◈ ЩИТ СОХРАНЁН");
  if (isNewRecord) chips.push("★ РЕКОРД");
  if (!chips.length) chips.push("◆ ПЕРВАЯ ПОПЫТКА");

  achievementRow.innerHTML = chips.map((chip, index) =>
    `<span class="achievement-chip" style="animation-delay:${index * 70}ms">${chip}</span>`
  ).join("");

  if (foods >= 5) achievementState["first_five"] = true;
  if (foods >= 10) achievementState["ten_food"] = true;
  if (isNewRecord) achievementState["record"] = true;
}

function showResultSparks(isNewRecord) {
  document.querySelectorAll(".result-spark").forEach(spark => spark.remove());
  for (let i = 0; i < 14; i++) {
    const spark = document.createElement("i");
    spark.className = "result-spark";
    spark.style.setProperty("--spark-angle", `${i * (360 / 14)}deg`);
    spark.style.setProperty("--spark-delay", `${(i % 5) * 35}ms`);
    spark.style.setProperty("--spark-color", isNewRecord ? "#baff39" : "#63f7ff");
    overlay.appendChild(spark);
  }
  setTimeout(() => document.querySelectorAll(".result-spark").forEach(spark => spark.remove()), 1200);
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  pauseIcon.classList.toggle("playing", paused);
  if (paused) {
    readyContent.hidden = false;
    readyContent.style.opacity = "1";
    missionPreview.hidden = true;
    resultStats.hidden = true;
    overlayLabel.textContent = "НЕОНОВЫЙ РЕЙД";
    overlayTitle.textContent = "ПАУЗА";
    startButton.querySelector("span").textContent = "ПРОДОЛЖИТЬ";
    missionPreview.hidden = true;
    resultStats.hidden = true;
    overlay.classList.remove("hidden");
  } else {
    overlay.classList.add("hidden");
  }
}

function setDirection(name) {
  if (!running || paused) return;
  const next = vectors[name];
  const base = inputQueue.length ? inputQueue[inputQueue.length - 1] : direction;
  if (next.x + base.x === 0 && next.y + base.y === 0) return;
  if (inputQueue.length < 2) inputQueue.push(next);
}

window.addEventListener("keydown", event => {
  const keys = {
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down",
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right"
  };
  if (keys[event.key]) {
    event.preventDefault();
    setDirection(keys[event.key]);
  }
  if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    if (running && paused) togglePause();
    else if (!running) startGame();
  }
  if (event.key === "Escape") togglePause();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && running && !paused) togglePause();
});

document.querySelectorAll("[data-direction]").forEach(button => {
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    setDirection(button.dataset.direction);
  });
});

startButton.addEventListener("click", () => {
  if (running && paused) togglePause();
  else startGame();
});

pauseButton.addEventListener("click", togglePause);

soundButton.addEventListener("click", () => {
  muted = !muted;
  soundButton.classList.toggle("muted", muted);
  soundButton.setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук");
  saveProgress();
  if (!muted) beep(520, .06, .025);
});

let touchStart = null;
canvas.addEventListener("touchstart", event => {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });

canvas.addEventListener("touchend", event => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
  setDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
}, { passive: true });

reset();
