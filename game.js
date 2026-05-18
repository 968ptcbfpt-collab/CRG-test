const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const messageEl = document.getElementById('message');
const scoreDisplayEl = document.getElementById('score-display');

const W = canvas.width;
const H = canvas.height;

// ── Game constants ──────────────────────────────────────────────────────────
const GRAVITY = 0.45;
const FLAP_STRENGTH = -8.5;
const PIPE_WIDTH = 64;
const PIPE_GAP = 155;
const PIPE_SPEED = 2.8;
const PIPE_INTERVAL = 90; // frames between pipes
const GROUND_HEIGHT = 80;
const SKY_HEIGHT = H - GROUND_HEIGHT;

// ── Colors ──────────────────────────────────────────────────────────────────
const COLORS = {
  skyTop: '#70c5ce',
  skyBottom: '#b0e8f0',
  ground: '#ded895',
  groundStripe: '#c8c87c',
  pipe: '#74bf2e',
  pipeDark: '#4a9e1b',
  pipeRim: '#5ab525',
  bird: '#ffe033',
  birdDark: '#f0a500',
  birdEye: '#ffffff',
  birdPupil: '#000000',
  birdWing: '#f5c800',
  birdBeak: '#ff8c00',
  scoreText: '#ffffff',
};

// ── State ────────────────────────────────────────────────────────────────────
let bird, pipes, score, bestScore, frame, gameState, groundOffset;
// gameState: 'idle' | 'playing' | 'dead'

function init() {
  bird = {
    x: 100,
    y: H / 2 - 10,
    vy: 0,
    radius: 18,
    angle: 0,
    flapAnim: 0,
    wingDir: 1,
  };
  pipes = [];
  score = 0;
  frame = 0;
  groundOffset = 0;
  gameState = 'idle';
  showOverlay('Flappy Bird', 'Press Space or Tap to Start', '');
}

function showOverlay(title, msg, sub) {
  overlay.classList.remove('hidden');
  titleEl.textContent = title;
  messageEl.textContent = msg;
  scoreDisplayEl.textContent = sub;
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

// ── Input ────────────────────────────────────────────────────────────────────
function handleInput() {
  if (gameState === 'idle') {
    gameState = 'playing';
    hideOverlay();
    flap();
  } else if (gameState === 'playing') {
    flap();
  } else if (gameState === 'dead') {
    init();
  }
}

function flap() {
  bird.vy = FLAP_STRENGTH;
  bird.flapAnim = 1;
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp') {
    e.preventDefault();
    handleInput();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  handleInput();
});

// ── Pipe generation ───────────────────────────────────────────────────────────
function spawnPipe() {
  const minTop = 60;
  const maxTop = SKY_HEIGHT - PIPE_GAP - 60;
  const topHeight = minTop + Math.random() * (maxTop - minTop);
  pipes.push({
    x: W + PIPE_WIDTH,
    topHeight,
    passed: false,
  });
}

// ── Collision detection ───────────────────────────────────────────────────────
function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
  const nearX = Math.max(rx, Math.min(cx, rx + rw));
  const nearY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearX;
  const dy = cy - nearY;
  return dx * dx + dy * dy < (cr - 2) * (cr - 2); // shrink hitbox slightly
}

function checkCollision() {
  const { x, y, radius } = bird;

  // Ground / ceiling
  if (y + radius >= SKY_HEIGHT || y - radius <= 0) return true;

  for (const pipe of pipes) {
    // Top pipe
    if (circleRectCollide(x, y, radius, pipe.x, 0, PIPE_WIDTH, pipe.topHeight)) return true;
    // Bottom pipe
    const bottomY = pipe.topHeight + PIPE_GAP;
    if (circleRectCollide(x, y, radius, pipe.x, bottomY, PIPE_WIDTH, SKY_HEIGHT - bottomY)) return true;
  }
  return false;
}

// ── Update ────────────────────────────────────────────────────────────────────
function update() {
  frame++;
  groundOffset = (groundOffset + PIPE_SPEED) % 40;

  if (gameState !== 'playing') return;

  // Bird physics
  bird.vy += GRAVITY;
  bird.y += bird.vy;
  bird.angle = Math.max(-25, Math.min(90, bird.vy * 5));

  // Wing animation
  bird.flapAnim = Math.max(0, bird.flapAnim - 0.1);

  // Spawn pipes
  if (frame % PIPE_INTERVAL === 0) spawnPipe();

  // Move pipes, score, remove off-screen
  for (const pipe of pipes) {
    pipe.x -= PIPE_SPEED;
    if (!pipe.passed && pipe.x + PIPE_WIDTH < bird.x) {
      pipe.passed = true;
      score++;
    }
  }
  pipes = pipes.filter((p) => p.x + PIPE_WIDTH > 0);

  // Collision
  if (checkCollision()) {
    gameState = 'dead';
    if (score > (bestScore || 0)) bestScore = score;
    const sub = bestScore > 0 ? `Best: ${bestScore}` : '';
    showOverlay('Game Over', `Score: ${score}`, sub + '  •  Tap or Space to retry');
  }
}

// ── Draw helpers ──────────────────────────────────────────────────────────────
function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, SKY_HEIGHT);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, SKY_HEIGHT);
}

function drawGround() {
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, SKY_HEIGHT, W, GROUND_HEIGHT);

  // Scrolling stripe
  ctx.fillStyle = COLORS.groundStripe;
  const stripeH = 12;
  ctx.fillRect(0, SKY_HEIGHT, W, stripeH);

  // Rolling dots/marks
  ctx.fillStyle = '#b0a860';
  for (let x = (-groundOffset % 40); x < W; x += 40) {
    ctx.fillRect(x, SKY_HEIGHT + stripeH + 6, 12, 4);
  }
}

function drawPipe(pipe) {
  const rimH = 18;
  const rimExtra = 6;

  // Top pipe body
  ctx.fillStyle = COLORS.pipe;
  ctx.fillRect(pipe.x, 0, PIPE_WIDTH, pipe.topHeight - rimH);

  // Top pipe rim
  ctx.fillStyle = COLORS.pipeRim;
  ctx.fillRect(pipe.x - rimExtra, pipe.topHeight - rimH, PIPE_WIDTH + rimExtra * 2, rimH);

  // Highlights
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(pipe.x + 6, 0, 10, pipe.topHeight - rimH);

  // Bottom pipe body
  const bottomY = pipe.topHeight + PIPE_GAP;
  ctx.fillStyle = COLORS.pipe;
  ctx.fillRect(pipe.x, bottomY + rimH, PIPE_WIDTH, SKY_HEIGHT - bottomY - rimH);

  // Bottom pipe rim
  ctx.fillStyle = COLORS.pipeRim;
  ctx.fillRect(pipe.x - rimExtra, bottomY, PIPE_WIDTH + rimExtra * 2, rimH);

  // Bottom highlights
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(pipe.x + 6, bottomY + rimH, 10, SKY_HEIGHT - bottomY - rimH);

  // Dark edge on each pipe
  ctx.fillStyle = COLORS.pipeDark;
  ctx.fillRect(pipe.x + PIPE_WIDTH - 10, 0, 10, pipe.topHeight - rimH);
  ctx.fillRect(pipe.x + PIPE_WIDTH - 10, bottomY + rimH, 10, SKY_HEIGHT - bottomY - rimH);
}

function drawBird() {
  const { x, y, angle, flapAnim, radius } = bird;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angle * Math.PI) / 180);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(2, radius + 2, radius * 0.8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wing (behind body)
  const wingY = flapAnim > 0 ? -8 : 4;
  ctx.fillStyle = COLORS.birdWing;
  ctx.beginPath();
  ctx.ellipse(-4, wingY, radius * 0.7, radius * 0.45, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Body
  const bodyGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, radius);
  bodyGrad.addColorStop(0, '#fff5a0');
  bodyGrad.addColorStop(0.5, COLORS.bird);
  bodyGrad.addColorStop(1, COLORS.birdDark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Eye white
  ctx.fillStyle = COLORS.birdEye;
  ctx.beginPath();
  ctx.arc(8, -5, 6, 0, Math.PI * 2);
  ctx.fill();

  // Pupil
  ctx.fillStyle = COLORS.birdPupil;
  ctx.beginPath();
  ctx.arc(9.5, -4.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Highlight
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(9, -6, 1.2, 0, Math.PI * 2);
  ctx.fill();

  // Beak
  ctx.fillStyle = COLORS.birdBeak;
  ctx.beginPath();
  ctx.moveTo(12, -1);
  ctx.lineTo(22, 2);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawScore() {
  if (gameState !== 'playing') return;
  ctx.fillStyle = COLORS.scoreText;
  ctx.font = 'bold 42px Arial';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 6;
  ctx.fillText(score, W / 2, 60);
  ctx.shadowBlur = 0;
}

// ── Idle animation ────────────────────────────────────────────────────────────
function idleBobbing() {
  bird.y = H / 2 - 10 + Math.sin(frame * 0.06) * 8;
  bird.angle = Math.sin(frame * 0.06) * 8;
}

// ── Game loop ─────────────────────────────────────────────────────────────────
function loop() {
  if (gameState === 'idle') idleBobbing();

  update();

  drawBackground();
  for (const pipe of pipes) drawPipe(pipe);
  drawGround();
  drawBird();
  drawScore();

  requestAnimationFrame(loop);
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
init();
loop();
