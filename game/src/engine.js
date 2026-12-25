// BotArena sealed-bid delivery order duel engine (100% deterministic, zero external deps).

export const DUEL_RULES = Object.freeze({
  ordersPerLeg: 30,
  minOrderSize: 1,
  maxOrderSize: 5,
  minCeiling: 8,
  maxCeiling: 28,
  startCapacity: 24,
  unitCost: 3,
  seatPriority: 'A',
  legs: 2,
});

export function hashSeedToUint32(seedInput) {
  const str = String(seedInput ?? 'SEED-0001');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createSeededRng(seedInput) {
  let state = hashSeedToUint32(seedInput) || 0x9e3779b9;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rng = createSeededRng(`orders::${String(seed)}`);
  const orders = [];
  for (let i = 0; i < DUEL_RULES.ordersPerLeg; i += 1) {
    const sizeSpan = DUEL_RULES.maxOrderSize - DUEL_RULES.minOrderSize + 1;
    const size = DUEL_RULES.minOrderSize + Math.floor(rng() * sizeSpan);
    const ceilSpan = DUEL_RULES.maxCeiling - DUEL_RULES.minCeiling + 1;
    const ceiling = DUEL_RULES.minCeiling + Math.floor(rng() * ceilSpan);
    const cost = size * DUEL_RULES.unitCost;
    orders.push({
      index: i,
      number: i + 1,
      size,
      ceiling,
      cost,
      minValidBid: cost + 1,
      feasible: ceiling > cost,
    });
  }
  return orders;
}

export function validateBid(rawBid, order, remainingCapacity) {
  if (rawBid === null || rawBid === undefined) {
    return { valid: false, passed: true, bid: null, reason: 'PASS' };
  }
  if (typeof rawBid !== 'number' || !Number.isInteger(rawBid)) {
    return { valid: false, passed: false, bid: null, rawBid, reason: 'NOT_INTEGER' };
  }
  if (remainingCapacity < order.size) {
    return { valid: false, passed: false, bid: rawBid, reason: 'INSUFFICIENT_CAPACITY' };
  }
  if (rawBid <= order.cost) {
    return { valid: false, passed: false, bid: rawBid, reason: 'AT_OR_BELOW_COST' };
  }
  if (rawBid > order.ceiling) {
    return { valid: false, passed: false, bid: rawBid, reason: 'ABOVE_CEILING' };
  }
  return { valid: true, passed: false, bid: rawBid, reason: 'VALID' };
}

export function resolveOrder(order, evalA, evalB, seatAId, seatBId) {
  if (!evalA.valid && !evalB.valid) {
    const noFeasible = !order.feasible;
    return {
      winnerSeat: null,
      winnerBotId: null,
      winningBid: null,
      profit: 0,
      reasonCode: noFeasible ? 'INFEASIBLE_ORDER' : 'NO_VALID_BID',
      explanation: noFeasible
        ? `Order cost (${order.cost}) >= ceiling (${order.ceiling}); no valid bid possible.`
        : 'Neither bot placed a valid bid; order remains unassigned.',
    };
  }
  if (evalA.valid && !evalB.valid) {
    const profit = evalA.bid - order.cost;
    return {
      winnerSeat: 'A',
      winnerBotId: seatAId,
      winningBid: evalA.bid,
      profit,
      reasonCode: 'ONLY_VALID_BID',
      explanation: `Seat A won with sole valid bid ${evalA.bid} (Seat B: ${formatRejectReason(evalB.reason)}); profit +${profit} (${evalA.bid} - ${order.cost}).`,
    };
  }
  if (!evalA.valid && evalB.valid) {
    const profit = evalB.bid - order.cost;
    return {
      winnerSeat: 'B',
      winnerBotId: seatBId,
      winningBid: evalB.bid,
      profit,
      reasonCode: 'ONLY_VALID_BID',
      explanation: `Seat B won with sole valid bid ${evalB.bid} (Seat A: ${formatRejectReason(evalA.reason)}); profit +${profit} (${evalB.bid} - ${order.cost}).`,
    };
  }
  if (evalA.bid < evalB.bid) {
    const profit = evalA.bid - order.cost;
    return {
      winnerSeat: 'A',
      winnerBotId: seatAId,
      winningBid: evalA.bid,
      profit,
      reasonCode: 'LOWER_BID',
      explanation: `Seat A undercut Seat B (${evalA.bid} vs ${evalB.bid}); earned +${profit} (${evalA.bid} - ${order.cost}).`,
    };
  }
  if (evalB.bid < evalA.bid) {
    const profit = evalB.bid - order.cost;
    return {
      winnerSeat: 'B',
      winnerBotId: seatBId,
      winningBid: evalB.bid,
      profit,
      reasonCode: 'LOWER_BID',
      explanation: `Seat B undercut Seat A (${evalB.bid} vs ${evalA.bid}); earned +${profit} (${evalB.bid} - ${order.cost}).`,
    };
  }
  const profit = evalA.bid - order.cost;
  return {
    winnerSeat: 'A',
    winnerBotId: seatAId,
    winningBid: evalA.bid,
    profit,
    reasonCode: 'TIE_SEAT_PRIORITY',
    explanation: `Equal valid bids at ${evalA.bid}; fixed Seat A priority awarded the order (+${profit}).`,
  };
}

export function formatRejectReason(code) {
  switch (code) {
    case 'PASS': return 'passed';
    case 'INSUFFICIENT_CAPACITY': return 'insufficient capacity';
    case 'AT_OR_BELOW_COST': return 'bid <= cost';
    case 'ABOVE_CEILING': return 'bid > ceiling';
    case 'NOT_INTEGER': return 'non-integer bid';
    default: return code;
  }
}

function runLeg(legNumber, orders, seatABot, seatBBot, seed) {
  let capA = DUEL_RULES.startCapacity;
  let capB = DUEL_RULES.startCapacity;
  let scoreA = 0;
  let scoreB = 0;
  const publicHistory = [];
  const steps = [];

  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];
    const capABefore = capA;
    const capBBefore = capB;

    const stateA = Object.freeze({
      orderIndex: order.index,
      orderNumber: order.number,
      totalOrders: orders.length,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      unitCost: DUEL_RULES.unitCost,
      orderCost: order.cost,
      remainingCapacity: capA,
      seat: 'A',
      seatPriority: DUEL_RULES.seatPriority,
      leg: legNumber,
      myScore: scoreA,
      opponentScore: scoreB,
      seed: String(seed),
      history: publicHistory.map((h) => ({ ...h })),
    });

    const stateB = Object.freeze({
      orderIndex: order.index,
      orderNumber: order.number,
      totalOrders: orders.length,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      unitCost: DUEL_RULES.unitCost,
      orderCost: order.cost,
      remainingCapacity: capB,
      seat: 'B',
      seatPriority: DUEL_RULES.seatPriority,
      leg: legNumber,
      myScore: scoreB,
      opponentScore: scoreA,
      seed: String(seed),
      history: publicHistory.map((h) => ({ ...h })),
    });

    const rngA = createSeededRng(`bot::${seed}::L${legNumber}::O${order.number}::A::${seatABot.id}`);
    const rngB = createSeededRng(`bot::${seed}::L${legNumber}::O${order.number}::B::${seatBBot.id}`);

    let rawA = null;
    let rawB = null;
    try {
      rawA = seatABot.decide(stateA, rngA);
    } catch {
      rawA = null;
    }
    try {
      rawB = seatBBot.decide(stateB, rngB);
    } catch {
      rawB = null;
    }

    const evalA = validateBid(rawA, order, capA);
    const evalB = validateBid(rawB, order, capB);
    const outcome = resolveOrder(order, evalA, evalB, seatABot.id, seatBBot.id);

    if (outcome.winnerSeat === 'A') {
      capA -= order.size;
      scoreA += outcome.profit;
    } else if (outcome.winnerSeat === 'B') {
      capB -= order.size;
      scoreB += outcome.profit;
    }

    const stepRecord = {
      stepIndex: (legNumber - 1) * orders.length + i,
      leg: legNumber,
      orderNumber: order.number,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      orderCost: order.cost,
      feasible: order.feasible,
      seatABotId: seatABot.id,
      seatBBotId: seatBBot.id,
      bidA: evalA.bid,
      bidAValid: evalA.valid,
      bidAReason: evalA.reason,
      bidB: evalB.bid,
      bidBValid: evalB.valid,
      bidBReason: evalB.reason,
      winnerSeat: outcome.winnerSeat,
      winnerBotId: outcome.winnerBotId,
      winningBid: outcome.winningBid,
      profit: outcome.profit,
      reasonCode: outcome.reasonCode,
      explanation: outcome.explanation,
      capABefore,
      capBBefore,
      capAAfter: capA,
      capBAfter: capB,
      scoreAAfter: scoreA,
      scoreBAfter: scoreB,
    };

    steps.push(stepRecord);
    publicHistory.push({
      orderNumber: order.number,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      winnerSeat: outcome.winnerSeat,
      winningBid: outcome.winningBid,
    });
  }

  return {
    leg: legNumber,
    seatABotId: seatABot.id,
    seatBBotId: seatBBot.id,
    scoreA,
    scoreB,
    capARemaining: capA,
    capBRemaining: capB,
    ordersWonA: steps.filter((s) => s.winnerSeat === 'A').length,
    ordersWonB: steps.filter((s) => s.winnerSeat === 'B').length,
    unassigned: steps.filter((s) => s.winnerSeat === null).length,
    steps,
  };
}

export function computeDuelLogHash(logCore) {
  const payload = JSON.stringify({
    schema: logCore.schema,
    seed: logCore.seed,
    bot1Id: logCore.bot1.id,
    bot2Id: logCore.bot2.id,
    orders: logCore.orders.map((o) => [o.number, o.size, o.ceiling]),
    steps: logCore.steps.map((s) => [
      s.leg,
      s.orderNumber,
      s.bidA,
      s.bidAReason,
      s.bidB,
      s.bidBReason,
      s.winnerSeat,
      s.profit,
      s.capAAfter,
      s.capBAfter,
    ]),
    totals: logCore.totals,
  });

  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x9e3779b1 >>> 0;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + ((i & 255) << 1);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }
  const part1 = h1.toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  const part2 = h2.toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  return `${part1}-${part2}`;
}

export function runDuel(bot1, bot2, seedInput) {
  const seed = String(seedInput ?? 'ARENA-2026').trim() || 'ARENA-2026';
  const orders = generateOrders(seed);
  const leg1 = runLeg(1, orders, bot1, bot2, seed);
  const leg2 = runLeg(2, orders, bot2, bot1, seed);

  const bot1Total = leg1.scoreA + leg2.scoreB;
  const bot2Total = leg1.scoreB + leg2.scoreA;
  const winner = bot1Total > bot2Total ? 'bot1' : bot2Total > bot1Total ? 'bot2' : 'draw';
  const winnerBotId = winner === 'bot1' ? bot1.id : winner === 'bot2' ? bot2.id : null;

  const steps = [
    ...leg1.steps.map((s) => ({
      ...s,
      bot1Bid: s.bidA,
      bot1BidValid: s.bidAValid,
      bot1BidReason: s.bidAReason,
      bot2Bid: s.bidB,
      bot2BidValid: s.bidBValid,
      bot2BidReason: s.bidBReason,
      bot1CapAfter: s.capAAfter,
      bot2CapAfter: s.capBAfter,
      bot1RunningTotal: s.scoreAAfter,
      bot2RunningTotal: s.scoreBAfter,
    })),
    ...leg2.steps.map((s) => ({
      ...s,
      bot1Bid: s.bidB,
      bot1BidValid: s.bidBValid,
      bot1BidReason: s.bidBReason,
      bot2Bid: s.bidA,
      bot2BidValid: s.bidAValid,
      bot2BidReason: s.bidAReason,
      bot1CapAfter: s.capBAfter,
      bot2CapAfter: s.capAAfter,
      bot1RunningTotal: leg1.scoreA + s.scoreBAfter,
      bot2RunningTotal: leg1.scoreB + s.scoreAAfter,
    })),
  ];

  const logCore = {
    schema: 'botarena/duel-log/v1',
    seed,
    rules: DUEL_RULES,
    bot1: { id: bot1.id, name: bot1.name, version: bot1.version ?? '1.0', tag: bot1.tag ?? 'Strategy' },
    bot2: { id: bot2.id, name: bot2.name, version: bot2.version ?? '1.0', tag: bot2.tag ?? 'Strategy' },
    orders,
    legs: [leg1, leg2],
    steps,
    totals: {
      bot1Leg1: leg1.scoreA,
      bot1Leg2: leg2.scoreB,
      bot1Total,
      bot2Leg1: leg1.scoreB,
      bot2Leg2: leg2.scoreA,
      bot2Total,
      winner,
      winnerBotId,
      margin: Math.abs(bot1Total - bot2Total),
      bot1OrdersWon: leg1.ordersWonA + leg2.ordersWonB,
      bot2OrdersWon: leg1.ordersWonB + leg2.ordersWonA,
      unassignedOrders: leg1.unassigned + leg2.unassigned,
    },
  };

  return {
    ...logCore,
    hash: computeDuelLogHash(logCore),
  };
}

export function exportDuelLogJson(duelLog) {
  return JSON.stringify(duelLog, null, 2);
}

export function importDuelLogJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err.message}` };
  }
  if (!parsed || parsed.schema !== 'botarena/duel-log/v1') {
    return { ok: false, error: 'Missing or unsupported schema (expected botarena/duel-log/v1).' };
  }
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== DUEL_RULES.ordersPerLeg) {
    return { ok: false, error: `Expected exactly ${DUEL_RULES.ordersPerLeg} orders in duel log.` };
  }
  if (!Array.isArray(parsed.steps) || parsed.steps.length !== DUEL_RULES.ordersPerLeg * 2) {
    return { ok: false, error: `Expected ${DUEL_RULES.ordersPerLeg * 2} steps across two swapped legs.` };
  }
  const expectedHash = computeDuelLogHash(parsed);
  if (parsed.hash && parsed.hash !== expectedHash) {
    return {
      ok: false,
      error: `Integrity hash mismatch: file says ${parsed.hash}, recomputed ${expectedHash}.`,
    };
  }
  return { ok: true, duelLog: { ...parsed, hash: expectedHash }, hashVerified: true };
}
