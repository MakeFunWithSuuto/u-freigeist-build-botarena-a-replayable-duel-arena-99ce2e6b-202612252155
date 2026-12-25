// BotArena application controller: state wiring, playback timer, URL shot routing, and JSON I/O.

import { runDuel, exportDuelLogJson, importDuelLogJson } from './engine.js';
import { createParametricBot, registerCustomBot } from './bot-interface.js';
import { BUILTIN_BOTS } from './bots.js';
import { runRoundRobinLeaderboard, DEFAULT_LEAGUE_SEEDS } from './leaderboard.js';
import { compareBotVersions, DEFAULT_COMPARE_SEEDS } from './compare.js';
import {
  renderArenaScreen,
  renderReplayScreen,
  renderLeaderboardScreen,
  renderCompareScreen,
  renderDeveloperScreen,
} from './ui.js';

const LEAGUE_PRESETS = {
  standard: DEFAULT_LEAGUE_SEEDS,
  single: ['ARENA-2026'],
  extended: ['LEAGUE-101', 'LEAGUE-202', 'LEAGUE-303', 'LEAGUE-404', 'LEAGUE-505'],
};

const COMPARE_SEEDS = ['CMP-401', 'LEAGUE-202', 'LEAGUE-303'];

function createInitialState() {
  const bots = [...BUILTIN_BOTS];
  const findBot = (id) => bots.find((b) => b.id === id) || bots[0];
  const initialDuel = runDuel(findBot('taktik-v2'), findBot('marge'), 'ARENA-2026');
  const compareBotsX = findBot('taktik');
  const compareBotsY = findBot('taktik-v2');
  const opponents = [findBot('sprint'), findBot('marge'), findBot('zufall-fix')];

  return {
    screen: 'arena',
    bots,
    arena: {
      bot1Id: 'taktik-v2',
      bot2Id: 'marge',
      seed: 'ARENA-2026',
      duel: initialDuel,
      stepIndex: 12,
      playing: false,
    },
    replay: {
      duel: initialDuel,
      stepIndex: 23,
    },
    leagueSeedPreset: 'standard',
    leaderboard: runRoundRobinLeaderboard(bots, LEAGUE_PRESETS.standard),
    compare: {
      botXId: compareBotsX.id,
      botYId: compareBotsY.id,
      filter: 'all',
      result: compareBotVersions(compareBotsX, compareBotsY, opponents, COMPARE_SEEDS),
    },
    developer: {
      draft: {
        name: 'Custom Scout v1',
        minMarginPerUnit: 2.2,
        baseCeilingFraction: 0.68,
        endgameOrders: 6,
      },
      jsonText: exportDuelLogJson(initialDuel),
      notice: '',
      noticeOk: true,
    },
  };
}

export function initBotArena() {
  const state = createInitialState();
  let playTimer = null;

  const root = document.getElementById('screen-root');
  const tabs = [...document.querySelectorAll('.nav-tab')];

  const getBot = (id) => state.bots.find((b) => b.id === id) || state.bots[0];

  const stopPlayback = () => {
    if (playTimer !== null) {
      window.clearInterval(playTimer);
      playTimer = null;
    }
    state.arena.playing = false;
  };

  const render = () => {
    for (const tab of tabs) {
      tab.classList.toggle('active', tab.dataset.screen === state.screen);
    }
    if (state.screen === 'arena') root.innerHTML = renderArenaScreen(state);
    else if (state.screen === 'replay') root.innerHTML = renderReplayScreen(state);
    else if (state.screen === 'leaderboard') root.innerHTML = renderLeaderboardScreen(state);
    else if (state.screen === 'compare') root.innerHTML = renderCompareScreen(state);
    else root.innerHTML = renderDeveloperScreen(state);
  };

  const navigateScreen = (screenName) => {
    stopPlayback();
    state.screen = screenName;
    render();
  };

  const recomputeLeaderboard = () => {
    const seeds = LEAGUE_PRESETS[state.leagueSeedPreset] || DEFAULT_LEAGUE_SEEDS;
    state.leaderboard = runRoundRobinLeaderboard(state.bots, seeds);
  };

  const recomputeCompare = () => {
    const botX = getBot(state.compare.botXId);
    const botY = getBot(state.compare.botYId);
    const opponents = state.bots.filter((b) => b.id !== botX.id && b.id !== botY.id).slice(0, 3);
    state.compare.result = compareBotVersions(botX, botY, opponents, COMPARE_SEEDS);
  };

  const triggerDownload = (filename, content) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  for (const tab of tabs) {
    tab.addEventListener('click', () => navigateScreen(tab.dataset.screen));
  }

  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'arena-run') {
      stopPlayback();
      const b1 = document.getElementById('arena-bot1').value;
      const b2 = document.getElementById('arena-bot2').value;
      const seed = document.getElementById('arena-seed').value.trim() || 'ARENA-2026';
      state.arena.bot1Id = b1;
      state.arena.bot2Id = b2;
      state.arena.seed = seed;
      state.arena.duel = runDuel(getBot(b1), getBot(b2), seed);
      state.arena.stepIndex = 0;
      render();
    } else if (action === 'arena-reset') {
      stopPlayback();
      state.arena.stepIndex = 0;
      render();
    } else if (action === 'arena-prev') {
      stopPlayback();
      state.arena.stepIndex = Math.max(0, state.arena.stepIndex - 1);
      render();
    } else if (action === 'arena-next') {
      stopPlayback();
      state.arena.stepIndex = Math.min(state.arena.duel.steps.length - 1, state.arena.stepIndex + 1);
      render();
    } else if (action === 'arena-leg2') {
      stopPlayback();
      state.arena.stepIndex = 30;
      render();
    } else if (action === 'arena-jump') {
      stopPlayback();
      state.arena.stepIndex = Number(target.dataset.step) || 0;
      render();
    } else if (action === 'arena-play') {
      if (state.arena.playing) {
        stopPlayback();
        render();
      } else {
        if (state.arena.stepIndex >= state.arena.duel.steps.length - 1) state.arena.stepIndex = 0;
        state.arena.playing = true;
        render();
        playTimer = window.setInterval(() => {
          if (state.arena.stepIndex < state.arena.duel.steps.length - 1) {
            state.arena.stepIndex += 1;
            render();
          } else {
            stopPlayback();
            render();
          }
        }, 420);
      }
    } else if (action === 'open-in-replay') {
      state.replay.duel = state.arena.duel;
      state.replay.stepIndex = state.arena.stepIndex;
      navigateScreen('replay');
    } else if (action === 'replay-load') {
      const b1 = document.getElementById('replay-bot1').value;
      const b2 = document.getElementById('replay-bot2').value;
      const seed = document.getElementById('replay-seed').value.trim() || 'ARENA-2026';
      state.replay.duel = runDuel(getBot(b1), getBot(b2), seed);
      state.replay.stepIndex = 0;
      render();
    } else if (action === 'replay-prev') {
      state.replay.stepIndex = Math.max(0, state.replay.stepIndex - 1);
      render();
    } else if (action === 'replay-next') {
      state.replay.stepIndex = Math.min(state.replay.duel.steps.length - 1, state.replay.stepIndex + 1);
      render();
    } else if (action === 'replay-jump') {
      state.replay.stepIndex = Number(target.dataset.step) || 0;
      render();
    } else if (action === 'replay-next-tie') {
      const steps = state.replay.duel.steps;
      const found = steps.findIndex(
        (s, idx) => idx > state.replay.stepIndex && (s.reasonCode === 'TIE_SEAT_PRIORITY' || s.reasonCode === 'INFEASIBLE_ORDER'),
      );
      if (found >= 0) state.replay.stepIndex = found;
      else {
        const first = steps.findIndex((s) => s.reasonCode === 'TIE_SEAT_PRIORITY' || s.reasonCode === 'INFEASIBLE_ORDER');
        if (first >= 0) state.replay.stepIndex = first;
      }
      render();
    } else if (action === 'export-replay-json') {
      const json = exportDuelLogJson(state.replay.duel);
      state.developer.jsonText = json;
      state.developer.notice = `Exported deterministic duel log (${state.replay.duel.seed} / ${state.replay.duel.hash}).`;
      state.developer.noticeOk = true;
      triggerDownload(`botarena-${state.replay.duel.seed}-${state.replay.duel.hash}.json`, json);
      navigateScreen('developer');
    } else if (action === 'goto-developer') {
      state.developer.jsonText = exportDuelLogJson(state.replay.duel);
      navigateScreen('developer');
    } else if (action === 'league-preset') {
      state.leagueSeedPreset = target.dataset.preset;
      recomputeLeaderboard();
      render();
    } else if (action === 'open-matrix-replay') {
      const b1 = target.dataset.bot1;
      const b2 = target.dataset.bot2;
      const seed = target.dataset.seed;
      state.replay.duel = runDuel(getBot(b1), getBot(b2), seed);
      state.replay.stepIndex = 0;
      navigateScreen('replay');
    } else if (action === 'compare-run') {
      state.compare.botXId = document.getElementById('cmp-bot-x').value;
      state.compare.botYId = document.getElementById('cmp-bot-y').value;
      recomputeCompare();
      render();
    } else if (action === 'compare-filter') {
      state.compare.filter = target.dataset.filter;
      render();
    } else if (action === 'open-compare-replay') {
      const b1 = target.dataset.bot1;
      const b2 = target.dataset.bot2;
      const seed = target.dataset.seed;
      const stepIdx = Number(target.dataset.step) || 0;
      state.replay.duel = runDuel(getBot(b1), getBot(b2), seed);
      state.replay.stepIndex = stepIdx;
      navigateScreen('replay');
    } else if (action === 'dev-register-bot') {
      const name = (document.getElementById('dev-bot-name').value || 'Custom Bot').trim();
      const minMarginPerUnit = Number(document.getElementById('dev-min-margin').value) || 2.0;
      const baseCeilingFraction = Number(document.getElementById('dev-base-share').value) || 0.65;
      const endgameOrders = Number(document.getElementById('dev-endgame').value) || 6;
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-bot';
      state.developer.draft = { name, minMarginPerUnit, baseCeilingFraction, endgameOrders };

      const bot = createParametricBot({ id, name, minMarginPerUnit, baseCeilingFraction, endgameOrders });
      const res = registerCustomBot(state.bots, bot);
      if (res.ok) {
        state.bots = res.bots;
        recomputeLeaderboard();
        recomputeCompare();
        state.developer.notice = `Registered deterministic bot "${name}" (${id}). Now available in Arena, Leaderboard, and Compare.`;
        state.developer.noticeOk = true;
      } else {
        state.developer.notice = `Validation failed: ${res.issues.join(' ')}`;
        state.developer.noticeOk = false;
      }
      render();
    } else if (action === 'dev-export-json') {
      state.developer.jsonText = exportDuelLogJson(state.replay.duel);
      state.developer.notice = `Loaded active duel log JSON (${state.replay.duel.hash}).`;
      state.developer.noticeOk = true;
      render();
    } else if (action === 'dev-download-json') {
      const json = exportDuelLogJson(state.replay.duel);
      state.developer.jsonText = json;
      triggerDownload(`botarena-${state.replay.duel.seed}-${state.replay.duel.hash}.json`, json);
      state.developer.notice = `Downloaded botarena-${state.replay.duel.seed}-${state.replay.duel.hash}.json.`;
      state.developer.noticeOk = true;
      render();
    } else if (action === 'dev-import-json') {
      const raw = document.getElementById('dev-json-text').value;
      state.developer.jsonText = raw;
      const res = importDuelLogJson(raw);
      if (res.ok) {
        state.replay.duel = res.duelLog;
        state.replay.stepIndex = 0;
        state.developer.notice = `Verified JSON log (${res.duelLog.seed} · Hash ${res.duelLog.hash}). Opening Replay.`;
        state.developer.noticeOk = true;
        navigateScreen('replay');
      } else {
        state.developer.notice = `Import rejected: ${res.error}`;
        state.developer.noticeOk = false;
        render();
      }
    }
  });

  applyShotParams(state, getBot, recomputeLeaderboard, recomputeCompare);
  render();
}

export function applyShotParams(state, getBot, recomputeLeaderboard, recomputeCompare) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = params.get('seed');
  if (seed) {
    state.arena.seed = seed;
    state.arena.duel = runDuel(getBot(state.arena.bot1Id), getBot(state.arena.bot2Id), seed);
    state.replay.duel = state.arena.duel;
  }
  const stepParam = params.get('step');
  if (stepParam !== null && Number.isInteger(Number(stepParam))) {
    const idx = Math.max(0, Math.min(59, Number(stepParam)));
    state.arena.stepIndex = idx;
    state.replay.stepIndex = idx;
  }
  if (shot === 'arena') {
    state.screen = 'arena';
  } else if (shot === 'replay') {
    state.screen = 'replay';
    if (stepParam === null) {
      const tieIdx = state.replay.duel.steps.findIndex((s) => s.reasonCode === 'TIE_SEAT_PRIORITY');
      state.replay.stepIndex = tieIdx >= 0 ? tieIdx : 23;
    }
  } else if (shot === 'leaderboard') {
    state.screen = 'leaderboard';
    recomputeLeaderboard();
  } else if (shot === 'compare') {
    state.screen = 'compare';
    recomputeCompare();
  } else if (shot === 'developer') {
    state.screen = 'developer';
  }
}

initBotArena();
