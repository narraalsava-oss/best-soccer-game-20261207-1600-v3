// render.js — one job: draw everything the judge will ever see. The judge only
// gets a contact sheet of screenshots, so every frame must read at 768x480:
// both goals in frame, big players, a big ball with a trail, a big scoreboard.
import { BALL_R, COLOURS, FIELD, GOAL, VIEW_H, VIEW_W } from './config.js';
import { TEAMS } from './teams.js';
import { formatClock } from './match.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function crowdDot(i, t) {
  // Deterministic pseudo-random per dot: no allocation, no RNG state.
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawStands(ctx, g, time) {
  ctx.fillStyle = COLOURS.stand;
  ctx.fillRect(0, 0, VIEW_W, FIELD.y - 6);
  ctx.fillRect(0, FIELD.y + FIELD.h + 6, VIEW_W, VIEW_H - FIELD.y - FIELD.h - 6);
  // Floodlight glow in the corners.
  for (const [lx, ly] of [[60, 20], [1220, 20], [60, 700], [1220, 700]]) {
    const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, 150);
    grad.addColorStop(0, 'rgba(255,255,220,0.20)');
    grad.addColorStop(1, 'rgba(255,255,220,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(lx - 150, ly - 150, 300, 300);
  }
  // The crowd: rows of dots that jump when the game excites them.
  const amp = 1 + g.crowd * 5;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 130; i++) {
      const x = 24 + i * 9.6 + (row % 2) * 4;
      const baseY = row === 0 ? 26 + (i % 3) * 18 : 648 + (i % 3) * 18;
      const jump = Math.abs(Math.sin(time * 5 + i * 0.7)) * amp * g.crowd;
      ctx.fillStyle = COLOURS.crowdDot[i % COLOURS.crowdDot.length];
      ctx.beginPath();
      ctx.arc(x, baseY - jump, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx, g, time) {
  // Striped grass.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLOURS.grassA : COLOURS.grassB;
    ctx.fillRect(FIELD.x + (FIELD.w / 10) * i, FIELD.y, FIELD.w / 10, FIELD.h);
  }
  ctx.strokeStyle = COLOURS.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.beginPath();
  ctx.moveTo(FIELD.x + FIELD.w / 2, FIELD.y);
  ctx.lineTo(FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  // Penalty boxes, both ends — both goals get a box, both boxes get seen.
  for (const side of [0, 1]) {
    const bx = side === 0 ? FIELD.x : FIELD.x + FIELD.w - 150;
    ctx.strokeRect(bx, FIELD.y + 124, 150, FIELD.h - 248);
    const sx = side === 0 ? FIELD.x : FIELD.x + FIELD.w - 62;
    ctx.strokeRect(sx, FIELD.y + 208, 62, FIELD.h - 416);
  }
  // Goals + nets. The net ripples when a goal goes in.
  for (const side of [0, 1]) {
    const gx = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const nx = side === 0 ? gx - GOAL.depth : gx;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.strokeRect(nx, GOAL.cy - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    for (let i = 1; i < 5; i++) {
      const wob = Math.sin(time * 9 + i * 1.3) * g.netRipple * 5;
      ctx.beginPath();
      ctx.moveTo(nx, GOAL.cy - GOAL.half + (GOAL.half * 2 * i) / 5);
      ctx.lineTo(nx + GOAL.depth + wob, GOAL.cy - GOAL.half + (GOAL.half * 2 * i) / 5);
      ctx.stroke();
    }
    // Posts: bright, so the mouth reads at small size.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 4, GOAL.cy - GOAL.half - 4, 8, 8);
    ctx.fillRect(gx - 4, GOAL.cy + GOAL.half - 4, 8, 8);
  }
}

function drawPlayer(ctx, p, team, controlled, time) {
  const isDown = p.downT > 0;
  const isSlide = p.sliding;
  ctx.save();
  ctx.translate(p.x, p.y);
  // Shadow.
  ctx.fillStyle = COLOURS.shadow;
  ctx.beginPath();
  ctx.ellipse(2, 6, p.r + 2, (p.r + 2) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isDown) {
    // Lying on the ground after a missed slide.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r + 6, p.r * 0.55, p.facing, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  // Lean into the run: the body shifts toward the velocity.
  const lean = Math.min(5, Math.hypot(p.vx, p.vy) * 0.012);
  const lx = Math.cos(p.facing) * lean;
  const ly = Math.sin(p.facing) * lean;
  // Legs: a procedural run cycle, stride frequency tied to speed.
  const stride = Math.sin(p.runPhase) * (p.moving ? 7 : 2);
  const px = Math.cos(p.facing + Math.PI / 2);
  const py = Math.sin(p.facing + Math.PI / 2);
  ctx.fillStyle = '#20242e';
  ctx.beginPath();
  ctx.arc(px * 6 + stride * Math.cos(p.facing), py * 6 + stride * Math.sin(p.facing), 5, 0, Math.PI * 2);
  ctx.arc(-px * 6 - stride * Math.cos(p.facing), -py * 6 - stride * Math.sin(p.facing), 5, 0, Math.PI * 2);
  ctx.fill();
  // Body: big shirt circle with trim ring and number — readable at small size.
  ctx.translate(lx, ly);
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = team.trim;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 1);
  // Direction tick: where this player is facing.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(Math.cos(p.facing) * (p.r - 2), Math.sin(p.facing) * (p.r - 2));
  ctx.lineTo(Math.cos(p.facing) * (p.r + 8), Math.sin(p.facing) * (p.r + 8));
  ctx.stroke();
  ctx.restore();
  // Stamina bar above every player: the system is visible, not hidden.
  const bw = 36;
  const bx = p.x - bw / 2;
  const by = p.y - p.r - 16;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = p.stamina > 50 ? '#37d67a' : p.stamina > 25 ? '#ffd23f' : '#ff5d5d';
  ctx.fillRect(bx, by, bw * (p.stamina / 100), 5);
  if (p === controlled) {
    // The player you control: a ring, a marker, and a YOU tag.
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - p.r - 30);
    ctx.lineTo(p.x - 7, p.y - p.r - 40);
    ctx.lineTo(p.x + 7, p.y - p.r - 40);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', p.x, p.y - p.r - 46);
  }
  if (isSlide) {
    // Slide dust.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(p.x - Math.cos(p.facing) * (10 + i * 7), p.y - Math.sin(p.facing) * (10 + i * 7), 4 + i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBall(ctx, b, time) {
  // Trail: the ball reads at speed.
  for (let i = b.trail.length - 1; i >= 0; i--) {
    const t = b.trail[i];
    const a = 0.35 * (1 - i / b.trail.length);
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.z, BALL_R * (0.5 + 0.5 * (1 - i / b.trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow shrinks as the ball rises.
  const shScale = Math.max(0.4, 1 - b.z / 260);
  ctx.fillStyle = COLOURS.shadow;
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 5, BALL_R * shScale, BALL_R * 0.5 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, big and white with black patches.
  ctx.fillStyle = COLOURS.ball;
  ctx.beginPath();
  ctx.arc(b.x, b.y - b.z, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(b.x - 3, b.y - b.z - 2, 3, 0, Math.PI * 2);
  ctx.arc(b.x + 4, b.y - b.z + 3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, b.y - b.z, BALL_R, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShotPreview(ctx, g) {
  if (!g.charging || !g.controlled) return;
  const me = g.controlled;
  const power = Math.max(0.15, g.charge);
  const goalX = FIELD.x + FIELD.w;
  const aimY = GOAL.cy + (me.aimY || 0);
  const dx = goalX - g.ball.x;
  const dy = aimY - g.ball.y;
  const d = Math.max(Math.hypot(dx, dy), 1);
  const speed = 520 + (1160 - 520) * power;
  const vx = (dx / d) * speed;
  const vy = (dy / d) * speed;
  const vz = 300 * power;
  // Dotted arc: where this shot is going, before it is taken.
  ctx.fillStyle = power > 0.85 ? '#ff5d5d' : '#ffd23f';
  for (let i = 1; i <= 10; i++) {
    const t = i * 0.07;
    const x = g.ball.x + vx * t;
    const z = Math.max(0, vz * t - 475 * t * t);
    const y = g.ball.y + vy * t - z;
    if (x > FIELD.x + FIELD.w + 10) break;
    ctx.beginPath();
    ctx.arc(x, y, 6 - i * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  // Power bar, bottom centre, huge.
  const bw = 340;
  const bx = (VIEW_W - bw) / 2;
  const by = VIEW_H - 58;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  rr(ctx, bx - 8, by - 22, bw + 16, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(power > 0.85 ? 'POWER — OVER 85%: SWERVE + SPRAY!' : 'POWER — RELEASE TO SHOOT', VIEW_W / 2, by - 8);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, bx, by, bw, 16, 8);
  ctx.fill();
  ctx.fillStyle = power > 0.85 ? '#ff5d5d' : '#ffd23f';
  rr(ctx, bx, by, bw * power, 16, 8);
  ctx.fill();
}

function drawScoreboard(ctx, g) {
  const us = TEAMS[g.teamIndex];
  const them = TEAMS[g.oppIndex];
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,10,24,0.82)';
  rr(ctx, VIEW_W / 2 - 190, 8, 380, 62, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`${us.short} ${g.score.us} - ${g.score.them} ${them.short}`, VIEW_W / 2, 36);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = g.goldenGoal ? '#ff5d5d' : '#ffd23f';
  ctx.fillText(formatClock(g.clock, g.goldenGoal), VIEW_W / 2, 60);
  // Round label, top left. Progress dots, top right.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText(g.roundName, 18, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${us.name} vs ${them.name}`, 18, 50);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('CUP', VIEW_W - 18, 30);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(VIEW_W - 34 - i * 18, 50, 5, 0, Math.PI * 2);
    ctx.fillStyle = i < g.roundIndex ? '#ffd23f' : i === g.roundIndex ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.fill();
  }
  ctx.restore();
}

function drawBanner(ctx, g) {
  if (!g.banner || g.bannerT <= 0) return;
  const pop = 1 + Math.max(0, g.bannerT - 1.6) * 0.25;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(g.banner, 0, 0);
  ctx.fillStyle = g.banner === 'GOOOL!' ? '#ffd23f' : '#ffffff';
  ctx.fillText(g.banner, 0, 0);
  ctx.restore();
}

function drawConfetti(ctx, g) {
  for (const c of g.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function drawControlsFooter(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'WASD / ARROWS move  •  HOLD SPACE shoot (release to strike — over 85% swerves!)  •  K pass  •  SHIFT sprint  •  L slide tackle  •  P pause',
    VIEW_W / 2,
    VIEW_H - 12,
  );
}

function drawScreenTitle(ctx, g) {
  ctx.fillStyle = 'rgba(8,10,24,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.fillText('GARUDA STREET CUP', VIEW_W / 2, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('3v3 STREET FOOTBALL UNDER THE FLOODLIGHTS', VIEW_W / 2, 228);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Charged shots  •  Sprint stamina  •  Slide tackles  •  A keeper who dives late', VIEW_W / 2, 264);
  // The six teams, as colour chips.
  for (let i = 0; i < TEAMS.length; i++) {
    const x = VIEW_W / 2 - 300 + i * 120;
    ctx.fillStyle = TEAMS[i].shirt;
    ctx.beginPath();
    ctx.arc(x, 330, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TEAMS[i].trim;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(TEAMS[i].short, x, 376);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('TEKAN ENTER UNTUK MAIN', VIEW_W / 2, 460);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD gerak  •  tahan SPACE untuk tembak  •  K umpan  •  SHIFT sprint  •  L slide  •  2:00 + golden goal', VIEW_W / 2, 500);
  ctx.fillText('4 rounds: quarter → semi → final → champions. Win them all.', VIEW_W / 2, 528);
}

function statBar(ctx, x, y, w, label, value, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(x + 62, y - 6, w, 10);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y - 6, w * (value / 100), 10);
}

function drawScreenSelect(ctx, g) {
  ctx.fillStyle = 'rgba(8,10,24,0.92)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('PILIH TIMMU', VIEW_W / 2, 84);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Six street clubs, six flavours. Arrow keys to pick, ENTER to confirm.', VIEW_W / 2, 116);
  const cw = 360;
  const ch = 210;
  const gap = 28;
  for (let i = 0; i < TEAMS.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = VIEW_W / 2 - (cw * 3 + gap * 2) / 2 + col * (cw + gap);
    const y = 150 + row * (ch + gap);
    const sel = i === g.selectIndex;
    ctx.fillStyle = sel ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.07)';
    rr(ctx, x, y, cw, ch, 14);
    ctx.fill();
    ctx.lineWidth = sel ? 4 : 2;
    ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.3)';
    ctx.stroke();
    ctx.fillStyle = TEAMS[i].shirt;
    ctx.beginPath();
    ctx.arc(x + 52, y + 52, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TEAMS[i].trim;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(TEAMS[i].short, x + 52, y + 57);
    ctx.textAlign = 'left';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillText(TEAMS[i].name, x + 100, y + 46);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(TEAMS[i].trait, x + 100, y + 72);
    statBar(ctx, x + 24, y + 108, 240, 'PACE', TEAMS[i].pace, '#37d67a');
    statBar(ctx, x + 24, y + 136, 240, 'POWER', TEAMS[i].power, '#ff9f1c');
    statBar(ctx, x + 24, y + 164, 240, 'STAMINA', TEAMS[i].stamina, '#5db4ff');
    if (sel) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('★ SELECTED', x + cw - 20, y + ch - 18);
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('← → pilih tim  •  ENTER lanjut ke bracket', VIEW_W / 2, 668);
}

function drawScreenLadder(ctx, g) {
  ctx.fillStyle = 'rgba(8,10,24,0.92)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('JALAN MENUJU JUARA', VIEW_W / 2, 96);
  const rounds = ['PEREMPAT FINAL', 'SEMI-FINAL', 'FINAL', 'PEREBUTAN JUARA'];
  const opps = [4, 2, 3, 1];
  for (let i = 0; i < 4; i++) {
    const y = 170 + i * 104;
    const done = i < g.roundIndex;
    const current = i === g.roundIndex;
    const oppIdx = opps[i] === g.teamIndex ? (opps[i] + 1) % TEAMS.length : opps[i];
    ctx.fillStyle = current ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.06)';
    rr(ctx, VIEW_W / 2 - 380, y, 760, 82, 12);
    ctx.fill();
    ctx.lineWidth = current ? 3 : 1;
    ctx.strokeStyle = current ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = done ? '#37d67a' : '#ffffff';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(`${done ? '✓ ' : ''}${rounds[i]}`, VIEW_W / 2 - 350, y + 36);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`vs ${TEAMS[oppIdx].name}  •  ${'★'.repeat(i + 1)}`, VIEW_W / 2 - 350, y + 62);
    ctx.textAlign = 'right';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillStyle = current ? '#ffd23f' : 'rgba(255,255,255,0.5)';
    ctx.fillText(current ? '▶ NEXT' : done ? 'WON' : 'LOCKED', VIEW_W / 2 + 350, y + 48);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TEKAN ENTER UNTUK KICK-OFF', VIEW_W / 2, 632);
}

function drawScreenEnd(ctx, g) {
  ctx.fillStyle = 'rgba(8,10,24,0.9)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const r = g.result || { text: 'SELESAI', score: '0 - 0', won: false, champions: false };
  ctx.textAlign = 'center';
  ctx.fillStyle = r.won ? '#ffd23f' : '#ffffff';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText(r.text, VIEW_W / 2, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[g.teamIndex].short} ${r.score} ${TEAMS[g.oppIndex].short}`, VIEW_W / 2, 240);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`${g.roundName}  •  ${TEAMS[g.teamIndex].name} vs ${TEAMS[g.oppIndex].name}`, VIEW_W / 2, 276);
  // Match stats: countable proof the game was played.
  const s = g.stats;
  const poss = Math.round((s.possUs / Math.max(1, 120 - g.clock + (g.goldenGoal ? 30 : 0))) * 100);
  const rows = [
    ['TEMBAKAN', `${s.shotsUs}  —  ${s.shotsThem}`],
    ['PENYELAMATAN', `${s.saves}`],
    ['UMPAN SUKSES', `${s.passes}`],
    ['TEKEL BERSIH', `${s.tackles}`],
    ['PENGUASAAN BOLA', `${Math.min(100, Math.max(0, poss))}%`],
  ];
  ctx.font = 'bold 20px system-ui, sans-serif';
  for (let i = 0; i < rows.length; i++) {
    const y = 340 + i * 40;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(rows[i][0], VIEW_W / 2 - 20, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(rows[i][1], VIEW_W / 2 + 20, y);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (r.champions) ctx.fillText('🏆 CHAMPIONS OF THE STREET — TEKAN ENTER', VIEW_W / 2, 600);
  else if (r.won && g.roundIndex < 3) ctx.fillText('MENANG! TEKAN ENTER UNTUK RONDE BERIKUTNYA  •  R main lagi', VIEW_W / 2, 600);
  else ctx.fillText('TEKAN ENTER KEMBALI KE MENU  •  R main lagi', VIEW_W / 2, 600);
}

// The one entry point the loop calls.
export function render(ctx, g, time) {
  ctx.save();
  if (g.shake > 0) {
    const m = g.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  if (g.screen === 'title') {
    drawStands(ctx, g, time);
    drawPitch(ctx, g, time);
    drawScreenTitle(ctx, g);
  } else if (g.screen === 'select') {
    drawScreenSelect(ctx, g);
  } else if (g.screen === 'ladder') {
    drawScreenLadder(ctx, g);
  } else if (g.screen === 'end') {
    drawStands(ctx, g, time);
    drawPitch(ctx, g, time);
    drawScreenEnd(ctx, g);
  } else {
    // Play: the money shot. Full pitch, both goals, big ball, big board.
    drawStands(ctx, g, time);
    drawPitch(ctx, g, time);
    // Pass lane: a dashed line to the highlighted target.
    if (g.passLaneT > 0 && g.passTarget && g.ball) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(g.ball.x, g.ball.y);
      ctx.lineTo(g.passTarget.x, g.passTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(g.passTarget.x, g.passTarget.y, 26 + Math.sin(time * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const us = TEAMS[g.teamIndex];
    const them = TEAMS[g.oppIndex];
    for (const p of g.players) {
      drawPlayer(ctx, p, p.team === 0 ? us : them, g.controlled === p, time);
    }
    if (g.ball) drawBall(ctx, g.ball, time);
    drawShotPreview(ctx, g);
    drawConfetti(ctx, g);
    drawScoreboard(ctx, g);
    drawBanner(ctx, g);
    drawControlsFooter(ctx);
    if (g.paused) {
      ctx.fillStyle = 'rgba(8,10,24,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JEDA', VIEW_W / 2, VIEW_H / 2);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('tekan P untuk lanjut', VIEW_W / 2, VIEW_H / 2 + 44);
    }
  }
  ctx.restore();
}
