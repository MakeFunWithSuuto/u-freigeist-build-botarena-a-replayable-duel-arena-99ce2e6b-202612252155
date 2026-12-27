// BotArena Duel Log JSON Export, Hash Verification, and Safe Import (schema: botarena/duel-log/v1).

import { DUEL_RULES, computeDuelLogHash } from './engine.js';

export function exportDuelLogJson(duelLog) {
  return JSON.stringify(duelLog, null, 2);
}

export function verifyDuelLogIntegrity(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Duel log must be a JSON object.' };
  }
  if (parsed.schema !== 'botarena/duel-log/v1') {
    return { ok: false, error: 'Unsupported schema (expected botarena/duel-log/v1).' };
  }
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== DUEL_RULES.ordersPerLeg) {
    return { ok: false, error: `Expected exactly ${DUEL_RULES.ordersPerLeg} orders per leg.` };
  }
  if (!Array.isArray(parsed.steps) || parsed.steps.length !== DUEL_RULES.ordersPerLeg * DUEL_RULES.legs) {
    return { ok: false, error: `Expected ${DUEL_RULES.ordersPerLeg * DUEL_RULES.legs} steps across 2 swapped legs.` };
  }
  const recomputedHash = computeDuelLogHash(parsed);
  if (parsed.hash && parsed.hash !== recomputedHash) {
    return {
      ok: false,
      error: `Hash mismatch: file claims ${parsed.hash}, engine recomputed ${recomputedHash}.`,
    };
  }
  return { ok: true, hash: recomputedHash, hashVerified: true };
}

export function importDuelLogJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, error: `Invalid JSON syntax: ${err.message}` };
  }
  const check = verifyDuelLogIntegrity(parsed);
  if (!check.ok) return check;
  return {
    ok: true,
    duelLog: { ...parsed, hash: check.hash },
    hashVerified: true,
  };
}
