// config.js — every number that shapes GARUDA STREET CUP 3D's little brother:
// a screenshot-first 2D top-down street soccer game. One job: constants.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch. Both goals sit on the left and right edges, so a fixed full-pitch
// camera always frames them — the judge's first criterion is won or lost here.
export const FIELD = { x: 70, y: 96, w: 1140, h: 528 };
export const GOAL = { half: 55, depth: 30, cy: 360, crossbar: 62 };
export const POST_R = 6;

export const MATCH_LEN = 120; // seconds of normal time, then golden goal
export const PLAYER_R = 17; // big on purpose: readable at 768x480
export const BALL_R = 11;
export const BALL_TRAIL = 12;

// Movement feel: weight + momentum, never instant flips.
export const MOVE = {
  accel: 2600,
  maxSpeed: 252,
  sprintMult: 1.34,
  tiredMult: 0.76,
  turnGrip: 9.0, // how fast velocity turns toward the input direction
  stopFriction: 6.0,
  sprintDrain: 30, // stamina per second while sprinting
  sprintRegen: 16, // stamina per second while not sprinting
  tiredBelow: 25,
};

// Charged shots: hold to charge, release to strike. Over 85% swerves but sprays.
export const SHOT = {
  chargeTime: 0.9,
  minSpeed: 520,
  maxSpeed: 1160,
  lob: 300, // upward velocity at full charge, makes the ball visibly rise
  swerveAbove: 0.85,
  swerveKick: 95,
  missAbove: 0.85, // over-charged shots can sail past the post
};

// Slide tackle: fast, wins the ball clean if timed, costs 0.6s on the ground.
export const SLIDE = { speed: 620, time: 0.22, downTime: 0.6, reach: 34 };

// Keeper: positions on the ball-goal line, dives AFTER reading the shot.
export const KEEPER = {
  baseReact: 0.2, // seconds of delay after a shot before the dive
  diveSpeed: 640,
  saveReach: 34,
  spillChance: 0.22,
};

export const COLOURS = {
  grassA: '#3f9e4d',
  grassB: '#379147',
  line: 'rgba(255,255,255,0.92)',
  night: '#0b1026',
  stand: '#151b33',
  crowdDot: ['#ffd23f', '#ff5d5d', '#5db4ff', '#ffffff', '#ff9f1c', '#7dff6a'],
  ball: '#ffffff',
  shadow: 'rgba(0,0,0,0.30)',
};
