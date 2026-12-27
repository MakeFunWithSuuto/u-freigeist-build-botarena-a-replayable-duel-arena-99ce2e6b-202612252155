# BotArena — Replayable Sealed-Bid Bot Duel Arena

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/MakeFunWithSuuto/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-202612252155/rank.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/MakeFunWithSuuto/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-202612252155/reward.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** is a zero-network, static browser application for running, replaying, ranking, and version-comparing autonomous bot strategies in sealed-bid delivery order duels. Built with plain ES modules under `game/` (no build step, no external dependencies, no network requests).

## How to Open the App

Start the bundled static server (Node 22, standard library only) and open desktop Chrome:

```bash
node serve.ts
# Open http://localhost:8080
```

You can also serve `game/` with any static HTTP server (e.g., `python3 -m http.server -d game 8080`).

To build the make.fun submission output locally:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Sealed-Bid Delivery Order Rules

- **30 delivery orders per leg**: each order requires `1..5` capacity units and has an integer price ceiling of `8..28` points.
- **24 starting capacity units per bot** at the beginning of each leg.
- **Cost**: `3 * orderSize` points. A valid bid must be a whole integer strictly greater than cost (`bid > 3 * size`), at most the price ceiling (`bid <= ceiling`), and supported by remaining capacity (`remainingCapacity >= size`). Otherwise a bot may pass (`null`).
- **Resolution**: the lowest valid bid wins. Equal valid bids are broken by fixed **Seat A priority**. Orders with no valid bid go to nobody.
- **Scoring**: the winner spends `orderSize` capacity and earns `winningBid - 3 * orderSize`.
- **Two-leg seat swap**: the exact same 30 orders are played twice with Seat A and Seat B swapped and both bots reset to 24 capacity units. Highest combined 2-leg total wins (equal totals draw).

## Built-In Deterministic Bots (6 Strategies)

1. **Taktik v2** (`Adaptive+`, v2.0): tracks clearing bids, uses dynamic shadow pricing, and undercuts when in Seat B.
2. **Kestrel** (`Sniper`, v1.0): protects capacity for compact high-yield parcels (1–2u) and harvests late-leg ceilings.
3. **Taktik v1** (`Adaptive`, v1.0): adapts bid markup and yield floor to remaining capacity and orders left.
4. **Marge** (`Margin`, v1.0): skips low-yield orders and bids 74% of margin ceiling for high profit per unit.
5. **Zufall-fix** (`Seeded RNG`, v1.0): deterministic seeded PRNG strategy (18% pass, uniform valid bid otherwise).
6. **Sprint** (`Volume`, v1.0): bids near cost (+1 to +2) to capture maximum order volume early.

## Source Architecture

- `game/src/engine.js`: deterministic sealed-bid rules, seeded PRNG, 2-leg runner, hash computation, and `verifyDeterministicReplay`.
- `game/src/duel-log-json.js`: `exportDuelLogJson`, `verifyDuelLogIntegrity`, and `importDuelLogJson` (`botarena/duel-log/v1`).
- `game/src/bot-interface.js`: visible state schema, `createBotStrategy`, `validateBotModule`, `registerCustomBot`, and live code preview.
- `game/src/bots.js`: 6 built-in deterministic bot strategies (`BUILTIN_BOTS`).
- `game/src/leaderboard.js`: full round-robin engine (`C(n,2)` pairs × seed suite, both seat orders) and H2H matrix.
- `game/src/compare.js`: version X vs version Y evaluator across 3 shared opponents & identical seeds with opponent-bid context.

## Screens

1. **Arena (Live Duel)**: select Bot 1, Bot 2, and a seed; watch or step order-by-order with play/pause/step controls, sealed bids, valid bid window scale, remaining capacity gauges, cumulative 2-leg SVG chart, and live order tape.
2. **Replay**: reopen any duel deterministically from its seed (or an imported JSON log), scrub all 60 orders across both legs, inspect full rule-validation anatomy for why each order was won or lost, and verify the duel-log hash.
3. **Leaderboard**: full round-robin across all built-in and registered bots (both seat orders per duel) with wins, draws, losses, league points (`3` per win, `1` per draw), average score, capacity utilization, and clickable head-to-head matrix.
4. **Version Comparison**: evaluate Bot Version X vs Bot Version Y against the same three opponents on identical seeds, with net score delta, per-opponent breakdown, and a clickable list of every order where the outcome changed.
5. **Developer & JSON**: documents the bot interface, provides a safe (no-`eval`) parametric custom bot builder that registers straight into Arena/Leaderboard/Compare, and supports full `botarena/duel-log/v1` JSON export and hash-verified import.

## Bot Interface

A bot is a deterministic object with a `decide(state, rng)` function:

```js
export const myBot = {
  id: 'my-bot-v1',
  name: 'My Bot v1',
  version: '1.0',
  tag: 'Custom',
  decide(state, rng) {
    // state: { orderIndex, orderNumber, totalOrders, orderSize, priceCeiling,
    //          unitCost, orderCost, remainingCapacity, seat, seatPriority,
    //          leg, myScore, opponentScore, seed, history }
    // Return an integer bid (orderCost < bid <= priceCeiling) or null to pass.
    if (state.remainingCapacity < state.orderSize) return null;
    const minBid = state.orderCost + 1;
    if (minBid > state.priceCeiling) return null;
    const margin = state.priceCeiling - state.orderCost;
    return Math.min(state.priceCeiling, state.orderCost + Math.max(1, Math.round(margin * 0.65)));
  },
};
```

## How to Add a Bot

1. **In source**: add your deterministic strategy function in `game/src/bots.js` using `createBotStrategy(...)` from `game/src/bot-interface.js` and append it to `BUILTIN_BOTS`.
2. **In the browser**: open tab **5. Developer & JSON**, tune parameters in **Register Parametric Bot**, and click **Register Bot to Arena & League** to test it immediately in Live Duel, Round-Robin Leaderboard, and Version Comparison.

## License

MIT License — see [LICENSE](./LICENSE).
