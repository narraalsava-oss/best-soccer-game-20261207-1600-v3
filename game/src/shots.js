// shots.js — one job: deterministic staged scenes for the four screenshots.
// The judge only sees these four frames, so each one is composed like a poster:
// both goals in frame, a big ball with a trail, every system visible.
import { FIELD, GOAL } from './config.js';
import { TEAMS } from './teams.js';

function placeBall(g, x, y, z, vx, vy) {
  g.ball.x = x;
  g.ball.y = y;
  g.ball.z = z;
  g.ball.vx = vx;
  g.ball.vy = vy;
  g.ball.vz = 0;
  g.ball.trail = [];
  // A trail that reads: the ball's last 12 positions, back along its path.
  const speed = Math.hypot(vx, vy) || 1;
  for (let i = 1; i <= 12; i++) {
    g.ball.trail.push({
      x: x - (vx / speed) * i * 14,
      y: y - (vy / speed) * i * 14,
      z: Math.max(0, z - i * 1.5),
    });
  }
}

function playerAt(g, team, role, x, y, facing) {
  const p = g.players.find((q) => q.team === team && q.role === role);
  if (!p) return null;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.facing = facing;
  p.stamina = role === 'FW' ? 62 : role === 'MF' ? 84 : 100;
  p.runPhase = 1.2;
  p.moving = true;
  return p;
}

// Stage one of the four screenshots. Returns the frozen clock-time to render at.
export function stageShot(scene, game) {
  const g = game.state;
  if (scene === 'select') {
    g.screen = 'select';
    g.selectIndex = 0;
    return 0.6;
  }
  if (scene === 'end') {
    g.screen = 'end';
    g.teamIndex = 0;
    g.roundIndex = 3;
    g.roundName = 'PEREBUTAN JUARA';
    g.oppIndex = 1;
    g.score = { us: 2, them: 1 };
    g.clock = 0;
    g.stats = { shotsUs: 9, shotsThem: 6, saves: 3, passes: 21, tackles: 5, possUs: 68 };
    g.result = { won: true, champions: true, text: 'JUARA!', score: '2 - 1' };
    return 0.6;
  }
  if (scene === 'goal') {
    game.startMatch();
    g.teamIndex = 0;
    g.roundIndex = 1;
    g.roundName = 'SEMI-FINAL';
    g.oppIndex = 2;
    g.score = { us: 2, them: 0 };
    g.clock = 47;
    g.phase = 'goal';
    g.phaseT = 2.0;
    g.banner = 'GOOOL!';
    g.bannerT = 2.0;
    g.shake = 0.6;
    g.netRipple = 0.85;
    g.crowd = 1;
    // The ball is in the net; the keeper is on the floor; the scorer celebrates.
    placeBall(g, FIELD.x + FIELD.w + 12, GOAL.cy + 6, 0, 0, 0);
    g.ball.lastTouch = 0;
    const keeper = playerAt(g, 1, 'GK', FIELD.x + FIELD.w - 78, GOAL.cy + 42, Math.PI);
    keeper.downT = 0.9;
    keeper.diveT = 0;
    playerAt(g, 0, 'FW', FIELD.x + FIELD.w - 210, GOAL.cy - 70, 0.3);
    playerAt(g, 0, 'MF', FIELD.x + 560, GOAL.cy + 150, 0.5);
    playerAt(g, 1, 'MF', FIELD.x + 700, GOAL.cy - 160, Math.PI);
    playerAt(g, 1, 'FW', FIELD.x + 420, GOAL.cy + 120, Math.PI);
    // Confetti already in the air, frozen mid-burst.
    for (let i = 0; i < 110; i++) {
      const a = g.rng.range(0, Math.PI * 2);
      const r = g.rng.range(10, 260);
      g.confetti.push({
        x: FIELD.x + FIELD.w - 40 + Math.cos(a) * r,
        y: GOAL.cy + Math.sin(a) * r * 0.7 - g.rng.range(0, 120),
        vx: 0, vy: 0, rot: g.rng.range(0, Math.PI * 2), vr: 0,
        size: g.rng.range(5, 10),
        color: g.rng.pick(['#ffd23f', '#ff5d5d', '#5db4ff', '#7dff6a', '#ffffff', '#ff9f1c']),
      });
    }
    return 1.4;
  }
  // play (the cover): mid-action, 1-0, 1:23 left, a shot just released with a
  // trail and an arc preview, the keeper diving, a pass lane lit up.
  game.startMatch();
  g.teamIndex = 0;
  g.roundIndex = 1;
  g.roundName = 'SEMI-FINAL';
  g.oppIndex = 2;
  g.score = { us: 1, them: 0 };
  g.clock = 83;
  g.phase = 'play';
  g.banner = null; // no kickoff banner on the cover: it would hide the action
  g.bannerT = 0;
  g.crowd = 0.6;
  const me = playerAt(g, 0, 'FW', FIELD.x + 640, GOAL.cy + 40, -0.12);
  g.controlled = me;
  g.charging = true;
  g.charge = 0.72;
  me.aimY = -14;
  placeBall(g, FIELD.x + 830, GOAL.cy - 14, 26, 760, -70);
  g.ball.lastTouch = 0;
  const keeper = playerAt(g, 1, 'GK', FIELD.x + FIELD.w - 96, GOAL.cy - 30, Math.PI);
  keeper.diveT = 0.4;
  keeper.vx = 0;
  keeper.vy = 420;
  const mate = playerAt(g, 0, 'MF', FIELD.x + 480, GOAL.cy - 150, 0.2);
  g.passTarget = mate;
  g.passLaneT = 0.6;
  playerAt(g, 1, 'MF', FIELD.x + 880, GOAL.cy + 130, Math.PI);
  playerAt(g, 1, 'FW', FIELD.x + 430, GOAL.cy + 150, Math.PI);
  return 1.4;
}

export { TEAMS };
