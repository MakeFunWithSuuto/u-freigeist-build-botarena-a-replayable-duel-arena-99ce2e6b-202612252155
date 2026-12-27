// Version Comparison engine: evaluates Bot Version X vs Bot Version Y across identical opponents & seeds.

import { runDuel } from './engine.js';

export const DEFAULT_COMPARE_SEEDS = Object.freeze([
  'CMP-401',
  'CMP-402',
  'CMP-403',
]);

export function compareBotVersions(botX, botY, opponents, seeds = DEFAULT_COMPARE_SEEDS) {
  const oppList = opponents.slice(0, 3);
  const seedList = Array.isArray(seeds) && seeds.length > 0 ? seeds : DEFAULT_COMPARE_SEEDS;

  let totalScoreX = 0;
  let totalScoreY = 0;
  let winsX = 0;
  let drawsX = 0;
  let lossesX = 0;
  let winsY = 0;
  let drawsY = 0;
  let lossesY = 0;

  const byOpponent = [];
  const changedOrders = [];

  for (const opponent of oppList) {
    let oppScoreX = 0;
    let oppScoreY = 0;
    let rivalScoreX = 0;
    let rivalScoreY = 0;
    let oppWinsX = 0;
    let oppWinsY = 0;
    let oppDrawsX = 0;
    let oppDrawsY = 0;
    const pairs = [];

    for (const seed of seedList) {
      const duelX = runDuel(botX, opponent, seed);
      const duelY = runDuel(botY, opponent, seed);

      oppScoreX += duelX.totals.bot1Total;
      oppScoreY += duelY.totals.bot1Total;
      rivalScoreX += duelX.totals.bot2Total;
      rivalScoreY += duelY.totals.bot2Total;
      totalScoreX += duelX.totals.bot1Total;
      totalScoreY += duelY.totals.bot1Total;

      if (duelX.totals.winner === 'bot1') { winsX += 1; oppWinsX += 1; }
      else if (duelX.totals.winner === 'draw') { drawsX += 1; oppDrawsX += 1; }
      else lossesX += 1;

      if (duelY.totals.winner === 'bot1') { winsY += 1; oppWinsY += 1; }
      else if (duelY.totals.winner === 'draw') { drawsY += 1; oppDrawsY += 1; }
      else lossesY += 1;

      const diffRows = extractChangedOrders(duelX, duelY, botX, botY, opponent);
      changedOrders.push(...diffRows);
      pairs.push({ seed, duelX, duelY, changedCount: diffRows.length });
    }

    byOpponent.push({
      opponent,
      scoreX: oppScoreX,
      scoreY: oppScoreY,
      rivalScoreX,
      rivalScoreY,
      marginX: oppScoreX - rivalScoreX,
      marginY: oppScoreY - rivalScoreY,
      deltaScore: oppScoreY - oppScoreX,
      winsX: oppWinsX,
      drawsX: oppDrawsX,
      lossesX: seedList.length - oppWinsX - oppDrawsX,
      winsY: oppWinsY,
      drawsY: oppDrawsY,
      lossesY: seedList.length - oppWinsY - oppDrawsY,
      pairs,
    });
  }

  changedOrders.sort((a, b) => Math.abs(b.deltaProfit) - Math.abs(a.deltaProfit) || a.seed.localeCompare(b.seed) || a.stepIndex - b.stepIndex);

  const gainCount = changedOrders.filter((r) => r.deltaProfit > 0).length;
  const regressionCount = changedOrders.filter((r) => r.deltaProfit < 0).length;
  const neutralCount = changedOrders.filter((r) => r.deltaProfit === 0).length;

  return {
    botX,
    botY,
    opponents: oppList,
    seeds: seedList,
    totalDuelsPerVersion: oppList.length * seedList.length,
    totalOrdersCompared: oppList.length * seedList.length * 60,
    totalScoreX,
    totalScoreY,
    deltaScore: totalScoreY - totalScoreX,
    recordX: { wins: winsX, draws: drawsX, losses: lossesX },
    recordY: { wins: winsY, draws: drawsY, losses: lossesY },
    byOpponent,
    changedOrders,
    gainCount,
    regressionCount,
    neutralCount,
  };
}

export function extractChangedOrders(duelX, duelY, botX, botY, opponent) {
  const rows = [];
  for (let i = 0; i < duelX.steps.length; i += 1) {
    const sx = duelX.steps[i];
    const sy = duelY.steps[i];
    const xWon = sx.winnerBotId === botX.id;
    const yWon = sy.winnerBotId === botY.id;
    const xProfit = xWon ? sx.profit : 0;
    const yProfit = yWon ? sy.profit : 0;
    const outcomeChanged = (
      xWon !== yWon
      || xProfit !== yProfit
      || (sx.winnerSeat !== sy.winnerSeat)
    );
    if (!outcomeChanged) continue;

    const deltaProfit = yProfit - xProfit;
    let swingLabel = 'OPP-ONLY SHIFT';
    if (!xWon && yWon) swingLabel = 'GAINED ORDER';
    else if (xWon && !yWon) swingLabel = 'LOST ORDER';
    else if (deltaProfit > 0) swingLabel = 'HIGHER MARGIN';
    else if (deltaProfit < 0) swingLabel = 'LOWER MARGIN';

    rows.push({
      seed: duelX.seed,
      leg: sx.leg,
      stepIndex: sx.stepIndex,
      orderNumber: sx.orderNumber,
      orderSize: sx.orderSize,
      priceCeiling: sx.priceCeiling,
      orderCost: sx.orderCost,
      opponentId: opponent.id,
      opponentName: opponent.name,
      duelXHash: duelX.hash,
      duelYHash: duelY.hash,
      bidX: sx.bot1Bid,
      reasonX: sx.bot1BidReason,
      wonX: xWon,
      profitX: xProfit,
      bidY: sy.bot1Bid,
      reasonY: sy.bot1BidReason,
      wonY: yWon,
      profitY: yProfit,
      oppBidX: sx.bot2Bid,
      oppBidY: sy.bot2Bid,
      oppReasonX: sx.bot2BidReason,
      oppReasonY: sy.bot2BidReason,
      winnerSeatX: sx.winnerSeat,
      winnerSeatY: sy.winnerSeat,
      deltaProfit,
      swingLabel,
    });
  }
  return rows;
}
