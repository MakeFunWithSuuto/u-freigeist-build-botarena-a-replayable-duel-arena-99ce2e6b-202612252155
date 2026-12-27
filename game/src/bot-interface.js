// BotArena Developer Bot Interface: schema, strategy factory, validation, and custom bot registry.

import { DUEL_RULES } from './engine.js';

export const BOT_STATE_FIELDS = Object.freeze([
  { field: 'orderNumber', type: '1..30', description: 'Current delivery order number in the leg' },
  { field: 'totalOrders', type: '30', description: 'Total orders in the leg (always 30)' },
  { field: 'orderSize', type: '1..5', description: 'Capacity units required to fulfill the order' },
  { field: 'priceCeiling', type: '8..28', description: 'Maximum valid integer bid allowed' },
  { field: 'orderCost', type: '3 * size', description: 'Delivery cost (3 points per capacity unit)' },
  { field: 'remainingCapacity', type: '0..24', description: 'Your bot remaining capacity in this leg' },
  { field: 'seat', type: '"A" | "B"', description: 'Current seat (Seat A holds fixed tie-break priority)' },
  { field: 'leg', type: '1 | 2', description: 'Current leg (seats swap and capacity resets to 24 in Leg 2)' },
  { field: 'history', type: 'OrderSummary[]', description: 'Completed orders so far in this leg (no opponent hidden bids)' },
]);

export function createBotStrategy({ id, name, version = '1.0', tag = 'Custom', summary = '', color = '#475569', decide }) {
  if (!id || typeof id !== 'string') throw new Error('Bot requires a non-empty string id.');
  if (typeof decide !== 'function') throw new Error('Bot requires a decide(state, rng) function.');
  return Object.freeze({ id, name: name || id, version, tag, summary, color, decide });
}

export function createParametricBot(config) {
  const {
    id,
    name,
    version = '1.0',
    tag = 'Custom Policy',
    color = '#7C3AED',
    minMarginPerUnit = 1.6,
    baseCeilingFraction = 0.55,
    scarcityWeight = 0.35,
    endgameOrders = 8,
    endgameDiscount = 0.3,
    maxOrderSize = 5,
    tieUndercut = 1,
  } = config;

  return createBotStrategy({
    id,
    name,
    version,
    tag,
    color,
    summary: `Markup ${Math.round(baseCeilingFraction * 100)}% · min ${minMarginPerUnit}/u · endgame ${endgameOrders}o`,
    decide(state) {
      if (state.remainingCapacity < state.orderSize) return null;
      if (state.orderSize > maxOrderSize) return null;
      const minBid = state.orderCost + 1;
      const maxBid = state.priceCeiling;
      if (minBid > maxBid) return null;

      const ordersLeft = state.totalOrders - state.orderIndex;
      const slack = maxBid - minBid;
      const capRatio = state.remainingCapacity / DUEL_RULES.startCapacity;
      const expectedDemandLeft = ordersLeft * 2.4;
      const scarcity = Math.max(0, Math.min(1, 1 - state.remainingCapacity / Math.max(1, expectedDemandLeft)));

      const minTotalMargin = Math.ceil(minMarginPerUnit * state.orderSize);
      const effectiveFloor = state.orderCost + minTotalMargin;
      if (ordersLeft > endgameOrders && effectiveFloor > maxBid) return null;

      let fraction = baseCeilingFraction + scarcityWeight * scarcity * (1 - capRatio);
      if (ordersLeft <= endgameOrders) {
        fraction -= endgameDiscount * (1 - ordersLeft / (endgameOrders + 1));
      }
      if (state.seat === 'B') {
        fraction -= 0.04;
      }
      fraction = Math.max(0.02, Math.min(0.95, fraction));

      let target = Math.round(minBid + slack * fraction);
      if (state.seat === 'B' && tieUndercut > 0) {
        target -= tieUndercut;
      }
      target = Math.max(minBid, Math.min(maxBid, target));
      return target;
    },
  });
}

export function validateBotModule(bot) {
  const issues = [];
  if (!bot || typeof bot !== 'object') return { ok: false, issues: ['Bot export must be an object.'] };
  if (!bot.id || typeof bot.id !== 'string') issues.push('Missing string property: id');
  if (!bot.name || typeof bot.name !== 'string') issues.push('Missing string property: name');
  if (typeof bot.decide !== 'function') issues.push('Missing function: decide(state, rng)');
  if (issues.length > 0) return { ok: false, issues };

  const probe = Object.freeze({
    orderIndex: 0,
    orderNumber: 1,
    totalOrders: 30,
    orderSize: 2,
    priceCeiling: 16,
    unitCost: 3,
    orderCost: 6,
    remainingCapacity: 24,
    seat: 'A',
    seatPriority: 'A',
    leg: 1,
    myScore: 0,
    opponentScore: 0,
    seed: 'VERIFY-PROBE',
    history: [],
  });
  const fixedRng = () => 0.42;
  const r1 = bot.decide(probe, fixedRng);
  const r2 = bot.decide(probe, fixedRng);
  if (r1 !== r2) issues.push('Non-deterministic output detected on identical probe state.');
  if (r1 !== null && r1 !== undefined && (!Number.isInteger(r1))) {
    issues.push(`Returned non-integer bid (${String(r1)}); must return integer or null.`);
  }
  return { ok: issues.length === 0, issues, sampleBid: r1 };
}

export function registerCustomBot(botList, newBot) {
  const check = validateBotModule(newBot);
  if (!check.ok) return { ok: false, issues: check.issues, bots: botList };
  const filtered = botList.filter((b) => b.id !== newBot.id);
  return { ok: true, issues: [], bots: [...filtered, newBot] };
}

export function generateBotCodePreview(config) {
  const {
    name = 'Custom Scout v1',
    minMarginPerUnit = 2.2,
    baseCeilingFraction = 0.68,
    endgameOrders = 6,
  } = config;
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-bot';
  return `// Deterministic BotArena ES module (zero external deps)
export const ${id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())} = {
  id: '${id}',
  name: '${name}',
  version: '1.0',
  decide(state, rng) {
    if (state.remainingCapacity < state.orderSize) return null;
    const minBid = state.orderCost + 1;
    if (minBid > state.priceCeiling) return null;
    const ordersLeft = state.totalOrders - state.orderIndex;
    const yieldPerUnit = (state.priceCeiling - state.orderCost) / state.orderSize;
    if (ordersLeft > ${endgameOrders} && yieldPerUnit < ${minMarginPerUnit}) return null;
    const slack = state.priceCeiling - minBid;
    const bid = Math.round(minBid + slack * ${baseCeilingFraction}) - (state.seat === 'B' ? 1 : 0);
    return Math.max(minBid, Math.min(state.priceCeiling, bid));
  },
};`;
}
