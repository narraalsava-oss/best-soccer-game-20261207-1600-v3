// match.js — one job: the match itself. Screens, the cup ladder, the clock,
// kick-offs, goals and golden goal, charged shots, passes, slides, switching.
// The ball is always free; a goal is a celebration, never a spreadsheet event.
import {
  BALL_R, FIELD, GOAL, KEEPER, MATCH_LEN, MOVE, PLAYER_R, SHOT, SLIDE,
} from './config.js';
import { TEAMS, ladderOpponent } from './teams.js';
import { dist, dribbleTouch, stepBall, stepPlayer } from './physics.js';
import { choosePassTarget, keeperThink, opponentThink, teammateThink } from './ai.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function makePlayer(team, role, x, y, num, speedMult) {
  return {
    team, role, x, y, homeY: y, vx: 0, vy: 0, r: PLAYER_R, num,
    facing: team === 0 ? 0 : Math.PI, stamina: 100, speedMult,
    sliding: false, slideT: 0, downT: 0, recoverT: 0, diveT: 0, reactT: 0,
    diveAimY: GOAL.cy, moving: false, runPhase: 0,
    wantShot: 0, wantPass: false, wantSlide: false,
  };
}

export function makeMatch(rng) {
  const g = {
    rng,
    screen: 'title', // title | select | ladder | play | end
    selectIndex: 0,
    teamIndex: 0,
    roundIndex: 0,
    oppIndex: 4,
    roundName: 'PEREMPAT FINAL',
    diff: 1,
    score: { us: 0, them: 0 },
    clock: MATCH_LEN,
    goldenGoal: false,
    phase: 'kickoff', // kickoff | play | goal
    phaseT: 0,
    players: [],
    ball: null,
    controlled: null,
    charge: 0,
    charging: false,
    passTarget: null,
    passLaneT: 0,
    stats: { shotsUs: 0, shotsThem: 0, saves: 0, passes: 0, tackles: 0, possUs: 0 },
    confetti: [],
    shake: 0,
    netRipple: 0,
    banner: null,
    bannerT: 0,
    crowd: 0.25,
    result: null,
    aiTick: 0,
    switchT: 0,
    time: 0,
    flashGoal: 0,
  };

  function formation(team) {
    // 3v3: keeper + mid + striker. Team 0 attacks right, team 1 attacks left.
    const left = team === 0;
    const gx = left ? FIELD.x + 70 : FIELD.x + FIELD.w - 70;
    const mx = left ? FIELD.x + 380 : FIELD.x + FIELD.w - 380;
    const sx = left ? FIELD.x + 620 : FIELD.x + FIELD.w - 620;
    return [
      { role: 'GK', x: gx, y: GOAL.cy },
      { role: 'MF', x: mx, y: GOAL.cy - 120 },
      { role: 'FW', x: sx, y: GOAL.cy + 90 },
    ];
  }

  function resetPositions(kickoffTeam) {
    g.players = [];
    const us = TEAMS[g.teamIndex];
    const them = TEAMS[g.oppIndex];
    const ourSpd = 1 + (us.pace - 78) / 220;
    const theirSpd = (1 + (them.pace - 78) / 220) * g.diff;
    formation(0).forEach((f, i) => g.players.push(makePlayer(0, f.role, f.x, f.y, i + 1, ourSpd)));
    formation(1).forEach((f, i) => g.players.push(makePlayer(1, f.role, f.x, f.y, i + 1, theirSpd)));
    g.ball = {
      x: FIELD.x + FIELD.w / 2, y: GOAL.cy, z: 0, vx: 0, vy: 0, vz: 0,
      trail: [], lastTouch: kickoffTeam,
    };
    g.controlled = g.players[2]; // our striker takes the kick-off
    g.charge = 0;
    g.charging = false;
    g.passTarget = null;
  }

  function startMatch() {
    const round = ladderOpponent(g.roundIndex, g.teamIndex);
    g.oppIndex = round.opp;
    g.roundName = round.name;
    g.diff = round.diff;
    g.score = { us: 0, them: 0 };
    g.clock = MATCH_LEN;
    g.goldenGoal = false;
    g.stats = { shotsUs: 0, shotsThem: 0, saves: 0, passes: 0, tackles: 0, possUs: 0 };
    g.confetti = [];
    g.result = null;
    resetPositions(0);
    g.screen = 'play';
    g.phase = 'kickoff';
    g.phaseT = 0.9;
    g.banner = 'MULAI!';
    g.bannerT = 0.9;
  }

  function burstConfetti(x, y, n) {
    const cols = ['#ffd23f', '#ff5d5d', '#5db4ff', '#7dff6a', '#ffffff', '#ff9f1c'];
    for (let i = 0; i < n; i++) {
      g.confetti.push({
        x, y,
        vx: g.rng.range(-160, 160),
        vy: g.rng.range(-320, -60),
        rot: g.rng.range(0, Math.PI * 2),
        vr: g.rng.range(-6, 6),
        size: g.rng.range(5, 10),
        color: g.rng.pick(cols),
      });
    }
  }

  function onGoal(scoringTeam) {
    if (scoringTeam === 0) g.score.us += 1;
    else g.score.them += 1;
    g.phase = 'goal';
    g.phaseT = 2.4;
    g.banner = 'GOOOL!';
    g.bannerT = 2.2;
    g.shake = 1;
    g.netRipple = 1;
    g.flashGoal = scoringTeam;
    g.crowd = 1;
    const gx = scoringTeam === 0 ? FIELD.x + FIELD.w : FIELD.x;
    burstConfetti(gx, GOAL.cy, 110);
    if (g.goldenGoal) {
      g.phaseT = 2.4; // golden goal ends the match after the celebration
    }
  }

  function endMatch() {
    g.screen = 'end';
    const won = g.score.us > g.score.them;
    const champions = won && g.roundIndex === 3;
    g.result = {
      won, champions,
      text: champions ? 'JUARA!' : won ? 'MENANG!' : g.score.us === g.score.them ? 'SERI' : 'KALAH',
      score: `${g.score.us} - ${g.score.them}`,
    };
  }

  function shoot(p, power) {
    const goalX = p.team === 0 ? FIELD.x + FIELD.w : FIELD.x;
    const goalDir = p.team === 0 ? 1 : -1;
    // Aim: toward the goal mouth, nudged by the player's vertical input.
    let aimY = GOAL.cy + (p.aimY || 0);
    if (power > SHOT.missAbove && g.rng.chance(0.3)) {
      aimY = GOAL.cy + (g.rng.chance(0.5) ? -1 : 1) * (GOAL.half + g.rng.range(14, 44));
    }
    const dx = goalX - g.ball.x;
    const dy = aimY - g.ball.y;
    const d = Math.max(Math.hypot(dx, dy), 1);
    const speed = SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * power;
    g.ball.vx = (dx / d) * speed;
    g.ball.vy = (dy / d) * speed;
    if (power > SHOT.swerveAbove) {
      g.ball.vy += (g.rng.chance(0.5) ? -1 : 1) * SHOT.swerveKick;
    }
    g.ball.vz = SHOT.lob * power;
    g.ball.lastTouch = p.team;
    if (p.team === 0) g.stats.shotsUs += 1;
    else g.stats.shotsThem += 1;
    p.kickFollow = 0.25;
    return speed;
  }

  function passBall(p) {
    const mates = g.players.filter((q) => q.team === p.team && q.role !== 'GK' && q !== p);
    const target = choosePassTarget(p, mates);
    if (!target) return false;
    const lead = 0.28;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dx = tx - g.ball.x;
    const dy = ty - g.ball.y;
    const d = Math.max(Math.hypot(dx, dy), 1);
    g.ball.vx = (dx / d) * 640;
    g.ball.vy = (dy / d) * 640;
    g.ball.vz = 0;
    g.ball.lastTouch = p.team;
    g.passTarget = target;
    g.passLaneT = 0.6;
    if (p.team === 0) g.stats.passes += 1;
    return true;
  }

  function doSlide(p) {
    if (p.sliding || p.downT > 0) return;
    p.sliding = true;
    p.slideT = SLIDE.time;
    const fx = Math.cos(p.facing);
    const fy = Math.sin(p.facing);
    p.vx = fx * SLIDE.speed;
    p.vy = fy * SLIDE.speed;
  }

  function keeperSaveCheck(k) {
    const b = g.ball;
    if (k.diveT <= 0) return;
    if (dist(k.x, k.y, b.x, b.y) < KEEPER.saveReach + BALL_R) {
      // The keeper gets a glove on it: deflect wide, maybe spill a rebound.
      const away = k.team === 0 ? 1 : -1;
      b.vx = away * g.rng.range(260, 420);
      b.vy = (b.y - GOAL.cy) * 2.2 + g.rng.range(-90, 90);
      b.vz = 150;
      if (k.team === 0) g.stats.saves += 1;
      k.diveT = 0;
      k.recoverT = 0.7;
      if (g.rng.chance(KEEPER.spillChance)) {
        b.vx *= 0.45;
        b.vy *= 0.45;
      }
    }
  }

  function nearestOurToBall() {
    const able = g.players.filter((p) => p.team === 0 && p.role !== 'GK' && !p.sliding && p.downT <= 0);
    const pool = able.length > 0 ? able : g.players.filter((p) => p.team === 0 && p.role !== 'GK');
    return pool.reduce((best, p) => (dist(p.x, p.y, g.ball.x, g.ball.y) < dist(best.x, best.y, g.ball.x, g.ball.y) ? p : best));
  }

  function updatePlay(dt, input, audio) {
    g.time += dt;
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 0.55);
    if (g.netRipple > 0) g.netRipple = Math.max(0, g.netRipple - dt * 0.4);
    if (g.bannerT > 0) g.bannerT -= dt;
    if (g.passLaneT > 0) g.passLaneT -= dt;
    g.crowd = Math.max(0.25, g.crowd - dt * 0.12);
    for (const c of g.confetti) {
      c.vy += 320 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
    }
    g.confetti = g.confetti.filter((c) => c.y < 760);

    if (g.phase === 'goal') {
      g.phaseT -= dt;
      stepBall(g.ball, dt);
      if (g.phaseT <= 0) {
        if (g.goldenGoal || g.clock <= 0) endMatch();
        else {
          resetPositions(g.score.us > g.score.them ? 1 : 0);
          g.phase = 'kickoff';
          g.phaseT = 0.7;
        }
      }
      return;
    }
    if (g.phase === 'kickoff') {
      g.phaseT -= dt;
      if (g.phaseT <= 0) {
        g.phase = 'play';
        g.banner = null;
      }
      return;
    }

    // Clock: normal time, then golden goal.
    g.clock -= dt;
    if (g.clock <= 0 && !g.goldenGoal) {
      if (g.score.us === g.score.them) {
        g.goldenGoal = true;
        g.banner = 'GOLDEN GOAL!';
        g.bannerT = 1.6;
        audio.whistle(true);
      } else {
        endMatch();
        return;
      }
    }
    if (g.ball.lastTouch === 0) g.stats.possUs += dt;

    // --- controlled player: input only when able to act ---
    const me = g.controlled;
    const mv = input.move();
    me.aimY = mv.y * 42;
    if (me.downT <= 0 && !me.sliding) {
      stepPlayer(me, mv.x, mv.y, input.sprint, dt);
      // Charged shot: hold while close to the ball, release to strike. Once a
      // charge starts it holds while the ball stays at your feet, even if an
      // opponent grazes it — the charge is the risk/reward, not the touch.
      const nearBall = dist(me.x, me.y, g.ball.x, g.ball.y) < 48;
      if (input.charging && nearBall) {
        if (!g.charging) audio.unlock();
        g.charging = true;
        g.charge = Math.min(1, g.charge + dt / SHOT.chargeTime);
      } else if (g.charging && !input.charging) {
        const power = Math.max(0.15, g.charge);
        shoot(me, power);
        audio.kick(power);
        g.charging = false;
        g.charge = 0;
      } else if (!input.charging) {
        g.charging = false;
        g.charge = 0;
      }
      if (input.wasPressed('KeyK')) passBall(me);
      if (input.wasPressed('KeyL')) doSlide(me);
    }

    // --- every outfield player: soft dribble touches, then slide/down timers.
    // Slides advance here for ALL players, so a sliding player never freezes
    // when control switches away mid-slide.
    for (const p of g.players) {
      if (p.role !== 'GK') dribbleTouch(g.ball, p, dt);
    }
    for (const p of g.players) {
      if (p.role === 'GK') continue;
      if (p.kickFollow > 0) p.kickFollow -= dt;
      if (p.downT > 0) {
        p.downT -= dt;
        continue;
      }
      if (p.sliding) {
        p.slideT -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-3 * dt);
        p.vy *= Math.exp(-3 * dt);
        if (dist(p.x, p.y, g.ball.x, g.ball.y) < SLIDE.reach + BALL_R) {
          const fx = Math.cos(p.facing);
          const fy = Math.sin(p.facing);
          g.ball.vx = fx * 520 + p.vx * 0.4;
          g.ball.vy = fy * 520 + p.vy * 0.4;
          g.ball.lastTouch = 1 - p.team; // knocked loose to the other side
          if (p.team === 0) g.stats.tackles += 1;
          p.sliding = false;
          p.downT = 0.25;
        }
        if (p.slideT <= 0) {
          p.sliding = false;
          p.downT = SLIDE.downTime;
        }
      }
    }

    // --- AI, every 100ms ---
    g.aiTick -= dt;
    const tick = g.aiTick <= 0;
    if (tick) g.aiTick = 0.1;
    const keepers = g.players.filter((p) => p.role === 'GK');
    keeperThink(keepers[0], g.ball, dt, g.diff, g.rng);
    keeperThink(keepers[1], g.ball, dt, g.diff, g.rng);
    opponentThink(g.players, g.ball, dt, g.diff, g.rng, tick);
    teammateThink(g.players, g.ball, me, dt);
    // Opponent's queued actions fire here.
    for (const p of g.players.filter((q) => q.team === 1 && q.role !== 'GK')) {
      if (p.wantShot > 0) {
        p.wantShot -= dt;
        if (p.wantShot <= 0 && dist(p.x, p.y, g.ball.x, g.ball.y) < 52) {
          shoot(p, 0.45 + g.rng.range(0, 0.35));
          audio.kick(0.5);
        }
      }
      if (p.wantPass) {
        p.wantPass = false;
        passBall(p);
      }
      if (p.wantSlide) {
        p.wantSlide = false;
        doSlide(p);
      }
    }

    // Opponent field players need their own movement integration: opponentThink
    // and teammateThink already move them; the controlled player moved above.
    // Keep everyone inside the pitch.
    for (const p of g.players) {
      if (p.role === 'GK') continue;
      p.x = clamp(p.x, FIELD.x + p.r, FIELD.x + FIELD.w - p.r);
      p.y = clamp(p.y, FIELD.y + p.r, FIELD.y + FIELD.h - p.r);
    }

    // Ball + goals + saves.
    const goal = stepBall(g.ball, dt);
    keeperSaveCheck(keepers[0]);
    keeperSaveCheck(keepers[1]);
    if (goal === 'right') onGoal(0);
    else if (goal === 'left') onGoal(1);

    // Auto-switch: the able outfield player nearest the ball is yours.
    // Never steal control mid-slide or while charging.
    g.switchT -= dt;
    if (g.switchT <= 0 && !g.charging && !me.sliding && me.downT <= 0) {
      g.switchT = 0.15;
      g.controlled = nearestOurToBall();
    }
    audio.setExcitement(g.crowd);
  }

  function update(dt, input, audio) {
    if (g.screen === 'play' && g.paused) {
      if (input.wasPressed('KeyP')) g.paused = false;
      return;
    }
    if (g.screen === 'play') updatePlay(dt, input, audio);
    else if (g.screen === 'title') {
      if (input.wasPressed('Enter')) {
        g.screen = 'select';
        audio.click();
      }
    } else if (g.screen === 'select') {
      if (input.wasPressed('ArrowLeft') || input.wasPressed('KeyA')) {
        g.selectIndex = (g.selectIndex + TEAMS.length - 1) % TEAMS.length;
        audio.click();
      }
      if (input.wasPressed('ArrowRight') || input.wasPressed('KeyD')) {
        g.selectIndex = (g.selectIndex + 1) % TEAMS.length;
        audio.click();
      }
      if (input.wasPressed('Enter')) {
        g.teamIndex = g.selectIndex;
        g.roundIndex = 0;
        g.screen = 'ladder';
        audio.click();
      }
    } else if (g.screen === 'ladder') {
      if (input.wasPressed('Enter')) {
        startMatch();
        audio.whistle(true);
      }
    } else if (g.screen === 'end') {
      if (input.wasPressed('KeyR')) {
        startMatch();
        audio.click();
      } else if (input.wasPressed('Enter')) {
        if (g.result && g.result.won && g.roundIndex < 3) {
          g.roundIndex += 1;
          g.screen = 'ladder';
        } else {
          g.screen = 'title';
        }
        audio.click();
      }
    }
    if (input.wasPressed('KeyP') && g.screen === 'play') {
      g.paused = !g.paused;
    }
  }

  return {
    state: g,
    startMatch,
    update,
    // For tests and the shot stager.
    resetPositions,
    onGoal,
    endMatch,
    shoot,
    passBall,
  };
}

export function formatClock(clock, goldenGoal) {
  if (goldenGoal) return 'GG';
  const s = Math.max(0, Math.ceil(clock));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
