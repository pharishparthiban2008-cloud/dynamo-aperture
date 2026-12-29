const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let width = 0;
let height = 0;
let dpr = 1;
let lastTime = 0;
let turbineAngle = 0;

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
}

function drawBackdrop(cx, cy, maxRadius) {
  // Deep pit radial gradient
  const pitGrad = ctx.createRadialGradient(cx, cy, maxRadius * 0.08, cx, cy, maxRadius * 1.1);
  pitGrad.addColorStop(0, '#0d1b26');
  pitGrad.addColorStop(0.45, '#081119');
  pitGrad.addColorStop(0.8, '#050a10');
  pitGrad.addColorStop(1, '#020407');
  ctx.fillStyle = pitGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle concentric concrete/steel pit rings
  const ringRadii = [0.28, 0.44, 0.62, 0.82];
  ctx.save();
  for (let i = 0; i < ringRadii.length; i++) {
    const r = maxRadius * ringRadii[i];
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(70, 120, 150, 0.08)' : 'rgba(20, 40, 55, 0.28)';
    ctx.lineWidth = i === 1 ? 6 : 2;
    ctx.stroke();
  }
  ctx.restore();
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

    // Turbine blade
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

  // Central rotor hub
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

  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxRadius = Math.hypot(width, height) * 0.5;
  const turbineRadius = Math.min(width, height) * 0.32;

  drawBackdrop(cx, cy, maxRadius);
  drawTurbine(cx, cy, turbineRadius, turbineAngle);
  updateAndDrawParticles(dt);

  requestAnimationFrame(render);
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(render);
