// ai.js — one job: decisions that react late and make human mistakes.
// The keeper dives 150-250ms AFTER reading a shot and sometimes guesses wrong.
// Teammates run into space; opponents counter-attack. No rubber-banding, no
// ball magnetism, no scripted positioning.
import { FIELD, GOAL, KEEPER, PLAYER_R } from './config.js';
import { dist } from './physics.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const want = Math.min(speed, d * 4);
  p.vx += ((dx / d) * want - p.vx) * Math.min(1, 8 * dt);
  p.vy += ((dy / d) * want - p.vy) * Math.min(1, 8 * dt);
  p.facing = Math.atan2(dy, dx);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.runPhase += (Math.hypot(p.vx, p.vy) / 90) * dt * Math.PI * 2;
  p.x = clamp(p.x, FIELD.x + p.r, FIELD.x + FIELD.w - p.r);
  p.y = clamp(p.y, FIELD.y + p.r, FIELD.y + FIELD.h - p.r);
}

// Keeper: stand on the ball-goal line, shuffle with the ball, dive late.
export function keeperThink(k, ball, dt, diff, rng) {
  const ownGoalX = k.team === 0 ? FIELD.x : FIELD.x + FIELD.w;
  const dir = k.team === 0 ? 1 : -1;
  const standX = ownGoalX + dir * 58;
  if (k.diveT > 0) {
    // Mid-dive: committed to the dive line, cannot change its mind.
    k.diveT -= dt;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.y = clamp(k.y, GOAL.cy - GOAL.half - 30, GOAL.cy + GOAL.half + 30);
    if (k.diveT <= 0) {
      k.recoverT = 0.55;
      k.vx = 0;
      k.vy = 0;
    }
    return;
  }
  if (k.recoverT > 0) {
    k.recoverT -= dt;
    return;
  }
  // Shuffle along the line with the ball, staying goal-side.
  const t = clamp((ball.y - GOAL.cy) / (GOAL.half * 2.4), -1, 1);
  const wantY = GOAL.cy + t * GOAL.half * 0.8;
  moveToward(k, standX, wantY, 200, dt);
  // A fast ball heading for our goal: read it, wait, then commit to a dive.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const towardUs = k.team === 0 ? ball.vx < -420 : ball.vx > 420;
  const close = k.team === 0 ? ball.x < ownGoalX + 430 : ball.x > ownGoalX - 430;
  if (towardUs && close && ballSpeed > 420 && k.reactT <= 0) {
    k.reactT = KEEPER.baseReact * (2 - diff) * rng.range(0.75, 1.25);
    // Predict where the ball crosses the line — and sometimes guess wrong.
    const timeToLine = Math.abs((ownGoalX - ball.x) / ball.vx);
    let aimY = ball.y + ball.vy * timeToLine;
    if (rng.chance(0.18)) aimY = GOAL.cy + (rng.chance(0.5) ? -1 : 1) * GOAL.half * rng.range(0.5, 1.1);
    k.diveAimY = clamp(aimY, GOAL.cy - GOAL.half - 12, GOAL.cy + GOAL.half + 12);
  }
  if (k.reactT > 0) {
    k.reactT -= dt;
    if (k.reactT <= 0) {
      k.diveT = 0.5;
      const dy = k.diveAimY - k.y;
      const d = Math.hypot(standX - k.x, dy);
      const sp = KEEPER.diveSpeed * diff;
      k.vx = ((standX - k.x) / Math.max(d, 1)) * sp * 0.35;
      k.vy = (dy / Math.max(d, 1)) * sp;
    }
  }
  // Slow ball rolling in: the keeper smothers it.
  if (ballSpeed < 240 && dist(k.x, k.y, ball.x, ball.y) < PLAYER_R + 14) {
    ball.vx *= 0.2;
    ball.vy *= 0.2;
    ball.x = k.x + (k.team === 0 ? 20 : -20);
    ball.lastTouch = k.team;
  }
}

// Outfield opponent AI, run every 100ms from context: chase, carry, shoot.
export function opponentThink(players, ball, dt, diff, rng, tick) {
  const opp = players.filter((p) => p.team === 1 && p.role !== 'GK');
  const ours = players.filter((p) => p.team === 0);
  const carrier = ball.lastTouch === 1 ? opp.reduce((best, p) => (dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best), opp[0]) : null;
  const chase = opp.reduce((best, p) => (dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best), opp[0]);
  for (const p of opp) {
    if (p.downT > 0 || p.sliding) continue;
    const goalX = FIELD.x;
    const goalY = GOAL.cy;
    if (carrier === p) {
      // Carry toward goal; shoot when in range, pass if crowded.
      const dGoal = dist(p.x, p.y, goalX, goalY);
      const defenderNear = ours.some((o) => dist(o.x, o.y, p.x, p.y) < 46);
      if (tick && dGoal < 300 * diff + 40 && rng.chance(defenderNear ? 0.5 : 0.75)) {
        p.wantShot = 0.45 + rng.range(0, 0.3); // charge seconds, then release
      } else if (tick && defenderNear && rng.chance(0.3)) {
        p.wantPass = true;
      }
      const tx = goalX + 30;
      const ty = goalY + Math.sin((p.x + p.y) * 0.01) * 60;
      moveToward(p, tx, ty, 235 * diff, dt);
    } else if (chase === p) {
      moveToward(p, ball.x, ball.y, 245 * diff, dt);
      // Slide when close and the ball is loose in front.
      if (tick && dist(p.x, p.y, ball.x, ball.y) < 52 && rng.chance(0.35)) p.wantSlide = true;
    } else {
      // Support: hold a goal-side shape, drift into space.
      const tx = ball.x + 170;
      const ty = p.role === 'MF' ? GOAL.cy + (p.homeY - GOAL.cy) * 0.7 : p.homeY;
      moveToward(p, clamp(tx, FIELD.x + 60, FIELD.x + FIELD.w - 60), ty, 170, dt);
    }
  }
}

// Teammate AI: the two players you are not controlling run into open space.
export function teammateThink(players, ball, controlled, dt) {
  const mates = players.filter((p) => p.team === 0 && p.role !== 'GK' && p !== controlled);
  const weHaveIt = ball.lastTouch === 0;
  for (const p of mates) {
    if (p.downT > 0 || p.sliding) continue;
    let tx;
    let ty;
    if (weHaveIt) {
      // Offer a passing lane: push up-field, away from the nearest opponent.
      const fwd = ball.x + 190;
      tx = clamp(fwd, FIELD.x + 80, FIELD.x + FIELD.w - 90);
      ty = p.homeY + Math.sin(ball.x * 0.005 + p.num) * 70;
    } else {
      // Goal-side, between the ball and our goal.
      tx = clamp(ball.x - 130, FIELD.x + 60, FIELD.x + FIELD.w - 60);
      ty = p.homeY * 0.6 + ball.y * 0.4;
    }
    moveToward(p, tx, ty, 185, dt);
  }
}

// Pick the pass target: the teammate best aligned with the carrier's facing.
export function choosePassTarget(carrier, mates) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - carrier.x;
    const dy = m.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 520) continue;
    const align = (dx * Math.cos(carrier.facing) + dy * Math.sin(carrier.facing)) / d;
    const score = align * 2 - d / 400;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}
