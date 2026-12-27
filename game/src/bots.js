// Built-in deterministic reference bots for BotArena sealed-bid delivery duels.

import { DUEL_RULES } from './engine.js';
import { createBotStrategy } from './bot-interface.js';

export function sprintBot(state) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;
  const slack = state.priceCeiling - minBid;
  // Volume-first: bid aggressively near cost, slightly higher when ceiling leaves wide room.
  const bump = slack >= 10 ? 2 : slack >= 5 ? 1 : 0;
  return Math.min(state.priceCeiling, minBid + bump);
}

export function margeBot(state) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;
  const maxProfit = state.priceCeiling - state.orderCost;
  const profitPerUnit = maxProfit / state.orderSize;
  const ordersLeft = state.totalOrders - state.orderIndex;
  // Margin-first: skip low-yield deliveries unless late in the leg with spare capacity.
  if (profitPerUnit < 2.4 && ordersLeft > 6) return null;
  const targetProfit = Math.max(1, Math.round(maxProfit * 0.74));
  const bid = state.orderCost + targetProfit;
  return Math.max(minBid, Math.min(state.priceCeiling, bid));
}

export function taktikBot(state) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;
  const ordersLeft = state.totalOrders - state.orderIndex;
  const maxProfit = state.priceCeiling - state.orderCost;
  const yieldPerUnit = maxProfit / state.orderSize;
  const capPressure = state.remainingCapacity / Math.max(1, ordersLeft * 2.2);

  // Version 1: fixed shadow-price floor with linear scarcity markup.
  const requiredYield = capPressure < 0.35 ? 2.8 : capPressure < 0.7 ? 1.8 : 0.8;
  if (yieldPerUnit < requiredYield && ordersLeft > 4) return null;

  const markupShare = capPressure < 0.4 ? 0.58 : capPressure < 0.85 ? 0.44 : 0.24;
  const bid = state.orderCost + Math.max(1, Math.round(maxProfit * markupShare));
  return Math.max(minBid, Math.min(state.priceCeiling, bid));
}

export function zufallFixBot(state, rng) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;
  // Deterministic seeded pass probability (18%) and uniform integer bid in valid range.
  if (rng() < 0.18) return null;
  const span = state.priceCeiling - minBid + 1;
  return minBid + Math.floor(rng() * span);
}

export function kestrelBot(state) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;

  const ordersLeft = state.totalOrders - state.orderIndex;
  const maxProfit = state.priceCeiling - state.orderCost;
  const yieldPerUnit = maxProfit / state.orderSize;

  // Endgame Sniper: estimate rival capacity from public leg history, protect capacity for
  // high-yield small parcels (1-2u), and harvest full ceiling once rival runs dry.
  const oppSeat = state.seat === 'A' ? 'B' : 'A';
  let oppSpent = 0;
  for (const h of state.history) {
    if (h.winnerSeat === oppSeat) oppSpent += h.orderSize;
  }
  const oppCapEst = DUEL_RULES.startCapacity - oppSpent;

  if (oppCapEst < state.orderSize) {
    if (yieldPerUnit < 2.5 && ordersLeft > state.remainingCapacity) return null;
    return state.priceCeiling;
  }

  // Strongly prefer compact parcels early; relax in final 7 orders.
  const sizePenalty = state.orderSize >= 4 ? 1.4 : state.orderSize === 3 ? 0.5 : 0;
  const floor = ordersLeft <= 7 ? 1.2 : 3.2 + sizePenalty;
  if (yieldPerUnit < floor && ordersLeft > 4) return null;

  const share = ordersLeft <= 7 ? 0.54 : state.orderSize <= 2 ? 0.66 : 0.78;
  let bid = state.orderCost + Math.max(1, Math.round(maxProfit * share));
  if (state.seat === 'B' && bid > minBid) bid -= 1;
  return Math.max(minBid, Math.min(state.priceCeiling, bid));
}

export function taktikV2Bot(state) {
  if (state.remainingCapacity < state.orderSize) return null;
  const minBid = state.orderCost + 1;
  if (minBid > state.priceCeiling) return null;

  const ordersLeft = state.totalOrders - state.orderIndex;
  const maxProfit = state.priceCeiling - state.orderCost;
  const yieldPerUnit = maxProfit / state.orderSize;

  // Infer opponent remaining capacity from public leg history (sealed bids stay hidden).
  const oppSeat = state.seat === 'A' ? 'B' : 'A';
  let oppSpent = 0;
  let oppWinMarginSum = 0;
  let oppWins = 0;
  for (const h of state.history) {
    if (h.winnerSeat === oppSeat) {
      oppSpent += h.orderSize;
      oppWins += 1;
      const c = h.orderSize * DUEL_RULES.unitCost;
      const span = Math.max(1, h.priceCeiling - c);
      oppWinMarginSum += (h.winningBid - c) / span;
    }
  }
  const oppCapEst = DUEL_RULES.startCapacity - oppSpent;

  // If opponent cannot afford this order, bid the exact price ceiling to capture 100% margin.
  if (oppCapEst < state.orderSize) {
    const reserveFloor = ordersLeft > state.remainingCapacity ? 3.2 : 1.0;
    if (yieldPerUnit < reserveFloor && ordersLeft > 4) return null;
    return state.priceCeiling;
  }

  // Reserve capacity for high yield-per-unit orders early; relax gradually as leg winds down.
  const scarcityRatio = Math.min(1, ordersLeft / Math.max(1, state.remainingCapacity * 0.9));
  const minYield = 1.4 + 3.4 * scarcityRatio;
  if (yieldPerUnit < minYield && ordersLeft > 5) return null;

  // Adapt markup: if opponent bids aggressively low, let them burn capacity and bid high margin;
  // if opponent bids high margin (like Marge), undercut their typical clearing ratio by a slim step.
  const oppAvgRatio = oppWins >= 2 ? oppWinMarginSum / oppWins : 0.72;
  let targetShare;
  if (oppAvgRatio < 0.42) {
    targetShare = 0.86;
  } else {
    targetShare = Math.max(0.54, Math.min(0.84, oppAvgRatio - 0.08));
  }
  if (ordersLeft <= 4) {
    targetShare = Math.min(targetShare, 0.58);
  }

  let bid = state.orderCost + Math.max(1, Math.round(maxProfit * targetShare));
  if (state.seat === 'B' && bid > minBid && oppAvgRatio >= 0.42) {
    bid -= 1; // Break ties in our favor when Seat A holds fixed priority.
  }
  return Math.max(minBid, Math.min(state.priceCeiling, bid));
}

export const BUILTIN_BOTS = Object.freeze([
  createBotStrategy({
    id: 'sprint',
    name: 'Sprint',
    version: '1.0',
    tag: 'Volume',
    color: '#0284C7',
    summary: 'Bids near cost (+1 to +2) to capture maximum order volume early.',
    decide: sprintBot,
  }),
  createBotStrategy({
    id: 'marge',
    name: 'Marge',
    version: '1.0',
    tag: 'Margin',
    color: '#D97706',
    summary: 'Skips low-yield orders and bids 74% of margin ceiling for high profit per unit.',
    decide: margeBot,
  }),
  createBotStrategy({
    id: 'taktik',
    name: 'Taktik v1',
    version: '1.0',
    tag: 'Adaptive',
    color: '#0052CC',
    summary: 'Adapts bid markup and yield floor to remaining capacity and orders left.',
    decide: taktikBot,
  }),
  createBotStrategy({
    id: 'zufall-fix',
    name: 'Zufall-fix',
    version: '1.0',
    tag: 'Seeded RNG',
    color: '#64748B',
    summary: 'Deterministic seeded PRNG strategy: 18% pass, uniform valid bid otherwise.',
    decide: zufallFixBot,
  }),
  createBotStrategy({
    id: 'kestrel',
    name: 'Kestrel',
    version: '1.0',
    tag: 'Sniper',
    color: '#A855F7',
    summary: 'Protects capacity for compact high-yield parcels (1–2u) and harvests late-leg ceilings.',
    decide: kestrelBot,
  }),
  createBotStrategy({
    id: 'taktik-v2',
    name: 'Taktik v2',
    version: '2.0',
    tag: 'Adaptive+',
    color: '#34D399',
    summary: 'Tracks clearing bids, uses dynamic shadow pricing, and undercuts when in Seat B.',
    decide: taktikV2Bot,
  }),
]);
