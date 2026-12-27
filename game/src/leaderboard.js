// Round-robin leaderboard runner (every pair, both seat orders via 2-leg seat-swap duels).

import { DUEL_RULES, runDuel } from './engine.js';

export const DEFAULT_LEAGUE_SEEDS = Object.freeze([
  'LEAGUE-101',
  'LEAGUE-202',
  'LEAGUE-303',
]);

export function runRoundRobinLeaderboard(bots, seeds = DEFAULT_LEAGUE_SEEDS) {
  const seedList = Array.isArray(seeds) && seeds.length > 0 ? seeds : DEFAULT_LEAGUE_SEEDS;
  const statsMap = new Map();

  for (const bot of bots) {
    statsMap.set(bot.id, {
      bot,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      leaguePoints: 0,
      totalScore: 0,
      totalOrdersWon: 0,
      totalCapacityUsed: 0,
      totalCapacityBudget: 0,
      duels: [],
    });
  }

  const allDuels = [];
  const matrix = new Map();

  for (let i = 0; i < bots.length; i += 1) {
    for (let j = i + 1; j < bots.length; j += 1) {
      const b1 = bots[i];
      const b2 = bots[j];
      let pairWins1 = 0;
      let pairWins2 = 0;
      let pairDraws = 0;
      let pairDiff1 = 0;
      let sampleDuel = null;

      for (const seed of seedList) {
        const duel = runDuel(b1, b2, seed);
        if (!sampleDuel) sampleDuel = duel;
        allDuels.push(duel);

        const s1 = statsMap.get(b1.id);
        const s2 = statsMap.get(b2.id);
        s1.played += 1;
        s2.played += 1;
        s1.totalScore += duel.totals.bot1Total;
        s2.totalScore += duel.totals.bot2Total;
        s1.totalOrdersWon += duel.totals.bot1OrdersWon;
        s2.totalOrdersWon += duel.totals.bot2OrdersWon;
        s1.totalCapacityUsed += (DUEL_RULES.startCapacity - duel.legs[0].capARemaining)
          + (DUEL_RULES.startCapacity - duel.legs[1].capBRemaining);
        s2.totalCapacityUsed += (DUEL_RULES.startCapacity - duel.legs[0].capBRemaining)
          + (DUEL_RULES.startCapacity - duel.legs[1].capARemaining);
        s1.totalCapacityBudget += DUEL_RULES.startCapacity * 2;
        s2.totalCapacityBudget += DUEL_RULES.startCapacity * 2;
        s1.duels.push(duel);
        s2.duels.push(duel);

        pairDiff1 += duel.totals.bot1Total - duel.totals.bot2Total;

        if (duel.totals.winner === 'bot1') {
          s1.wins += 1;
          s1.leaguePoints += 3;
          s2.losses += 1;
          pairWins1 += 1;
        } else if (duel.totals.winner === 'bot2') {
          s2.wins += 1;
          s2.leaguePoints += 3;
          s1.losses += 1;
          pairWins2 += 1;
        } else {
          s1.draws += 1;
          s2.draws += 1;
          s1.leaguePoints += 1;
          s2.leaguePoints += 1;
          pairDraws += 1;
        }
      }

      matrix.set(`${b1.id}::${b2.id}`, {
        wins: pairWins1,
        draws: pairDraws,
        losses: pairWins2,
        scoreDiff: pairDiff1,
        seed: sampleDuel.seed,
        hash: sampleDuel.hash,
      });
      matrix.set(`${b2.id}::${b1.id}`, {
        wins: pairWins2,
        draws: pairDraws,
        losses: pairWins1,
        scoreDiff: -pairDiff1,
        seed: sampleDuel.seed,
        hash: sampleDuel.hash,
      });
    }
  }

  const standings = [...statsMap.values()]
    .map((s) => ({
      ...s,
      avgScore: s.played > 0 ? s.totalScore / s.played : 0,
      avgOrdersWon: s.played > 0 ? s.totalOrdersWon / s.played : 0,
      capUtilization: s.totalCapacityBudget > 0 ? s.totalCapacityUsed / s.totalCapacityBudget : 0,
    }))
    .sort((a, b) => (
      b.leaguePoints - a.leaguePoints
      || b.avgScore - a.avgScore
      || b.wins - a.wins
      || a.bot.name.localeCompare(b.bot.name)
    ))
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  return {
    seeds: seedList,
    botCount: bots.length,
    pairCount: (bots.length * (bots.length - 1)) / 2,
    totalDuels: allDuels.length,
    totalLegs: allDuels.length * 2,
    standings,
    matrix,
    duels: allDuels,
  };
}

export function buildHeadToHeadMatrix(leaderboard) {
  const orderedBots = leaderboard.standings.map((s) => s.bot);
  return orderedBots.map((rowBot) => ({
    rowBot,
    cells: orderedBots.map((colBot) => {
      if (rowBot.id === colBot.id) return { self: true };
      return { self: false, colBot, ...leaderboard.matrix.get(`${rowBot.id}::${colBot.id}`) };
    }),
  }));
}
