const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('scoreValue');
const coinsEl = document.getElementById('coinsValue');
const phaseEl = document.getElementById('phaseValue');
const timerEl = document.getElementById('timerValue');
const bestEl = document.getElementById('bestValue');
const livesEl = document.getElementById('livesValue');
const overlayEl = document.getElementById('overlay');
const overlayTitleEl = document.getElementById('overlayTitle');
const overlaySubtitleEl = document.getElementById('overlaySubtitle');
const startBtn = document.getElementById('startBtn');
const level2Btn = document.getElementById('level2Btn');
const restartBtn = document.getElementById('restartBtn');
const leftBtn = document.getElementById('leftBtn');
const rightBtn = document.getElementById('rightBtn');
const jumpBtn = document.getElementById('jumpBtn');

let width = 0;
let height = 0;
let dpr = 1;
let lastTime = 0;
let turbineAngle = 0;

let gameState = 'menu'; // 'menu' | 'playing' | 'gameover'
let score = 0;
let coinCount = 0;
let phase = 1;
const PHASE_DURATION = 30;
let phaseTimer = PHASE_DURATION;
let bestScore = Number(localStorage.getItem('dynamo_best') || 0);
let level2Unlocked = localStorage.getItem('dynamo_level2_unlocked') === 'true';
bestEl.textContent = bestScore;

function updateLevel2Button() {
  level2Btn.disabled = !level2Unlocked;
  level2Btn.textContent = level2Unlocked ? 'LEVEL 2' : 'LEVEL 2 (LOCKED)';
}
updateLevel2Button();

const keys = new Set();

const player = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  radius: 14,
  angle: 0,
  speed: 2200,
  drag: 5.5,
  gravity: 1350,
  jumpVelocity: -580,
  onGround: false,
  shield: 3,
  invulnTimer: 0,
  dashCooldown: 0,
  dashTimer: 0,
  speedBoostTimer: 0,
  magnetTimer: 0,
  trail: [],
};

const cells = [];
const coins = [];
const hazards = [];
const obstacles = [];
const enemies = [];
const powerUps = [];
let powerUpSpawnTimer = 5;
let boss = null;
let hazardSpawnTimer = 0;
let groundHeight = 76;
let keyItem = null;
let keySpawnTimer = 4;

const particles = Array.from({ length: 48 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.8 + Math.random() * 1.8,
  speedY: -0.015 - Math.random() * 0.025,
  drift: (Math.random() - 0.5) * 0.01,
  alpha: 0.12 + Math.random() * 0.25,
}));

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (gameState === 'menu') {
    player.x = width * 0.5;
    player.y = height * 0.5;
  }
}

function spawnCell() {
  const margin = 50;
  const maxY = Math.max(120, height - groundHeight - margin);
  cells.push({
    x: margin + Math.random() * Math.max(100, width - margin * 2),
    y: margin + Math.random() * (maxY - margin),
    radius: 9,
    pulse: Math.random() * Math.PI * 2,
  });
}

function spawnCoin() {
  const margin = 50;
  const maxY = Math.max(120, height - groundHeight - margin);
  coins.push({
    x: margin + Math.random() * Math.max(100, width - margin * 2),
    y: margin + Math.random() * (maxY - margin),
    radius: 10,
    spin: Math.random() * Math.PI * 2,
  });
}

function spawnObstacles() {
  obstacles.length = 0;
  const groundY = height - groundHeight;
  const specs = [
    // Static platforms & ground pillars
    { xRatio: 0.16, yOffset: 115, w: 100, h: 20 },
    { xRatio: 0.5, yOffset: 220, w: 120, h: 20 },
    { xRatio: 0.84, yOffset: 115, w: 100, h: 20 },
    { xRatio: 0.28, yOffset: 76, w: 36, h: 76 },
    { xRatio: 0.72, yOffset: 76, w: 36, h: 76 },
    { xRatio: 0.5, yOffset: 54, w: 48, h: 54 },
    // Moving obstacles
    { xRatio: 0.35, yOffset: 165, w: 96, h: 18, vx: 110, range: 90 },
    { xRatio: 0.65, yOffset: 165, w: 96, h: 18, vx: -110, range: 90 },
  ];

  for (const s of specs) {
    const x = Math.max(24, Math.min(width - s.w - 24, width * s.xRatio - s.w * 0.5));
    const y = Math.max(60, groundY - s.yOffset);
    obstacles.push({
      x,
      y,
      originX: x,
      w: s.w,
      h: s.h,
      vx: s.vx || 0,
      range: s.range || 0,
    });
  }
}

function updateObstacles(dt) {
  for (const obs of obstacles) {
    if (!obs.vx) continue;
    obs.x += obs.vx * dt;
    if (obs.x > obs.originX + obs.range) {
      obs.x = obs.originX + obs.range;
      obs.vx *= -1;
    } else if (obs.x < obs.originX - obs.range) {
      obs.x = obs.originX - obs.range;
      obs.vx *= -1;
    }
  }
}

function spawnEnemies() {
  enemies.length = 0;
  const groundY = height - groundHeight;
  const specs = [
    { xRatio: 0.2, y: groundY - 16, vx: 130, radius: 15 },
    { xRatio: 0.8, y: groundY - 16, vx: -150, radius: 15 },
    { xRatio: 0.5, y: Math.max(90, groundY - 260), vx: 170, radius: 14 },
  ];

  for (const s of specs) {
    enemies.push({
      x: width * s.xRatio,
      y: s.y,
      vx: s.vx,
      radius: s.radius,
      pulse: Math.random() * Math.PI * 2,
    });
  }
}

function updateEnemies(dt) {
  for (const e of enemies) {
    e.x += e.vx * dt;
    e.pulse += dt * 6;

    if (e.x < e.radius + 10) {
      e.x = e.radius + 10;
      e.vx = Math.abs(e.vx);
    } else if (e.x > width - e.radius - 10) {
      e.x = width - e.radius - 10;
      e.vx = -Math.abs(e.vx);
    }

    if (player.invulnTimer <= 0 && player.dashTimer <= 0) {
      const dist = Math.hypot(player.x - e.x, player.y - e.y);
      if (dist < player.radius + e.radius - 2) {
        player.shield -= 1;
        renderLives();
        player.invulnTimer = 1.2;
        if (player.shield <= 0) {
          endGame();
          return;
        }
      }
    }
  }
}

function spawnPowerUp() {
  const types = ['speed', 'shield', 'magnet'];
  const type = types[Math.floor(Math.random() * types.length)];
  const margin = 60;
  const maxY = Math.max(130, height - groundHeight - margin);
  powerUps.push({
    x: margin + Math.random() * Math.max(100, width - margin * 2),
    y: margin + Math.random() * (maxY - margin),
    radius: 13,
    type,
    pulse: 0,
  });
}

function spawnKey() {
  const margin = 64;
  const maxY = Math.max(130, height - groundHeight - margin);
  keyItem = {
    x: margin + Math.random() * Math.max(100, width - margin * 2),
    y: margin + Math.random() * (maxY - margin),
    radius: 13,
    pulse: 0,
  };
}

function spawnHazard() {
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (edge === 0) {
    x = Math.random() * width;
    y = -20;
  } else if (edge === 1) {
    x = width + 20;
    y = Math.random() * height;
  } else if (edge === 2) {
    x = Math.random() * width;
    y = height + 20;
  } else {
    x = -20;
    y = Math.random() * height;
  }

  const targetX = width * (0.25 + Math.random() * 0.5);
  const targetY = height * (0.25 + Math.random() * 0.5);
  const angle = Math.atan2(targetY - y, targetX - x);
  const speed = 130 + Math.random() * 110 + Math.min(score * 2, 160);

  hazards.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 10 + Math.random() * 6,
    spin: (Math.random() - 0.5) * 6,
    angle: 0,
  });
}

function renderLives() {
  const count = Math.max(0, Math.min(3, player.shield));
  livesEl.textContent = '♥'.repeat(count) + '♡'.repeat(3 - count);
}

function startGame(startPhase = 1) {
  score = 0;
  coinCount = 0;
  phase = startPhase;
  phaseTimer = PHASE_DURATION;
  scoreEl.textContent = score;
  coinsEl.textContent = coinCount;
  phaseEl.textContent = phase;
  timerEl.textContent = Math.ceil(phaseTimer);
  player.x = width * 0.5;
  player.y = height * 0.5;
  player.vx = 0;
  player.vy = 0;
  player.shield = 3;
  player.invulnTimer = 1.0;
  player.dashCooldown = 0;
  player.dashTimer = 0;
  player.speedBoostTimer = 0;
  player.magnetTimer = 0;
  player.trail.length = 0;
  renderLives();

  cells.length = 0;
  coins.length = 0;
  hazards.length = 0;
  powerUps.length = 0;
  powerUpSpawnTimer = 5;
  boss = null;
  spawnObstacles();
  spawnEnemies();
  if (startPhase >= 2) {
    spawnBoss();
  }
  hazardSpawnTimer = 0.6;
  keyItem = null;
  keySpawnTimer = 3.5;

  for (let i = 0; i < 4; i++) {
    spawnCell();
  }
  for (let i = 0; i < 3; i++) {
    spawnCoin();
  }

  gameState = 'playing';
  overlayEl.classList.add('hidden');
}

function spawnBoss() {
  boss = {
    x: width * 0.5,
    y: 110,
    vx: 155,
    radius: 34,
    hp: 5,
    maxHp: 5,
    hitFlash: 0,
    pulse: 0,
  };
}

function updateBoss(dt) {
  if (!boss) return;
  boss.x += boss.vx * dt;
  boss.pulse += dt * 4;
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);

  if (boss.x < boss.radius + 24) {
    boss.x = boss.radius + 24;
    boss.vx = Math.abs(boss.vx);
  } else if (boss.x > width - boss.radius - 24) {
    boss.x = width - boss.radius - 24;
    boss.vx = -Math.abs(boss.vx);
  }

  const dist = Math.hypot(player.x - boss.x, player.y - boss.y);
  if (dist < player.radius + boss.radius) {
    const stomping = player.vy > 0 && player.y < boss.y - boss.radius * 0.35;
    if (player.dashTimer > 0 || stomping) {
      if (boss.hitFlash <= 0) {
        boss.hp -= 1;
        boss.hitFlash = 0.45;
        score += 100;
        scoreEl.textContent = score;
        player.vy = -420;
        player.invulnTimer = 0.6;
        if (boss.hp <= 0) {
          boss = null;
          showVictory();
          return;
        }
      }
    } else if (player.invulnTimer <= 0) {
      player.shield -= 1;
      renderLives();
      player.invulnTimer = 1.2;
      if (player.shield <= 0) {
        endGame();
      }
    }
  }
}

function drawBoss() {
  if (!boss) return;
  const bob = Math.sin(boss.pulse) * 4;
  ctx.save();
  ctx.translate(boss.x, boss.y + bob);

  // Boss aura
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = boss.hitFlash > 0 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(168, 85, 247, 0.24)';
  ctx.fill();

  // Boss core
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.fillStyle = boss.hitFlash > 0 ? '#f8fafc' : '#7e22ce';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e9d5ff';
  ctx.stroke();

  // Boss eyes
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(-11, -4, 4.5, 0, Math.PI * 2);
  ctx.arc(11, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Boss HP bar
  const barW = 76;
  const barH = 8;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-barW / 2, -boss.radius - 20, barW, barH);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-barW / 2, -boss.radius - 20, barW * (boss.hp / boss.maxHp), barH);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.strokeRect(-barW / 2, -boss.radius - 20, barW, barH);

  ctx.restore();
}

function showVictory() {
  gameState = 'victory';
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('dynamo_best', String(bestScore));
    bestEl.textContent = bestScore;
  }
  overlayTitleEl.textContent = 'VICTORY!';
  overlaySubtitleEl.innerHTML = `Final Boss Defeated!<br />Score: <strong>${score}</strong> &bull; Coins: <strong>${coinCount}</strong> &bull; Best: <strong>${bestScore}</strong>`;
  startBtn.textContent = 'PLAY AGAIN';
  restartBtn.style.display = 'inline-block';
  level2Btn.style.display = 'none';
  overlayEl.classList.remove('hidden');
}

function showLevelComplete() {
  gameState = 'levelComplete';
  level2Unlocked = true;
  localStorage.setItem('dynamo_level2_unlocked', 'true');
  updateLevel2Button();
  overlayTitleEl.textContent = 'LEVEL 1 COMPLETE!';
  overlaySubtitleEl.innerHTML = `Score: <strong>${score}</strong> &bull; Coins: <strong>${coinCount}</strong> &bull; Lives: <strong>${player.shield}/3</strong><br />Press <strong>Space</strong> or click below for Phase 2.`;
  startBtn.textContent = 'NEXT LEVEL';
  overlayEl.classList.remove('hidden');
}

function continueNextLevel() {
  phase = 2;
  phaseTimer = PHASE_DURATION;
  phaseEl.textContent = phase;
  timerEl.textContent = Math.ceil(phaseTimer);
  player.invulnTimer = 1.0;
  spawnBoss();
  gameState = 'playing';
  overlayEl.classList.add('hidden');
}

function endGame() {
  gameState = 'gameover';
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('dynamo_best', String(bestScore));
    bestEl.textContent = bestScore;
  }
  overlayTitleEl.textContent = 'SYSTEM OFFLINE';
  overlaySubtitleEl.innerHTML = `Final Score: <strong>${score}</strong> &bull; Coins: <strong>${coinCount}</strong> &bull; Phase: <strong>${phase}</strong> &bull; Best: <strong>${bestScore}</strong><br />Press <strong>Space</strong> or click below to retry.`;
  startBtn.textContent = 'RETRY';
  restartBtn.style.display = 'inline-block';
  level2Btn.style.display = 'inline-block';
  overlayEl.classList.remove('hidden');
}

function triggerJump() {
  if (gameState !== 'playing' || !player.onGround) return;
  player.vy = player.jumpVelocity;
  player.onGround = false;
}

function triggerDash() {
  if (gameState !== 'playing' || player.dashCooldown > 0) return;

  let dx = 0;
  let dy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;

  const len = Math.hypot(dx, dy);
  const dirX = len > 0 ? dx / len : Math.cos(player.angle);
  const dirY = len > 0 ? dy / len : Math.sin(player.angle);

  player.vx = dirX * 680;
  player.vy = dirY * 680;
  player.dashTimer = 0.16;
  player.dashCooldown = 0.9;
}

function resolveObstacleCollisions() {
  for (const obs of obstacles) {
    const closestX = Math.max(obs.x, Math.min(player.x, obs.x + obs.w));
    const closestY = Math.max(obs.y, Math.min(player.y, obs.y + obs.h));
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < player.radius * player.radius) {
      const dist = Math.sqrt(distSq);
      if (dist === 0) {
        player.y = obs.y - player.radius;
        player.vy = 0;
        player.onGround = true;
        continue;
      }

      const overlap = player.radius - dist;
      const nx = dx / dist;
      const ny = dy / dist;

      player.x += nx * overlap;
      player.y += ny * overlap;

      if (ny < -0.5 && player.vy >= 0) {
        player.vy = 0;
        player.onGround = true;
      } else if (ny > 0.5 && player.vy < 0) {
        player.vy = 0;
      } else if (Math.abs(nx) > 0.5) {
        player.vx = 0;
      }
    }
  }
}

function updatePlayer(dt) {
  let moveX = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

  if (moveX !== 0) {
    const activeSpeed = player.speedBoostTimer > 0 ? player.speed * 1.45 : player.speed;
    player.vx += moveX * activeSpeed * dt;
    player.angle = moveX > 0 ? 0 : Math.PI;
  }

  const dragFactor = Math.exp(-player.drag * dt);
  player.vx *= dragFactor;
  player.vy += player.gravity * dt;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep player inside viewport and on ground
  const pad = player.radius + 6;
  const groundY = height - groundHeight - pad;
  if (player.x < pad) {
    player.x = pad;
    player.vx = 0;
  } else if (player.x > width - pad) {
    player.x = width - pad;
    player.vx = 0;
  }
  if (player.y < pad) {
    player.y = pad;
    player.vy = 0;
  } else if (player.y >= groundY) {
    player.y = groundY;
    player.vy = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }

  resolveObstacleCollisions();

  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
  if (player.speedBoostTimer > 0) player.speedBoostTimer = Math.max(0, player.speedBoostTimer - dt);
  if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);

  player.trail.push({ x: player.x, y: player.y, alpha: player.dashTimer > 0 ? 0.7 : 0.35 });
  if (player.trail.length > 14) player.trail.shift();
  for (const t of player.trail) {
    t.alpha *= 0.86;
  }
}

function updateGame(dt) {
  if (gameState !== 'playing') return;

  phaseTimer -= dt;
  if (phaseTimer <= 0) {
    if (phase === 1) {
      phaseTimer = 0;
      timerEl.textContent = 0;
      showLevelComplete();
      return;
    }
    phase += 1;
    phaseTimer = PHASE_DURATION;
    phaseEl.textContent = phase;
  }
  timerEl.textContent = Math.ceil(phaseTimer);

  updateObstacles(dt);
  updateEnemies(dt);
  updateBoss(dt);
  updatePowerUps(dt);
  if (gameState !== 'playing') return;
  updatePlayer(dt);

  // Collect energy cells
  for (let i = cells.length - 1; i >= 0; i--) {
    const c = cells[i];
    c.pulse += dt * 4;
    const dist = Math.hypot(player.x - c.x, player.y - c.y);
    if (dist < player.radius + c.radius + 4) {
      cells.splice(i, 1);
      score += 10;
      scoreEl.textContent = score;
      spawnCell();
    }
  }

  // Collect coins
  for (let i = coins.length - 1; i >= 0; i--) {
    const coin = coins[i];
    coin.spin += dt * 4;
    const dist = Math.hypot(player.x - coin.x, player.y - coin.y);
    if (dist < player.radius + coin.radius + 4) {
      coins.splice(i, 1);
      coinCount += 1;
      score += 25;
      coinsEl.textContent = coinCount;
      scoreEl.textContent = score;
      spawnCoin();
    }
  }

  // Spawn & collect golden key
  if (!keyItem) {
    keySpawnTimer -= dt;
    if (keySpawnTimer <= 0) {
      spawnKey();
    }
  } else {
    keyItem.pulse += dt * 4.5;
    const keyDist = Math.hypot(player.x - keyItem.x, player.y - keyItem.y);
    if (keyDist < player.radius + keyItem.radius + 4) {
      score += 50;
      scoreEl.textContent = score;
      if (player.shield < 3) {
        player.shield += 1;
        shieldEl.textContent = player.shield;
      }
      keyItem = null;
      keySpawnTimer = 7 + Math.random() * 4;
    }
  }

  // Spawn & update hazards
  hazardSpawnTimer -= dt;
  if (hazardSpawnTimer <= 0) {
    spawnHazard();
    hazardSpawnTimer = Math.max(0.32, 1.15 - score * 0.004);
  }

  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.angle += h.spin * dt;

    if (h.x < -60 || h.x > width + 60 || h.y < -60 || h.y > height + 60) {
      hazards.splice(i, 1);
      continue;
    }

    if (player.invulnTimer <= 0 && player.dashTimer <= 0) {
      const dist = Math.hypot(player.x - h.x, player.y - h.y);
      if (dist < player.radius + h.radius - 2) {
        hazards.splice(i, 1);
        player.shield -= 1;
        renderLives();
        player.invulnTimer = 1.2;
        if (player.shield <= 0) {
          endGame();
          return;
        }
      }
    }
  }
}

function drawBackdrop(cx, cy, maxRadius) {
  // Colourful twilight-to-horizon sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height - groundHeight);
  skyGrad.addColorStop(0, '#1e1b4b');
  skyGrad.addColorStop(0.45, '#4c1d95');
  skyGrad.addColorStop(0.78, '#be185d');
  skyGrad.addColorStop(1, '#f97316');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height - groundHeight);

  // Glowing sun / horizon orb
  const sunY = height - groundHeight - 30;
  const sunGrad = ctx.createRadialGradient(cx, sunY, 10, cx, sunY, maxRadius * 0.42);
  sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
  sunGrad.addColorStop(0.45, 'rgba(251, 146, 60, 0.22)');
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, width, height - groundHeight);

  // Distant colourful layered hills
  const groundY = height - groundHeight;
  ctx.fillStyle = 'rgba(49, 46, 129, 0.65)';
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  for (let x = 0; x <= width + 80; x += 80) {
    const hillY = groundY - 48 - Math.sin(x * 0.008) * 28;
    ctx.lineTo(x, hillY);
  }
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();

  // Ground plane
  const groundGrad = ctx.createLinearGradient(0, groundY, 0, height);
  groundGrad.addColorStop(0, '#15803d');
  groundGrad.addColorStop(0.22, '#166534');
  groundGrad.addColorStop(1, '#052e16');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY, width, groundHeight);

  // Ground top highlight & subtle grass/tile trim
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, groundY, width, 4);

  ctx.strokeStyle = 'rgba(134, 239, 172, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, groundY + 4);
    ctx.lineTo(x - 16, height);
    ctx.stroke();
  }
}

function drawTurbine(cx, cy, radius, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const bladeCount = 12;
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);

    ctx.beginPath();
    ctx.moveTo(radius * 0.18, -radius * 0.04);
    ctx.quadraticCurveTo(radius * 0.55, -radius * 0.11, radius * 0.9, -radius * 0.02);
    ctx.lineTo(radius * 0.9, radius * 0.04);
    ctx.quadraticCurveTo(radius * 0.5, radius * 0.01, radius * 0.18, radius * 0.05);
    ctx.closePath();

    const bladeGrad = ctx.createLinearGradient(radius * 0.18, 0, radius * 0.9, 0);
    bladeGrad.addColorStop(0, '#101d28');
    bladeGrad.addColorStop(0.6, '#1b2f3f');
    bladeGrad.addColorStop(1, '#0b141c');
    ctx.fillStyle = bladeGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(95, 165, 200, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  const hubGrad = ctx.createRadialGradient(0, 0, radius * 0.02, 0, 0, radius * 0.2);
  hubGrad.addColorStop(0, '#1f3648');
  hubGrad.addColorStop(0.7, '#0f1c26');
  hubGrad.addColorStop(1, '#060c11');
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = hubGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(110, 190, 225, 0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawCells() {
  for (const c of cells) {
    const r = c.radius + Math.sin(c.pulse) * 1.8;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(94, 234, 212, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#5eead4';
    ctx.fill();
    ctx.restore();
  }
}

function drawCoins() {
  for (const coin of coins) {
    const scaleX = 0.45 + Math.abs(Math.cos(coin.spin)) * 0.55;
    ctx.save();
    ctx.translate(coin.x, coin.y);
    ctx.scale(scaleX, 1);

    ctx.beginPath();
    ctx.arc(0, 0, coin.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, coin.radius * 0.45, 0, Math.PI * 2);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }
}

function drawObstacles() {
  for (const obs of obstacles) {
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

    ctx.fillStyle = obs.vx ? '#f59e0b' : '#38bdf8';
    ctx.fillRect(obs.x, obs.y, obs.w, 4);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
    ctx.restore();
  }
}

function updatePowerUps(dt) {
  powerUpSpawnTimer -= dt;
  if (powerUpSpawnTimer <= 0 && powerUps.length < 2) {
    spawnPowerUp();
    powerUpSpawnTimer = 7 + Math.random() * 4;
  }

  // Magnet effect pulls nearby cells and coins toward player
  if (player.magnetTimer > 0) {
    for (const item of [...cells, ...coins]) {
      const dx = player.x - item.x;
      const dy = player.y - item.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < 240) {
        item.x += (dx / dist) * 260 * dt;
        item.y += (dy / dist) * 260 * dt;
      }
    }
  }

  for (let i = powerUps.length - 1; i >= 0; i--) {
    const p = powerUps[i];
    p.pulse += dt * 4;
    const dist = Math.hypot(player.x - p.x, player.y - p.y);
    if (dist < player.radius + p.radius + 4) {
      powerUps.splice(i, 1);
      if (p.type === 'speed') {
        player.speedBoostTimer = 6;
      } else if (p.type === 'shield') {
        if (player.shield < 3) {
          player.shield += 1;
          renderLives();
        } else {
          player.invulnTimer = 2.5;
        }
      } else if (p.type === 'magnet') {
        player.magnetTimer = 6;
      }
    }
  }
}

function drawPowerUps() {
  for (const p of powerUps) {
    const bob = Math.sin(p.pulse) * 3;
    const color = p.type === 'speed' ? '#38bdf8' : p.type === 'shield' ? '#4ade80' : '#c084fc';
    const label = p.type === 'speed' ? 'S' : p.type === 'shield' ? '+' : 'M';

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = `${color}33`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);

    ctx.restore();
  }
}

function drawEnemies() {
  for (const e of enemies) {
    const bob = Math.sin(e.pulse) * 2;
    ctx.save();
    ctx.translate(e.x, e.y + bob);

    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 1.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fca5a5';
    ctx.stroke();

    const dir = e.vx >= 0 ? 1 : -1;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(dir * 4, -3, 2.5, 0, Math.PI * 2);
    ctx.arc(dir * 9, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawKey() {
  if (!keyItem) return;
  const bob = Math.sin(keyItem.pulse) * 4;
  const kx = keyItem.x;
  const ky = keyItem.y + bob;

  ctx.save();
  ctx.translate(kx, ky);

  // Golden aura
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
  ctx.fill();

  // Key bow (ring)
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.stroke();

  // Key shaft & teeth
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(12, 0);
  ctx.moveTo(7, 0);
  ctx.lineTo(7, 5);
  ctx.moveTo(11, 0);
  ctx.lineTo(11, 6);
  ctx.stroke();

  ctx.restore();
}
function drawHazards() {
  for (const h of hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.angle);

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rad = i % 2 === 0 ? h.radius : h.radius * 0.55;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawPlayer() {
  // Motion trail
  for (let i = 0; i < player.trail.length; i++) {
    const t = player.trail[i];
    const ratio = (i + 1) / player.trail.length;
    ctx.beginPath();
    ctx.arc(t.x, t.y, player.radius * 0.65 * ratio, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(125, 211, 252, ${t.alpha * 0.45})`;
    ctx.fill();
  }

  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 14) % 2 === 0) {
    return;
  }

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Outer glow
  ctx.beginPath();
  ctx.arc(0, 0, player.radius * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = player.dashTimer > 0 ? 'rgba(94, 234, 212, 0.28)' : 'rgba(125, 211, 252, 0.14)';
  ctx.fill();

  // Player body (directional craft / diver)
  ctx.beginPath();
  ctx.moveTo(player.radius + 3, 0);
  ctx.lineTo(-player.radius * 0.75, -player.radius * 0.85);
  ctx.lineTo(-player.radius * 0.4, 0);
  ctx.lineTo(-player.radius * 0.75, player.radius * 0.85);
  ctx.closePath();
  ctx.fillStyle = '#7dd3fc';
  ctx.fill();
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Visor core
  ctx.beginPath();
  ctx.arc(2, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.restore();
}

function updateAndDrawParticles(dt) {
  ctx.save();
  for (const p of particles) {
    p.y += p.speedY * dt;
    p.x += p.drift * dt;

    if (p.y < -0.02) p.y = 1.02;
    if (p.x < -0.02) p.x = 1.02;
    if (p.x > 1.02) p.x = -0.02;

    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(130, 205, 235, ${p.alpha})`;
    ctx.fill();
  }
  ctx.restore();
}

function render(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05) || 0;
  lastTime = now;

  turbineAngle += dt * 0.35;
  updateGame(dt);

  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxRadius = Math.hypot(width, height) * 0.5;
  const turbineRadius = Math.min(width, height) * 0.32;

  drawBackdrop(cx, cy, maxRadius);
  drawTurbine(cx, cy, turbineRadius, turbineAngle);
  updateAndDrawParticles(dt);

  if (gameState !== 'menu') {
    drawObstacles();
    drawCells();
    drawCoins();
    drawKey();
    drawHazards();
    drawEnemies();
    drawBoss();
    drawPowerUps();
    drawPlayer();
  }

  requestAnimationFrame(render);
}

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyW' || e.code === 'ArrowUp') {
    triggerJump();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (gameState === 'playing') {
      triggerDash();
    } else if (gameState === 'levelComplete') {
      continueNextLevel();
    } else {
      startGame();
    }
  } else if (e.code === 'Enter' && gameState !== 'playing') {
    if (gameState === 'levelComplete') {
      continueNextLevel();
    } else {
      startGame();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

function bindHoldControl(btn, keyCode) {
  const press = (e) => {
    e.preventDefault();
    keys.add(keyCode);
    btn.classList.add('active');
  };
  const release = () => {
    keys.delete(keyCode);
    btn.classList.remove('active');
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
}

bindHoldControl(leftBtn, 'ArrowLeft');
bindHoldControl(rightBtn, 'ArrowRight');

jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  jumpBtn.classList.add('active');
  triggerJump();
});
const releaseJump = () => jumpBtn.classList.remove('active');
jumpBtn.addEventListener('pointerup', releaseJump);
jumpBtn.addEventListener('pointerleave', releaseJump);
jumpBtn.addEventListener('pointercancel', releaseJump);

startBtn.addEventListener('click', () => {
  restartBtn.style.display = 'none';
  level2Btn.style.display = 'inline-block';
  if (gameState === 'levelComplete') {
    continueNextLevel();
  } else {
    startGame(1);
  }
});

restartBtn.addEventListener('click', () => {
  restartBtn.style.display = 'none';
  level2Btn.style.display = 'inline-block';
  startGame(1);
});

level2Btn.addEventListener('click', () => {
  if (level2Unlocked) {
    startGame(2);
  }
});
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(render);
