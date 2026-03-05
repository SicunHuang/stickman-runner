// ─── Constants ───────────────────────────────────────────────────────────────
const CANVAS_W = 800;
const CANVAS_H = 300;
const GROUND_Y = 250;
const CHAR_X = 120;
const GRAVITY = 0.6;
const JUMP_VEL = -13;
const BASE_SPEED = 4;
const SPEED_INCREMENT = 0.5;
const MAX_SPEED = 14;
const SPEED_INTERVAL_SEC = 10;
const INVINCIBLE_DURATION = 120; // frames (~2s at 60fps)

// ─── Canvas Setup ────────────────────────────────────────────────────────────
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ─── Game State ──────────────────────────────────────────────────────────────
let lives, score, gameSpeed, gameState, isJumping, invincibleTimer;
let charY, velY, frameCount, barriers, nextBarrierIn, speedTimer;
let bgOffset = 0;

// Barrier type definitions: [width, height]
const BARRIER_TYPES = [
  { w: 40, h: 30, label: 'short-wide' },   // easy
  { w: 20, h: 55, label: 'tall-narrow' },  // must time early
  { w: 65, h: 25, label: 'double-wide' },  // long obstacle
];

function resetGame() {
  lives = 3;
  score = 0;
  gameSpeed = BASE_SPEED;
  gameState = 'waiting';
  isJumping = false;
  invincibleTimer = 0;
  charY = GROUND_Y;
  velY = 0;
  frameCount = 0;
  barriers = [];
  speedTimer = 0;
  nextBarrierIn = spawnInterval();
}

function spawnInterval() {
  // Base interval 90 frames, shrinks with speed (min 35)
  return Math.max(35, Math.floor(90 - (gameSpeed - BASE_SPEED) * 5));
}

// ─── Input ───────────────────────────────────────────────────────────────────
const keys = {};
document.addEventListener('keydown', (e) => {
  if (keys[e.code]) return; // prevent repeat
  keys[e.code] = true;

  if (e.code === 'ArrowUp' || e.code === 'Space') {
    e.preventDefault();
    if (gameState === 'waiting') {
      gameState = 'playing';
    } else if (gameState === 'gameover') {
      resetGame();
      gameState = 'playing';
    } else if (gameState === 'playing' && !isJumping) {
      velY = JUMP_VEL;
      isJumping = true;
    }
  }
});
document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// ─── Stickman Drawing ────────────────────────────────────────────────────────
function drawStickman(x, y, frame, flashing) {
  if (flashing && Math.floor(frame / 6) % 2 === 0) return; // blink effect

  const headR = 10;
  const bodyTop = y - 45;
  const bodyBot = y - 20;
  const hipX = x;

  // Leg oscillation (only while on ground)
  const legAngle = isJumping ? 0.3 : Math.sin(frame * 0.25) * 0.45;

  ctx.save();
  ctx.strokeStyle = '#e0e0e0';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(x, bodyTop - headR, headR, 0, Math.PI * 2);
  ctx.fillStyle = '#e0e0e0';
  ctx.fill();
  ctx.stroke();

  // Body
  ctx.beginPath();
  ctx.moveTo(x, bodyTop);
  ctx.lineTo(x, bodyBot);
  ctx.stroke();

  // Arms (swing opposite to legs)
  const armAngle = isJumping ? -0.5 : -Math.sin(frame * 0.25) * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, bodyTop + 10);
  ctx.lineTo(x + Math.sin(armAngle) * 18, bodyTop + 10 + Math.cos(armAngle) * 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, bodyTop + 10);
  ctx.lineTo(x - Math.sin(armAngle) * 18, bodyTop + 10 + Math.cos(armAngle) * 18);
  ctx.stroke();

  // Legs
  ctx.beginPath();
  ctx.moveTo(hipX, bodyBot);
  ctx.lineTo(hipX + Math.sin(legAngle) * 22, bodyBot + Math.cos(legAngle) * 22);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hipX, bodyBot);
  ctx.lineTo(hipX - Math.sin(legAngle) * 22, bodyBot + Math.cos(legAngle) * 22);
  ctx.stroke();

  ctx.restore();
}

function getCharHitbox() {
  // Tight torso hitbox (forgiving)
  return { x: CHAR_X - 7, y: charY - 48, w: 14, h: 38 };
}

// ─── Barriers ────────────────────────────────────────────────────────────────
function spawnBarrier() {
  const type = BARRIER_TYPES[Math.floor(Math.random() * BARRIER_TYPES.length)];
  barriers.push({
    x: CANVAS_W + 10,
    y: GROUND_Y - type.h,
    w: type.w,
    h: type.h,
  });
}

function drawBarrier(b) {
  const grad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  grad.addColorStop(0, '#ff6b35');
  grad.addColorStop(1, '#c0392b');
  ctx.fillStyle = grad;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = '#ff9f7f';
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
}

// ─── Collision ───────────────────────────────────────────────────────────────
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

// ─── Background (scrolling ground lines) ─────────────────────────────────────
function drawBackground() {
  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  skyGrad.addColorStop(0, '#0f0f23');
  skyGrad.addColorStop(1, '#1a1a3e');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

  // Ground
  ctx.fillStyle = '#2a2a4a';
  ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

  // Ground line
  ctx.strokeStyle = '#4a4a7a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(CANVAS_W, GROUND_Y);
  ctx.stroke();

  // Scrolling dashes on ground
  ctx.strokeStyle = '#3a3a6a';
  ctx.lineWidth = 1;
  const dashSpacing = 60;
  const offset = bgOffset % dashSpacing;
  for (let x = -dashSpacing + offset; x < CANVAS_W; x += dashSpacing) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 10);
    ctx.lineTo(x + 30, GROUND_Y + 10);
    ctx.stroke();
  }
}

// ─── UI Drawing ──────────────────────────────────────────────────────────────
function drawLives() {
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#ff4444';
  let heartStr = '';
  for (let i = 0; i < lives; i++) heartStr += '♥ ';
  for (let i = lives; i < 3; i++) heartStr += '♡ ';
  ctx.fillText(heartStr.trim(), 10, 28);
}

function drawScore() {
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = '#aaaaff';
  ctx.textAlign = 'right';
  const displayScore = Math.floor(score / 6); // roughly "meters"
  ctx.fillText(`Score: ${displayScore}`, CANVAS_W - 10, 28);
  ctx.textAlign = 'left';
}

function drawCenteredText(lines, startY, size, color) {
  ctx.font = `bold ${size}px monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.fillText(line, CANVAS_W / 2, startY + i * (size + 10));
  });
  ctx.textAlign = 'left';
}

function drawOverlay(lines) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawWaitingScreen() {
  drawOverlay();
  drawCenteredText(['STICKMAN RUNNER'], CANVAS_H / 2 - 40, 28, '#ffffff');
  drawCenteredText(['Press UP ARROW to Start'], CANVAS_H / 2 + 10, 18, '#aaaaff');
  drawCenteredText(['Jump over barriers — 3 lives'], CANVAS_H / 2 + 40, 14, '#888888');
}

function drawGameOverScreen() {
  drawOverlay();
  const displayScore = Math.floor(score / 6);
  drawCenteredText(['GAME OVER'], CANVAS_H / 2 - 40, 32, '#ff4444');
  drawCenteredText([`Score: ${displayScore}`], CANVAS_H / 2 + 5, 22, '#aaaaff');
  drawCenteredText(['Press SPACE or UP to restart'], CANVAS_H / 2 + 40, 14, '#888888');
}

// ─── Main Update ──────────────────────────────────────────────────────────────
function update() {
  if (gameState !== 'playing') return;

  frameCount++;
  score++;
  bgOffset += gameSpeed * 0.5;

  // Difficulty scaling
  speedTimer++;
  if (speedTimer >= SPEED_INTERVAL_SEC * 60) {
    speedTimer = 0;
    if (gameSpeed < MAX_SPEED) {
      gameSpeed = Math.min(MAX_SPEED, gameSpeed + SPEED_INCREMENT);
    }
  }

  // Jump physics
  if (isJumping) {
    velY += GRAVITY;
    charY += velY;
    if (charY >= GROUND_Y) {
      charY = GROUND_Y;
      velY = 0;
      isJumping = false;
    }
  }

  // Invincibility countdown
  if (invincibleTimer > 0) invincibleTimer--;

  // Barrier spawning
  nextBarrierIn--;
  if (nextBarrierIn <= 0) {
    spawnBarrier();
    nextBarrierIn = spawnInterval();
  }

  // Move barriers
  for (let i = barriers.length - 1; i >= 0; i--) {
    barriers[i].x -= gameSpeed;
    if (barriers[i].x + barriers[i].w < -10) {
      barriers.splice(i, 1);
    }
  }

  // Collision detection
  if (invincibleTimer === 0) {
    const hb = getCharHitbox();
    for (const b of barriers) {
      if (rectsOverlap(hb, b)) {
        lives--;
        invincibleTimer = INVINCIBLE_DURATION;
        if (lives <= 0) {
          gameState = 'gameover';
        }
        break;
      }
    }
  }
}

// ─── Main Draw ───────────────────────────────────────────────────────────────
function draw() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawBackground();

  // Always draw stickman (even on waiting/gameover for visual)
  const flashing = invincibleTimer > 0;
  drawStickman(CHAR_X, charY, frameCount, flashing);

  // Draw barriers
  for (const b of barriers) drawBarrier(b);

  // HUD
  drawLives();
  drawScore();

  // Overlays
  if (gameState === 'waiting') drawWaitingScreen();
  if (gameState === 'gameover') drawGameOverScreen();
}

// ─── Game Loop ───────────────────────────────────────────────────────────────
function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

// ─── Init ─────────────────────────────────────────────────────────────────────
resetGame();
loop();
