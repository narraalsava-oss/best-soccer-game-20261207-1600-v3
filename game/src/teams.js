// teams.js — one job: the six Indonesian street teams and the 4-round cup ladder.
// Names are fictional street-football clubs, each with a visible stat flavour.
export const TEAMS = [
  {
    name: 'GARUDA MERAH', short: 'GRD', shirt: '#e11d2e', trim: '#ffffff',
    pace: 78, power: 84, stamina: 76, trait: 'Tembakan keras',
  },
  {
    name: 'JAKARTA RAYA', short: 'JKT', shirt: '#f5a300', trim: '#1a1a1a',
    pace: 84, power: 72, stamina: 78, trait: 'Sayap kilat',
  },
  {
    name: 'BANDUNG KIDUL', short: 'BDG', shirt: '#1d7ae1', trim: '#ffffff',
    pace: 74, power: 76, stamina: 88, trait: 'Nafas panjang',
  },
  {
    name: 'SURABAYA TIMUR', short: 'SBY', shirt: '#1fae59', trim: '#ffffff',
    pace: 80, power: 80, stamina: 80, trait: 'Seimbang total',
  },
  {
    name: 'MEDAN UTARA', short: 'MDN', shirt: '#7a3fd1', trim: '#ffd23f',
    pace: 72, power: 88, stamina: 74, trait: 'Tembok + bom',
  },
  {
    name: 'YOGYA SELATAN', short: 'YGY', shirt: '#0f2a4a', trim: '#ffd23f',
    pace: 82, power: 74, stamina: 84, trait: 'Teknik jalanan',
  },
];

// The cup ladder: quarter, semi, final, champions. Difficulty climbs every round.
export const LADDER = [
  { name: 'PEREMPAT FINAL', opp: 4, diff: 1.0, stars: 1 },
  { name: 'SEMI-FINAL', opp: 2, diff: 1.07, stars: 2 },
  { name: 'FINAL', opp: 3, diff: 1.14, stars: 3 },
  { name: 'PEREBUTAN JUARA', opp: 1, diff: 1.22, stars: 4 },
];

export function ladderOpponent(roundIndex, playerTeam) {
  const round = LADDER[roundIndex];
  let opp = round.opp;
  if (opp === playerTeam) opp = (opp + 1) % TEAMS.length;
  return { ...round, opp };
}
