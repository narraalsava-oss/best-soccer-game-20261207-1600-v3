// physics.js — one job: bodies with weight. The ball is a free body with its own
// velocity, friction and bounce; it is never glued to a player's foot. Dribbling
// is repeated soft touches, and every player accelerates in and decelerates out.
import { BALL_R, FIELD, GOAL, MOVE, POST_R } from './config.js';

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function clampToField(p, r) {
  p.x = Math.max(FIELD.x + r, Math.min(FIELD.x + FIELD.w - r, p.x));
  p.y = Math.max(FIELD.y + r, Math.min(FIELD.y + FIELD.h - r, p.y));
}

// Move a player with momentum: accelerate toward the input, turn with grip,
// bleed speed when the stick is released. Returns nothing; mutates p.
export function stepPlayer(p, ix, iy, sprinting, dt) {
  const tired = p.stamina < MOVE.tiredBelow;
  let top = MOVE.maxSpeed * (p.speedMult || 1);
  if (sprinting && p.stamina > 0) top *= MOVE.sprintMult;
  if (tired) top *= MOVE.tiredMult;
  const len = Math.hypot(ix, iy);
  if (len > 0.01) {
    const nx = ix / len;
    const ny = iy / len;
    // Velocity turns toward the input instead of snapping: momentum you can see.
    p.vx += (nx * top - p.vx) * Math.min(1, MOVE.turnGrip * dt);
    p.vy += (ny * top - p.vy) * Math.min(1, MOVE.turnGrip * dt);
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > top * 1.15) {
      p.vx = (p.vx / sp) * top * 1.15;
      p.vy = (p.vy / sp) * top * 1.15;
    }
    p.facing = Math.atan2(ny, nx);
    p.moving = true;
  } else {
    const damp = Math.exp(-MOVE.stopFriction * dt);
    p.vx *= damp;
    p.vy *= damp;
    p.moving = false;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const speed = Math.hypot(p.vx, p.vy);
  p.runPhase += (speed / 90) * dt * Math.PI * 2;
  clampToField(p, p.r);
  if (sprinting && p.moving) p.stamina = Math.max(0, p.stamina - MOVE.sprintDrain * dt);
  else p.stamina = Math.min(100, p.stamina + MOVE.sprintRegen * dt);
}

// A soft dribble touch: the ball is trapped at the feet and nudged ahead,
// never snapped to a position. The nudge grows with the player's speed, so
// sprinting with the ball is a heavier touch that is easier to lose.
export function dribbleTouch(ball, p, dt) {
  const d = dist(ball.x, ball.y, p.x, p.y);
  if (d > p.r + BALL_R + 6) return;
  const bs = Math.hypot(ball.vx, ball.vy);
  if (bs > 320) return;
  const ps = Math.hypot(p.vx, p.vy);
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  const tx = p.vx + fx * (12 + ps * 0.25);
  const ty = p.vy + fy * (12 + ps * 0.25);
  const k = Math.min(1, 12 * dt);
  ball.vx += (tx - ball.vx) * k;
  ball.vy += (ty - ball.vy) * k;
  ball.lastTouch = p.team;
}

// The ball rolls, bounces and flies. Returns 'left' | 'right' on a goal, else null.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 950 * dt;
  else {
    ball.z = 0;
    ball.vz = 0;
  }
  const damp = Math.exp(-0.55 * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  // Trail for the eye: the ball must read at speed.
  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.pop();

  const top = FIELD.y + BALL_R;
  const bottom = FIELD.y + FIELD.h - BALL_R;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // Goal posts: small circles the ball pings off.
  for (const px of [FIELD.x, FIELD.x + FIELD.w]) {
    for (const py of [GOAL.cy - GOAL.half, GOAL.cy + GOAL.half]) {
      const d = dist(ball.x, ball.y, px, py);
      if (d < BALL_R + POST_R && d > 0.01) {
        const nx = (ball.x - px) / d;
        const ny = (ball.y - py) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
        }
        ball.x = px + nx * (BALL_R + POST_R);
        ball.y = py + ny * (BALL_R + POST_R);
      }
    }
  }
  // Goal mouths: inside the mouth and under the bar is a goal, otherwise the
  // ball bounces off the frame and the net behind it.
  const inMouth = ball.y > GOAL.cy - GOAL.half && ball.y < GOAL.cy + GOAL.half;
  if (ball.x < FIELD.x - GOAL.depth) {
    if (inMouth && ball.z < GOAL.crossbar) return 'left';
    ball.x = FIELD.x - GOAL.depth;
    ball.vx = Math.abs(ball.vx) * 0.4;
  }
  if (ball.x > FIELD.x + FIELD.w + GOAL.depth) {
    if (inMouth && ball.z < GOAL.crossbar) return 'right';
    ball.x = FIELD.x + FIELD.w + GOAL.depth;
    ball.vx = -Math.abs(ball.vx) * 0.4;
  }
  if (ball.x < FIELD.x + BALL_R && !inMouth) {
    ball.x = FIELD.x + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > FIELD.x + FIELD.w - BALL_R && !inMouth) {
    ball.x = FIELD.x + FIELD.w - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  return null;
}
