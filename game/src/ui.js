// Screen renderers for BotArena: Live Duel Arena, Replay, Leaderboard, Version Comparison, and Developer Workbench.

import { DUEL_RULES, formatRejectReason } from './engine.js';
import { BOT_STATE_FIELDS, generateBotCodePreview } from './bot-interface.js';
import { buildHeadToHeadMatrix } from './leaderboard.js';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatBidCell(bid, valid, reason) {
  if (valid) return `<span class="mono" style="font-weight:900;color:#ffffff">${bid}</span>`;
  if (reason === 'PASS') return '<span class="badge badge-neutral">PASS</span>';
  return `<span class="badge badge-loss" title="${esc(formatRejectReason(reason))}">${bid ?? '—'}</span>`;
}

function renderCapacityRack(capAfter, spentNow, botSlot) {
  const remClass = botSlot === 'bot1' ? 'rem-bot1' : 'rem-bot2';
  const groups = [];
  for (let g = 0; g < 4; g += 1) {
    const cells = [];
    for (let k = 0; k < 6; k += 1) {
      const idx = g * 6 + k;
      let cls = 'cap-cell';
      if (idx < capAfter) cls += ` ${remClass}`;
      else if (idx < capAfter + spentNow) cls += ' spent-now';
      cells.push(`<span class="${cls}"></span>`);
    }
    groups.push(`<div class="cap-group">${cells.join('')}</div>`);
  }
  return `
    <div class="cap-rack-wrap">
      <div class="cap-meta">
        <span>Capacity Rack (24u)</span>
        <span><strong style="color:#ffffff">${capAfter}</strong> / 24 u${spentNow > 0 ? ` <span style="color:var(--gold)">(−${spentNow}u)</span>` : ''}</span>
      </div>
      <div class="cap-rack" aria-label="Remaining capacity ${capAfter} of 24 units">${groups.join('')}</div>
    </div>
  `;
}

function renderDispatchStageSvg(step, seatAColor, seatBColor) {
  const w = 228;
  const h = 172;
  const cargoCount = step.orderSize;
  const boxW = 24;
  const gap = 5;
  const totalW = cargoCount * boxW + (cargoCount - 1) * gap;
  const startX = (w - totalW) / 2;

  let crates = '';
  for (let i = 0; i < cargoCount; i += 1) {
    const x = startX + i * (boxW + gap);
    crates += `
      <rect x="${x.toFixed(1)}" y="45" width="${boxW}" height="21" rx="3" fill="#1e293b" stroke="#fbbf24" stroke-width="1.6"/>
      <line x1="${(x + 4).toFixed(1)}" y1="52" x2="${(x + boxW - 4).toFixed(1)}" y2="52" stroke="#fbbf24" stroke-opacity="0.5" stroke-width="1.2"/>
      <text x="${(x + boxW / 2).toFixed(1)}" y="62" text-anchor="middle" font-size="9" font-family="monospace" font-weight="800" fill="#fde68a">1u</text>
    `;
  }

  const bidAText = step.bidAValid ? `${step.bidA}` : 'PASS';
  const bidBText = step.bidBValid ? `${step.bidB}` : 'PASS';
  const winA = step.winnerSeat === 'A';
  const winB = step.winnerSeat === 'B';
  const winColor = winA ? seatAColor : winB ? seatBColor : '#64748b';

  // Clean non-overlapping vertical award connector strictly below the winning card (y=117..133)
  const connector = winA
    ? `<line x1="54" y1="117" x2="54" y2="128" stroke="${seatAColor}" stroke-width="2.5"/><polygon points="48,125 60,125 54,132" fill="${seatAColor}"/>`
    : winB
      ? `<line x1="174" y1="117" x2="174" y2="128" stroke="${seatBColor}" stroke-width="2.5"/><polygon points="168,125 180,125 174,132" fill="${seatBColor}"/>`
      : '';

  const outcomeBanner = winA
    ? `★ SEAT A WINS +${step.profit} PTS`
    : winB
      ? `★ SEAT B WINS +${step.profit} PTS`
      : step.reasonCode === 'INFEASIBLE_ORDER'
        ? 'INFEASIBLE (COST ≥ CEIL)'
        : 'UNASSIGNED (NO VALID BID)';

  const bannerFill = winA ? (seatAColor === '#38bdf8' ? '#0c4a6e' : '#7c2d12')
    : winB ? (seatBColor === '#38bdf8' ? '#0c4a6e' : '#7c2d12')
      : '#1e293b';
  const bannerText = winA || winB ? '#ffffff' : '#cbd5e1';

  return `
    <div class="dispatch-svg-wrap">
      <svg class="dispatch-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Sealed-bid dispatch auction stage for Leg ${step.leg} Order ${step.orderNumber}">
        <rect x="0" y="0" width="${w}" height="${h}" fill="#080d14"/>
        <rect x="6" y="6" width="${w - 12}" height="23" rx="4" fill="#131c2a" stroke="#263449"/>
        <text x="${w / 2}" y="21" text-anchor="middle" font-family="monospace" font-size="12" font-weight="900" fill="#fbbf24">LEG ${step.leg}/2 · ORDER #${String(step.orderNumber).padStart(2, '0')} (${step.orderSize}u)</text>

        <text x="${w / 2}" y="40" text-anchor="middle" font-family="monospace" font-size="9.5" font-weight="700" fill="#8b9bb4">CARGO MANIFEST · COST ${step.orderCost} · CEIL ${step.priceCeiling}</text>
        ${crates}

        <!-- Machined sealed-bid reveal cards (zero border/text overlap) -->
        <rect x="10" y="74" width="88" height="42" rx="4" fill="${winA ? 'rgba(255,255,255,0.06)' : '#111927'}" stroke="${winA ? seatAColor : '#334155'}" stroke-width="${winA ? 2.2 : 1.2}"/>
        <rect x="11" y="75" width="86" height="14" rx="3" fill="${winA ? 'rgba(255,255,255,0.08)' : '#172234'}"/>
        <text x="54" y="85" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="900" fill="${seatAColor}">SEAT A BID</text>
        <text x="54" y="109" text-anchor="middle" font-family="monospace" font-size="18" font-weight="900" fill="#ffffff">${bidAText}</text>

        <rect x="130" y="74" width="88" height="42" rx="4" fill="${winB ? 'rgba(255,255,255,0.06)' : '#111927'}" stroke="${winB ? seatBColor : '#334155'}" stroke-width="${winB ? 2.2 : 1.2}"/>
        <rect x="131" y="75" width="86" height="14" rx="3" fill="${winB ? 'rgba(255,255,255,0.08)' : '#172234'}"/>
        <text x="174" y="85" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="900" fill="${seatBColor}">SEAT B BID</text>
        <text x="174" y="109" text-anchor="middle" font-family="monospace" font-size="18" font-weight="900" fill="#ffffff">${bidBText}</text>

        <text x="${w / 2}" y="101" text-anchor="middle" font-family="monospace" font-size="11" font-weight="900" fill="#64748b">VS</text>
        ${connector}

        <rect x="10" y="134" width="${w - 20}" height="29" rx="4" fill="${bannerFill}" stroke="${winColor}" stroke-width="1.8"/>
        <text x="${w / 2}" y="153" text-anchor="middle" font-family="monospace" font-size="12" font-weight="900" fill="${bannerText}">${outcomeBanner}</text>
      </svg>
    </div>
  `;
}

function renderScoreChartSvg(duel, currentStepIndex) {
  const w = 740;
  const h = 152;
  const padL = 40;
  const padR = 14;
  const padT = 18;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxScore = Math.max(40, duel.totals.bot1Total, duel.totals.bot2Total);

  const steps = duel.steps;
  const xFor = (idx) => padL + ((idx + 1) / steps.length) * plotW;
  const yFor = (val) => padT + plotH - (val / maxScore) * plotH;

  const upto = Math.max(0, Math.min(steps.length - 1, currentStepIndex));
  let pts1 = `${padL},${yFor(0)}`;
  let pts2 = `${padL},${yFor(0)}`;
  for (let i = 0; i <= upto; i += 1) {
    const s = steps[i];
    pts1 += ` ${xFor(i).toFixed(1)},${yFor(s.bot1RunningTotal).toFixed(1)}`;
    pts2 += ` ${xFor(i).toFixed(1)},${yFor(s.bot2RunningTotal).toFixed(1)}`;
  }

  let ghost1 = `${padL},${yFor(0)}`;
  let ghost2 = `${padL},${yFor(0)}`;
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    ghost1 += ` ${xFor(i).toFixed(1)},${yFor(s.bot1RunningTotal).toFixed(1)}`;
    ghost2 += ` ${xFor(i).toFixed(1)},${yFor(s.bot2RunningTotal).toFixed(1)}`;
  }

  const swapX = xFor(29);
  const curStep = steps[upto];
  const curX = xFor(upto);
  const area1 = `${pts1} ${curX.toFixed(1)},${(padT + plotH).toFixed(1)} ${padL},${(padT + plotH).toFixed(1)}`;

  return `
    <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Cumulative 2-leg duel score across Leg 1 and Leg 2 seat swap">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#0a1019" stroke="#263449"/>
      <line x1="${padL}" y1="${padT + plotH * 0.5}" x2="${padL + plotW}" y2="${padT + plotH * 0.5}" stroke="#1d283a" stroke-width="1"/>
      <rect x="${swapX}" y="${padT}" width="${padL + plotW - swapX}" height="${plotH}" fill="rgba(56,189,248,0.04)"/>
      <line x1="${swapX}" y1="${padT}" x2="${swapX}" y2="${padT + plotH}" stroke="#fbbf24" stroke-dasharray="4 3" stroke-width="1.6"/>
      <text x="${padL + 8}" y="${padT + 13}" font-size="11" font-family="monospace" font-weight="800" fill="#94a3b8">LEG 1 (Seat A: ${esc(duel.bot1.name)})</text>
      <text x="${swapX + 8}" y="${padT + 13}" font-size="11" font-family="monospace" font-weight="800" fill="#fbbf24">LEG 2 · SEATS SWAPPED · 24u RESET</text>
      <polygon points="${area1}" fill="rgba(56,189,248,0.11)"/>
      <polyline points="${ghost1}" fill="none" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="1.6" stroke-dasharray="4 3"/>
      <polyline points="${ghost2}" fill="none" stroke="#fb923c" stroke-opacity="0.35" stroke-width="1.6" stroke-dasharray="4 3"/>
      <polyline points="${pts1}" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <polyline points="${pts2}" fill="none" stroke="#fb923c" stroke-width="3"/>
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + plotH}" stroke="#f8fafc" stroke-width="1.5"/>
      <circle cx="${curX}" cy="${yFor(curStep.bot1RunningTotal)}" r="4.5" fill="#38bdf8" stroke="#0b1018" stroke-width="1.5"/>
      <circle cx="${curX}" cy="${yFor(curStep.bot2RunningTotal)}" r="4.5" fill="#fb923c" stroke="#0b1018" stroke-width="1.5"/>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#94a3b8">${maxScore}</text>
      <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#94a3b8">0</text>
      <text x="${padL}" y="${h - 5}" font-size="10.5" font-family="monospace" fill="#94a3b8">L1 #01</text>
      <text x="${swapX}" y="${h - 5}" text-anchor="middle" font-size="10.5" font-family="monospace" font-weight="700" fill="#fbbf24">L1 #30 / SWAP</text>
      <text x="${padL + plotW}" y="${h - 5}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#94a3b8">L2 #30</text>
    </svg>
  `;
}

function renderOrderScale(step, seatABotSlot, seatBBotSlot) {
  const maxAxis = DUEL_RULES.maxCeiling;
  const costPct = (step.orderCost / maxAxis) * 100;
  const validLeftPct = Math.min(100, ((step.orderCost + 1) / maxAxis) * 100);
  const ceilPct = (step.priceCeiling / maxAxis) * 100;
  const validWidthPct = Math.max(0, ceilPct - validLeftPct);

  const pinA = step.bidAValid
    ? `<span class="bid-pin pin-${seatABotSlot} pin-top" style="left:${((step.bidA / maxAxis) * 100).toFixed(1)}%">A:${step.bidA}</span>`
    : '';
  const pinB = step.bidBValid
    ? `<span class="bid-pin pin-${seatBBotSlot} pin-bot" style="left:${((step.bidB / maxAxis) * 100).toFixed(1)}%">B:${step.bidB}</span>`
    : '';

  const winCls = step.winnerSeat === 'A' ? `won-${seatABotSlot}` : step.winnerSeat === 'B' ? `won-${seatBBotSlot}` : 'none';

  return `
    <div class="scale-box">
      <div class="scale-header">
        <span>Valid Sealed-Bid Window: <strong class="mono" style="color:var(--win)">${step.feasible ? `${step.orderCost + 1}..${step.priceCeiling} pts` : 'INFEASIBLE (cost ≥ ceiling)'}</strong></span>
        <span class="mono" style="color:var(--muted)">Cost = 3 × ${step.orderSize}u = ${step.orderCost} · Ceiling = ${step.priceCeiling}</span>
      </div>
      <div class="scale-bar">
        <div class="scale-cost-zone" style="width:${costPct.toFixed(1)}%"></div>
        ${step.feasible ? `<div class="scale-valid-zone" style="left:${validLeftPct.toFixed(1)}%;width:${validWidthPct.toFixed(1)}%"></div>` : ''}
        ${pinA}
        ${pinB}
      </div>
      <div class="reason-callout ${winCls}">
        ${esc(step.explanation)}
      </div>
    </div>
  `;
}

export function renderArenaScreen(state) {
  const { bots, arena } = state;
  const duel = arena.duel;
  const step = duel.steps[arena.stepIndex];
  const isLeg1 = step.leg === 1;
  const seatABot = isLeg1 ? duel.bot1 : duel.bot2;
  const seatBBot = isLeg1 ? duel.bot2 : duel.bot1;
  const seatASlot = isLeg1 ? 'bot1' : 'bot2';
  const seatBSlot = isLeg1 ? 'bot2' : 'bot1';
  const seatAColor = seatASlot === 'bot1' ? '#38bdf8' : '#fb923c';
  const seatBColor = seatBSlot === 'bot1' ? '#38bdf8' : '#fb923c';
  const seatATotal = isLeg1 ? step.bot1RunningTotal : step.bot2RunningTotal;
  const seatBTotal = isLeg1 ? step.bot2RunningTotal : step.bot1RunningTotal;
  const seatALeg1 = isLeg1 ? step.scoreAAfter : duel.totals.bot2Leg1;
  const seatBLeg1 = isLeg1 ? step.scoreBAfter : duel.totals.bot1Leg1;
  const seatASpentNow = step.winnerSeat === 'A' ? step.orderSize : 0;
  const seatBSpentNow = step.winnerSeat === 'B' ? step.orderSize : 0;

  const botOptions = (selectedId) => bots.map(
    (b) => `<option value="${esc(b.id)}" ${b.id === selectedId ? 'selected' : ''}>${esc(b.name)}</option>`,
  ).join('');

  const visibleStart = Math.max(0, Math.min(duel.steps.length - 15, arena.stepIndex - 6));
  const visibleEnd = Math.min(duel.steps.length, visibleStart + 15);
  const remainingInDuel = duel.steps.length - 1 - arena.stepIndex;
  const logRows = duel.steps.slice(visibleStart, visibleEnd).map((s) => {
    const isCur = s.stepIndex === arena.stepIndex;
    const isFuture = s.stepIndex > arena.stepIndex;
    const winnerIsBot1 = s.winnerBotId === duel.bot1.id;
    const winBadgeCls = winnerIsBot1 ? 'badge-a' : 'badge-b';
    let winTag = '<span class="badge badge-neutral">NONE</span>';
    if (s.reasonCode === 'INFEASIBLE_ORDER') winTag = '<span class="badge badge-loss">INFEAS</span>';
    else if (s.reasonCode === 'TIE_SEAT_PRIORITY') winTag = `<span class="badge ${winBadgeCls}" style="border-color:var(--gold)">TIE A +${s.profit}</span>`;
    else if (s.winnerSeat === 'A') winTag = `<span class="badge ${winBadgeCls}">A +${s.profit}</span>`;
    else if (s.winnerSeat === 'B') winTag = `<span class="badge ${winBadgeCls}">B +${s.profit}</span>`;
    const rowHtml = `
      <tr class="clickable-row ${isCur ? 'active-row' : ''} ${isFuture ? 'future-row' : ''}" data-action="arena-jump" data-step="${s.stepIndex}">
        <td class="mono">L${s.leg}#${String(s.orderNumber).padStart(2, '0')}</td>
        <td class="mono">${s.orderSize}u / ${s.priceCeiling}</td>
        <td>${formatBidCell(s.bidA, s.bidAValid, s.bidAReason)}</td>
        <td>${formatBidCell(s.bidB, s.bidBValid, s.bidBReason)}</td>
        <td>${winTag}</td>
        <td class="num">${s.capAAfter}/${s.capBAfter}</td>
      </tr>
    `;
    if (isCur && remainingInDuel > 0) {
      return `${rowHtml}<tr class="tape-divider-row"><td colspan="6">▼ UPCOMING (${remainingInDuel} LEFT · DASHED PREVIEW) ▼</td></tr>`;
    }
    return rowHtml;
  }).join('');

  return `
    <section class="det-banner" aria-label="Duel determinism identity">
      <div class="det-group">
        <span class="det-label">SEED</span>
        <span class="det-value">${esc(duel.seed)}</span>
      </div>
      <div class="det-group">
        <span class="det-label">LOG HASH</span>
        <span class="det-value hash-val">${esc(duel.hash)}</span>
      </div>
      <div class="det-group">
        <span class="det-label">LEG ${step.leg}/2</span>
        <span class="det-value step-val">ORD ${String(step.orderNumber).padStart(2, '0')}/30</span>
      </div>
    </section>

    <section class="controls-bar">
      <div class="control-group">
        <label class="field">Bot 1
          <select id="arena-bot1" class="arena-select">${botOptions(arena.bot1Id)}</select>
        </label>
        <label class="field">Bot 2
          <select id="arena-bot2" class="arena-select">${botOptions(arena.bot2Id)}</select>
        </label>
        <label class="field">Seed
          <input id="arena-seed" type="text" value="${esc(arena.seed)}" size="10">
        </label>
        <button class="btn btn-primary" data-action="arena-run" type="button">Run Duel</button>
      </div>

      <div class="control-group">
        <button class="btn btn-sm" data-action="arena-reset" type="button" title="Jump to start">|◀ Start</button>
        <button class="btn btn-sm" data-action="arena-prev" type="button">◀ Back</button>
        <button class="btn btn-sm btn-accent" data-action="arena-play" type="button">${arena.playing ? '|| Pause' : '▶ Play'}</button>
        <button class="btn btn-sm" data-action="arena-next" type="button">Next ▶</button>
        <button class="btn btn-sm" data-action="arena-leg2" type="button">Leg 2</button>
        <button class="btn btn-sm" data-action="open-in-replay" type="button">Replay</button>
      </div>
    </section>

    <div class="arena-grid">
      <div class="arena-left">
        <div class="arena-stage-panel">
          <div class="bots-head-to-head">
            <div class="bot-bay ${seatASlot} ${step.winnerSeat === 'A' ? 'winner-glow' : ''}">
              <div class="bot-bay-top">
                <span class="badge badge-gold">★ SEAT A (TIE)</span>
                <span class="badge ${seatASlot === 'bot1' ? 'badge-a' : 'badge-b'}">${seatASlot === 'bot1' ? 'BOT 1' : 'BOT 2'} · ${esc(seatABot.tag)}</span>
              </div>
              <div class="bot-name">${esc(seatABot.name)}</div>
              <div class="bot-score-row">
                <div>
                  <div class="bot-big-score" style="color:${seatAColor}">${seatATotal}</div>
                  <div class="bot-leg-split">${isLeg1 ? `Leg 1: ${step.scoreAAfter} pts` : `L1 ${seatALeg1} + L2 ${step.scoreAAfter} = ${seatATotal}`}</div>
                </div>
                <div class="bot-bid-box">
                  <div class="bot-bid-k">SEALED BID</div>
                  <div class="bot-bid-num">${step.bidAValid ? `${step.bidA} pt` : esc(step.bidAReason)}</div>
                  <div class="mono" style="font-size:11px;font-weight:800;color:${step.winnerSeat === 'A' ? 'var(--win)' : 'var(--muted)'}">
                    ${step.winnerSeat === 'A' ? `WON +${step.profit} pts` : 'No award'}
                  </div>
                </div>
              </div>
              ${renderCapacityRack(step.capAAfter, seatASpentNow, seatASlot)}
            </div>

            ${renderDispatchStageSvg(step, seatAColor, seatBColor)}

            <div class="bot-bay ${seatBSlot} ${step.winnerSeat === 'B' ? 'winner-glow' : ''}">
              <div class="bot-bay-top">
                <span class="badge badge-neutral">SEAT B</span>
                <span class="badge ${seatBSlot === 'bot1' ? 'badge-a' : 'badge-b'}">${seatBSlot === 'bot1' ? 'BOT 1' : 'BOT 2'} · ${esc(seatBBot.tag)}</span>
              </div>
              <div class="bot-name">${esc(seatBBot.name)}</div>
              <div class="bot-score-row">
                <div>
                  <div class="bot-big-score" style="color:${seatBColor}">${seatBTotal}</div>
                  <div class="bot-leg-split">${isLeg1 ? `Leg 1: ${step.scoreBAfter} pts` : `L1 ${seatBLeg1} + L2 ${step.scoreBAfter} = ${seatBTotal}`}</div>
                </div>
                <div class="bot-bid-box">
                  <div class="bot-bid-k">SEALED BID</div>
                  <div class="bot-bid-num">${step.bidBValid ? `${step.bidB} pt` : esc(step.bidBReason)}</div>
                  <div class="mono" style="font-size:11px;font-weight:800;color:${step.winnerSeat === 'B' ? 'var(--win)' : 'var(--muted)'}">
                    ${step.winnerSeat === 'B' ? `WON +${step.profit} pts` : 'No award'}
                  </div>
                </div>
              </div>
              ${renderCapacityRack(step.capBAfter, seatBSpentNow, seatBSlot)}
            </div>
          </div>

          ${renderOrderScale(step, seatASlot, seatBSlot)}
        </div>

        <div class="panel">
          <div class="panel-head" style="margin-bottom:5px;padding-bottom:4px">
            <h2 class="panel-title">Cumulative 2-Leg Score Trajectory</h2>
            <div class="chart-legend-row">
              <span style="color:var(--seat-a);font-weight:800">━ ${esc(duel.bot1.name)} (${duel.totals.bot1Total})</span>
              <span style="color:var(--seat-b);font-weight:800">━ ${esc(duel.bot2.name)} (${duel.totals.bot2Total})</span>
              <span style="color:var(--muted)">Solid: Played · Dashed: Remaining</span>
            </div>
          </div>
          ${renderScoreChartSvg(duel, arena.stepIndex)}
          <div class="rules-footnote">
            <strong style="color:var(--gold)">Rules:</strong> 30 ord (1–5u, ceil 8–28) · 24u/leg · 3×size &lt; bid ≤ ceil · Low wins (Tie→A) · 2 swap legs · High total (equal=draw)
          </div>
        </div>
      </div>

      <div class="panel" style="display:flex;flex-direction:column;min-height:0">
        <div class="panel-head">
          <h2 class="panel-title">Live Order Tape (Step ${arena.stepIndex + 1}/60)</h2>
          <span class="mono" style="font-size:10.5px;color:var(--ink-soft)">A: <strong style="color:${seatAColor}">${esc(seatABot.name)}</strong> · B: <strong style="color:${seatBColor}">${esc(seatBBot.name)}</strong></span>
        </div>
        <div class="table-scroll" style="flex:1">
          <table class="data-table tape-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Size/Ceil</th>
                <th>Bid A</th>
                <th>Bid B</th>
                <th>Result</th>
                <th class="num">Cap A/B</th>
              </tr>
            </thead>
            <tbody>${logRows}</tbody>
          </table>
        </div>
        <div class="mono" style="margin-top:6px;font-size:10.5px;color:var(--muted);display:flex;justify-content:space-between">
          <span><span style="color:var(--gold)">■</span> gold pips = spent this order</span>
          <span>Click any row to step</span>
        </div>
      </div>
    </div>
  `;
}

export function renderReplayScreen(state) {
  const { bots, replay } = state;
  const duel = replay.duel;
  const step = duel.steps[replay.stepIndex];
  const isLeg1 = step.leg === 1;
  const seatAName = isLeg1 ? duel.bot1.name : duel.bot2.name;
  const seatBName = isLeg1 ? duel.bot2.name : duel.bot1.name;
  const seatASlot = isLeg1 ? 'bot1' : 'bot2';
  const seatBSlot = isLeg1 ? 'bot2' : 'bot1';
  const counterpartIdx = isLeg1 ? replay.stepIndex + 30 : replay.stepIndex - 30;
  const peerStep = duel.steps[counterpartIdx];

  const botOptions = (selectedId) => bots.map(
    (b) => `<option value="${esc(b.id)}" ${b.id === selectedId ? 'selected' : ''}>${esc(b.name)}</option>`,
  ).join('');

  const renderLegStrip = (legNum) => {
    const start = (legNum - 1) * 30;
    return duel.steps.slice(start, start + 30).map((s) => {
      const botCls = s.winnerBotId === duel.bot1.id ? 'won-bot1' : s.winnerBotId === duel.bot2.id ? 'won-bot2' : '';
      const cls = [
        'tl-cell',
        botCls,
        s.stepIndex === replay.stepIndex ? 'current' : '',
      ].join(' ');
      return `<button class="${cls}" data-action="replay-jump" data-step="${s.stepIndex}" type="button" title="Leg ${s.leg} Order #${s.orderNumber}: ${esc(s.explanation)}">${s.orderNumber}</button>`;
    }).join('');
  };

  const renderChecks = (bid, valid, reason, capBefore) => {
    const hasCap = capBefore >= step.orderSize;
    const isInt = bid !== null && Number.isInteger(bid);
    const aboveCost = isInt && bid > step.orderCost;
    const withinCeil = isInt && bid <= step.priceCeiling;
    if (reason === 'PASS') {
      return `
        <ul class="check-list">
          <li class="${hasCap ? 'check-ok' : 'check-fail'}">${hasCap ? '✓' : '✗'} Capacity ${capBefore}u ≥ ${step.orderSize}u</li>
          <li class="check-fail">• Returned PASS (null)</li>
          <li class="check-fail">• Not eligible to win</li>
        </ul>
      `;
    }
    return `
      <ul class="check-list">
        <li class="${hasCap ? 'check-ok' : 'check-fail'}">${hasCap ? '✓' : '✗'} Capacity: ${capBefore}u ≥ ${step.orderSize}u</li>
        <li class="${aboveCost ? 'check-ok' : 'check-fail'}">${aboveCost ? '✓' : '✗'} Bid ${bid} &gt; Cost ${step.orderCost} (3×${step.orderSize})</li>
        <li class="${withinCeil ? 'check-ok' : 'check-fail'}">${withinCeil ? '✓' : '✗'} Bid ${bid} ≤ Ceiling ${step.priceCeiling}</li>
        <li class="${valid ? 'check-ok' : 'check-fail'}">${valid ? '✓ VALID SEALED BID' : `✗ ${esc(reason)}`}</li>
      </ul>
    `;
  };

  let verdictHeadline = 'NO VALID BID — UNASSIGNED';
  if (step.reasonCode === 'TIE_SEAT_PRIORITY') {
    verdictHeadline = `TIE ${step.bidA} = ${step.bidB} → SEAT A WINS +${step.profit}`;
  } else if (step.winnerSeat === 'A') {
    verdictHeadline = `SEAT A WINS +${step.profit} (BID ${step.bidA} − COST ${step.orderCost})`;
  } else if (step.winnerSeat === 'B') {
    verdictHeadline = `SEAT B WINS +${step.profit} (BID ${step.bidB} − COST ${step.orderCost})`;
  }

  const fmtLegOutcome = (s) => {
    if (!s.winnerSeat) return `Unassigned (${s.reasonCode})`;
    const wName = s.winnerBotId === duel.bot1.id ? duel.bot1.name : duel.bot2.name;
    return `A:${s.bidA ?? 'P'} vs B:${s.bidB ?? 'P'} → ${wName} +${s.profit} (${s.reasonCode === 'TIE_SEAT_PRIORITY' ? 'Tie→A' : 'Lower'})`;
  };

  const leg1Step = isLeg1 ? step : peerStep;
  const leg2Step = isLeg1 ? peerStep : step;
  const jsonPreview = `{"schema":"botarena/duel-log/v1","seed":"${duel.seed}","hash":"${duel.hash}","scores":[${duel.totals.bot1Total},${duel.totals.bot2Total}]}`;

  const l1b1 = duel.legs[0].ordersWonA;
  const l1b2 = duel.legs[0].ordersWonB;
  const l2b1 = duel.legs[1].ordersWonB;
  const l2b2 = duel.legs[1].ordersWonA;

  return `
    <section class="det-banner det-banner-xl" aria-label="Replay determinism header">
      <div class="det-group">
        <span class="det-label">SEED</span>
        <span class="det-value">${esc(duel.seed)}</span>
      </div>
      <div class="det-group">
        <span class="det-label">HASH</span>
        <span class="det-value hash-val">${esc(duel.hash)}</span>
      </div>
      <div class="det-group">
        <span class="det-label">STEP</span>
        <span class="det-value step-val">L${step.leg} #${String(step.orderNumber).padStart(2, '0')}</span>
      </div>
    </section>

    <section class="controls-bar">
      <div class="control-group">
        <label class="field">Bot 1 <select id="replay-bot1">${botOptions(duel.bot1.id)}</select></label>
        <label class="field">Bot 2 <select id="replay-bot2">${botOptions(duel.bot2.id)}</select></label>
        <label class="field">Seed <input id="replay-seed" type="text" value="${esc(duel.seed)}" size="11"></label>
        <button class="btn btn-primary" data-action="replay-load" type="button">Load Replay</button>
      </div>
      <div class="control-group">
        <button class="btn" data-action="replay-prev" type="button">◀ Prev Order</button>
        <button class="btn btn-accent" data-action="replay-next" type="button">Next Order ▶</button>
        <button class="btn" data-action="replay-next-tie" type="button">Next Tie / Edge</button>
      </div>
    </section>

    <div class="panel">
      <div class="panel-head" style="margin-bottom:5px;padding-bottom:4px">
        <h2 class="panel-title">60-Order Deterministic Timeline (Colored by Winning Bot)</h2>
        <span class="mono" style="font-size:12px;font-weight:800">
          <span style="color:var(--seat-a)">■ ${esc(duel.bot1.name)}: ${duel.totals.bot1OrdersWon}w (${l1b1}+${l2b1})</span>
          &nbsp;·&nbsp;
          <span style="color:var(--seat-b)">■ ${esc(duel.bot2.name)}: ${duel.totals.bot2OrdersWon}w (${l1b2}+${l2b2})</span>
          &nbsp;·&nbsp;
          <span style="color:var(--muted)">■ Unassigned: ${duel.totals.unassignedOrders}</span>
        </span>
      </div>
      <div style="display:grid;gap:5px">
        <div style="display:grid;grid-template-columns:82px 1fr;align-items:center;gap:6px">
          <span class="mono" style="font-size:11px;font-weight:900;color:var(--ink-soft)">LEG 1 <span style="color:var(--seat-a)">${l1b1}</span>-<span style="color:var(--seat-b)">${l1b2}</span></span>
          <div class="timeline-strip">${renderLegStrip(1)}</div>
        </div>
        <div style="display:grid;grid-template-columns:82px 1fr;align-items:center;gap:6px">
          <span class="mono" style="font-size:11px;font-weight:900;color:var(--gold)">LEG 2 <span style="color:var(--seat-a)">${l2b1}</span>-<span style="color:var(--seat-b)">${l2b2}</span></span>
          <div class="timeline-strip">${renderLegStrip(2)}</div>
        </div>
      </div>
    </div>

    <div class="replay-grid">
      <div class="panel">
        <div class="verdict-hero">
          <span class="verdict-hero-text">${esc(verdictHeadline)}</span>
          <span class="badge ${step.reasonCode === 'TIE_SEAT_PRIORITY' ? 'badge-gold' : 'badge-win'}">${esc(step.reasonCode)}</span>
        </div>
        ${renderOrderScale(step, seatASlot, seatBSlot)}
        <div class="anatomy-cards">
          <div class="bot-bay ${seatASlot} ${step.winnerSeat === 'A' ? 'winner-glow' : 'muted-loser'}">
            <div class="bot-bay-top">
              <strong style="font-size:15px">${esc(seatAName)}</strong>
              ${step.winnerSeat === 'A'
                ? `<span class="badge badge-win">★ WINNER +${step.profit}</span>`
                : `<span class="badge badge-neutral">${step.reasonCode === 'TIE_SEAT_PRIORITY' ? 'TIED · LOST PRIORITY' : 'NO AWARD'}</span>`}
            </div>
            <div class="mono" style="font-size:11px;color:var(--gold)">★ Seat A (Tie Priority) · Bid ${step.bidA ?? 'PASS'}</div>
            ${renderChecks(step.bidA, step.bidAValid, step.bidAReason, step.capABefore)}
            <div class="mono" style="font-size:11.5px;color:var(--ink-soft)">Cap: ${step.capABefore} → <strong>${step.capAAfter}u</strong> · Leg ${step.leg}: <strong>${step.scoreAAfter}</strong></div>
          </div>
          <div class="bot-bay ${seatBSlot} ${step.winnerSeat === 'B' ? 'winner-glow' : 'muted-loser'}">
            <div class="bot-bay-top">
              <strong style="font-size:15px">${esc(seatBName)}</strong>
              ${step.winnerSeat === 'B'
                ? `<span class="badge badge-win">★ WINNER +${step.profit}</span>`
                : `<span class="badge badge-neutral">${step.reasonCode === 'TIE_SEAT_PRIORITY' ? 'TIED · SEAT A PRIORITY' : 'NO AWARD'}</span>`}
            </div>
            <div class="mono" style="font-size:11px;color:var(--muted)">Seat B · Bid ${step.bidB ?? 'PASS'}</div>
            ${renderChecks(step.bidB, step.bidBValid, step.bidBReason, step.capBBefore)}
            <div class="mono" style="font-size:11.5px;color:var(--ink-soft)">Cap: ${step.capBBefore} → <strong>${step.capBAfter}u</strong> · Leg ${step.leg}: <strong>${step.scoreBAfter}</strong></div>
          </div>
        </div>
      </div>

      <div class="panel" style="display:flex;flex-direction:column;justify-content:space-between">
        <div>
          <div class="panel-head">
            <h2 class="panel-title">2-Leg Seat-Swap Audit</h2>
            <span class="badge badge-win">✓ Re-Run Matched</span>
          </div>
          <table class="data-table tape-table">
            <thead>
              <tr><th>Bot</th><th class="num">Leg 1</th><th class="num">Leg 2</th><th class="num">Total</th><th class="num">Won</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong style="font-size:14px;color:var(--seat-a)">■ ${esc(duel.bot1.name)}</strong></td>
                <td class="num">${duel.totals.bot1Leg1}</td>
                <td class="num">${duel.totals.bot1Leg2}</td>
                <td class="num" style="font-weight:900;font-size:18px;color:var(--seat-a)">${duel.totals.bot1Total}</td>
                <td class="num">${duel.totals.bot1OrdersWon}</td>
              </tr>
              <tr>
                <td><strong style="font-size:14px;color:var(--seat-b)">■ ${esc(duel.bot2.name)}</strong></td>
                <td class="num">${duel.totals.bot2Leg1}</td>
                <td class="num">${duel.totals.bot2Leg2}</td>
                <td class="num" style="font-weight:900;font-size:18px;color:var(--seat-b)">${duel.totals.bot2Total}</td>
                <td class="num">${duel.totals.bot2OrdersWon}</td>
              </tr>
            </tbody>
          </table>

          <div class="swap-proof-box">
            <strong style="color:var(--gold)">Order #${step.orderNumber} Across Swapped Legs (${step.orderSize}u · cost ${step.orderCost} · max ${step.priceCeiling}):</strong><br>
            L1: ${esc(fmtLegOutcome(leg1Step))}<br>
            L2: ${esc(fmtLegOutcome(leg2Step))}
          </div>

          <div class="replay-api-snippet">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
              <strong style="font-size:12px;color:var(--ink)">Developer Bot Interface (ES Module)</strong>
              <span class="badge badge-a">bot-interface.js · Custom Registry</span>
            </div>
            <pre class="code-block">// decide(state, rng) =&gt; integer | null; rng() in [0,1)
// state: { orderSize, priceCeiling, orderCost, remainingCapacity,
//   orderNumber, totalOrders, seat, leg, history:[{winnerSeat,winningBid}] }
export function decide(state, rng) {
  if (state.remainingCapacity &lt; state.orderSize) return null;
  return Math.min(state.priceCeiling, state.orderCost + 2);
}</pre>
          </div>
        </div>

        <div class="verify-box">
          <div class="verify-box-title">${replay.verified ? '✓ HASH MATCH VERIFIED' : '✗ HASH MISMATCH'}</div>
          <div class="mono" style="font-size:11.5px;color:var(--ink)">Seed <strong>${esc(duel.seed)}</strong> → <strong>${esc(duel.hash)}</strong></div>
        </div>
      </div>
    </div>

    <section class="dev-dock" aria-label="Developer Custom Registry and JSON Log Export Import">
      <div style="min-width:0;overflow:hidden">
        <div class="dev-dock-sig" style="font-size:17px">DEV WORKBENCH: <span style="color:var(--seat-a)">${bots.length} Bots + Safe Registry (No eval)</span> · <span style="color:var(--win)">duel-log/v1 ✓</span></div>
        <div class="dev-dock-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><strong style="color:var(--win)">JSON LOG:</strong> ${esc(jsonPreview)}</div>
      </div>
      <div class="control-group" style="flex-shrink:0">
        <button class="btn btn-lg btn-accent" data-action="export-replay-json" type="button">EXPORT JSON LOG</button>
        <button class="btn btn-lg btn-primary" data-action="goto-developer" type="button">IMPORT JSON / BOT API</button>
      </div>
    </section>
  `;
}

export function renderLeaderboardScreen(state) {
  const { leaderboard, leagueSeedPreset } = state;
  const top = leaderboard.standings[0];
  const runnerUp = leaderboard.standings[1];
  const matrixRows = buildHeadToHeadMatrix(leaderboard);

  const standingsRows = leaderboard.standings.map((s) => {
    const rankCls = s.rank <= 3 ? `rank-${s.rank}` : '';
    const capPct = Math.round(s.capUtilization * 100);
    return `
      <tr>
        <td><span class="rank-pill ${rankCls}">${s.rank}</span></td>
        <td>
          <div style="font-weight:900;font-size:16.5px;color:#ffffff">${esc(s.bot.name)}</div>
          <div style="font-size:11.5px;color:var(--muted)">${esc(s.bot.tag)} · v${esc(s.bot.version)}</div>
        </td>
        <td class="num">${s.played}</td>
        <td class="num" style="font-weight:800;font-size:15px"><span style="color:var(--win)">${s.wins}</span>-${s.draws}-<span style="color:var(--loss)">${s.losses}</span></td>
        <td class="num pts-cell">${s.leaguePoints}</td>
        <td class="num" style="font-weight:900;font-size:16px">${s.avgScore.toFixed(1)}</td>
        <td class="num">${s.avgOrdersWon.toFixed(1)}</td>
        <td class="num">${capPct}%</td>
      </tr>
    `;
  }).join('');

  const shortLabel = (name) => name.replace('Zufall-fix', 'Zufall').replace('Taktik ', 'Tak ');
  const matrixHead = leaderboard.standings.map((s) => `<th>${esc(shortLabel(s.bot.name))}</th>`).join('');
  const matrixBody = matrixRows.map((row) => {
    const cells = row.cells.map((c) => {
      if (c.self) return '<td class="matrix-cell-self">—</td>';
      const cls = c.wins > c.losses ? 'matrix-cell-win' : c.wins < c.losses ? 'matrix-cell-loss' : 'matrix-cell-draw';
      const sign = c.scoreDiff >= 0 ? '+' : '';
      return `<td class="${cls}" data-action="open-matrix-replay" data-bot1="${esc(row.rowBot.id)}" data-bot2="${esc(c.colBot.id)}" data-seed="${esc(c.seed)}" title="Open Replay (${esc(c.seed)})"><span class="matrix-record">${c.wins}-${c.draws}-${c.losses}</span><span class="matrix-diff">${sign}${c.scoreDiff}</span></td>`;
    }).join('');
    return `<tr><th style="text-align:left;padding-left:8px">${esc(shortLabel(row.rowBot.name))}</th>${cells}</tr>`;
  }).join('');

  return `
    <section class="kpi-hero">
      <div class="kpi-tile kpi-blue">
        <span class="kpi-k">#1 LEAGUE LEADER</span>
        <span class="kpi-v">${esc(top.bot.name)}</span>
        <span class="kpi-sub">${top.wins}W-${top.draws}D-${top.losses}L · ${top.leaguePoints} pts</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">TOP AVG SCORE</span>
        <span class="kpi-v">${top.avgScore.toFixed(1)}</span>
        <span class="kpi-sub">#2 ${esc(runnerUp.bot.name)}: ${runnerUp.avgScore.toFixed(1)}</span>
      </div>
      <div class="kpi-tile kpi-gold">
        <span class="kpi-k">ROUND-ROBIN</span>
        <span class="kpi-v">${leaderboard.totalDuels} DUELS</span>
        <span class="kpi-sub">${leaderboard.pairCount} pairs × ${leaderboard.seeds.length} seeds · ${leaderboard.totalLegs} legs</span>
      </div>
      <div class="kpi-tile kpi-green">
        <span class="kpi-k">LEAGUE POINTS</span>
        <span class="kpi-v">3 / 1 / 0</span>
        <span class="kpi-sub">Win 3 · Draw 1 · Loss 0</span>
      </div>
    </section>

    <section class="controls-bar">
      <div class="control-group">
        <strong style="font-size:12.5px">Seed Suite:</strong>
        <button class="btn ${leagueSeedPreset === 'standard' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="standard" type="button">3 Seeds (LEAGUE-101..303)</button>
        <button class="btn ${leagueSeedPreset === 'single' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="single" type="button">1 Seed (ARENA-2026)</button>
        <button class="btn ${leagueSeedPreset === 'extended' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="extended" type="button">5 Seeds Stress Suite</button>
      </div>
      <span class="mono" style="font-size:12px;color:var(--ink-soft)">${leaderboard.botCount} bots · C(${leaderboard.botCount},2)=${leaderboard.pairCount} pairs × ${leaderboard.seeds.length} seeds · Both seat orders</span>
    </section>

    <div class="leaderboard-grid">
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Standings — ${leaderboard.botCount} Deterministic Bots</h2>
          <span class="mono" style="font-size:11px;color:var(--ink-soft)">Order: Pts → Avg Score → Wins</span>
        </div>
        <table class="data-table standings-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Bot Strategy</th>
              <th class="num">Duels</th>
              <th class="num">W-D-L</th>
              <th class="num">Pts</th>
              <th class="num">Avg Score</th>
              <th class="num">Won</th>
              <th class="num">Cap</th>
            </tr>
          </thead>
          <tbody>${standingsRows}</tbody>
        </table>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Head-to-Head Matrix (W-D-L &amp; Net Margin)</h2>
          <span class="mono" style="font-size:11.5px;color:var(--seat-a)">Click cell → Replay</span>
        </div>
        <table class="matrix-table">
          <thead>
            <tr><th>Bot</th>${matrixHead}</tr>
          </thead>
          <tbody>${matrixBody}</tbody>
        </table>
        <div style="margin-top:8px;font-size:11.5px;color:var(--muted)">
          Every duel executes all 30 orders twice with Seat A / Seat B swapped and 24u capacity reset. Click any matchup cell to inspect its deterministic Replay.
        </div>
      </div>
    </div>

    <section class="strategy-strip" aria-label="Built-in deterministic bot strategies">
      ${leaderboard.standings.slice(0, 6).map((s) => `
        <div class="strategy-card">
          <div class="strategy-card-top">
            <strong style="font-size:12.5px;color:#ffffff">${esc(s.bot.name)}</strong>
            <span class="badge badge-neutral">${esc(s.bot.tag)}</span>
          </div>
          <div style="font-size:11px;color:var(--ink-soft);line-height:1.35">${esc(s.bot.summary)}</div>
        </div>
      `).join('')}
    </section>
  `;
}

export function renderCompareScreen(state) {
  const { bots, compare } = state;
  const res = compare.result;
  const botOptions = (selectedId) => bots.map(
    (b) => `<option value="${esc(b.id)}" ${b.id === selectedId ? 'selected' : ''}>${esc(b.name)} (v${esc(b.version)})</option>`,
  ).join('');

  const signDelta = res.deltaScore >= 0 ? `+${res.deltaScore}` : `${res.deltaScore}`;
  const sharedMaxScore = Math.max(1, ...res.byOpponent.flatMap((o) => [o.scoreX, o.scoreY]));
  const fmtSigned = (v) => (v >= 0 ? `+${v}` : `${v}`);
  const oppCards = res.byOpponent.map((o) => {
    const dSign = fmtSigned(o.deltaScore);
    return `
      <div class="opp-card">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <strong style="font-size:16px">vs ${esc(o.opponent.name)}</strong>
          <span class="opp-delta ${o.deltaScore >= 0 ? 'delta-pos' : 'delta-neg'}">${dSign}</span>
        </div>
        <div class="bar-pair">
          <div class="bar-row">
            <span style="color:var(--seat-a)">${esc(res.botX.name)}</span>
            <div class="bar-track"><div class="bar-x" style="width:${((o.scoreX / sharedMaxScore) * 100).toFixed(1)}%"></div></div>
            <span class="num">${o.scoreX}</span>
          </div>
          <div class="bar-row">
            <span style="color:var(--win)">${esc(res.botY.name)}</span>
            <div class="bar-track"><div class="bar-y" style="width:${((o.scoreY / sharedMaxScore) * 100).toFixed(1)}%"></div></div>
            <span class="num">${o.scoreY}</span>
          </div>
        </div>
        <div class="mono" style="font-size:11px;color:var(--ink-soft);margin-top:6px;display:flex;justify-content:space-between">
          <span>W-D-L: ${o.winsX}-${o.drawsX}-${o.lossesX} → <strong>${o.winsY}-${o.drawsY}-${o.lossesY}</strong></span>
          <span>Net: ${fmtSigned(o.marginX)} → <strong style="color:${o.marginY >= 0 ? 'var(--win)' : 'var(--loss)'}">${fmtSigned(o.marginY)}</strong></span>
        </div>
      </div>
    `;
  }).join('');

  const filtered = res.changedOrders.filter((row) => {
    if (compare.filter === 'gain') return row.deltaProfit > 0;
    if (compare.filter === 'loss') return row.deltaProfit < 0;
    if (compare.filter === 'neutral') return row.deltaProfit === 0;
    return true;
  });

  let displayedRows = filtered.slice(0, 9);
  if (compare.filter === 'all' && res.gainCount > 0 && res.regressionCount > 0) {
    const topGains = res.changedOrders.filter((r) => r.deltaProfit > 0).slice(0, 5);
    const topLosses = res.changedOrders.filter((r) => r.deltaProfit < 0).slice(0, 4);
    displayedRows = [...topGains, ...topLosses];
  }

  const fmtOpp = (bx, by) => {
    const sx = bx ?? 'PASS';
    const sy = by ?? 'PASS';
    return sx === sy ? `${sx}` : `${sx} → ${sy}`;
  };

  const fmtOutcome = (bid, won, profit, winnerSeat) => {
    const b = bid ?? 'PASS';
    if (won) return `${b} (WIN +${profit})`;
    return winnerSeat === null ? `${b} (NONE)` : `${b} (LOST)`;
  };

  const changedRows = displayedRows.map((r) => {
    const dCls = r.deltaProfit > 0 ? 'badge-win' : r.deltaProfit < 0 ? 'badge-loss' : 'badge-neutral';
    const dText = r.deltaProfit > 0 ? `+${r.deltaProfit}` : `${r.deltaProfit}`;
    return `
      <tr class="clickable-row" data-action="open-compare-replay" data-bot1="${esc(res.botY.id)}" data-bot2="${esc(r.opponentId)}" data-seed="${esc(r.seed)}" data-step="${r.stepIndex}">
        <td class="mono">${esc(r.seed)}</td>
        <td class="mono" style="color:var(--gold);font-weight:800">L${r.leg}#${String(r.orderNumber).padStart(2, '0')}</td>
        <td><strong>${esc(r.opponentName)}</strong></td>
        <td class="mono">${r.orderSize}u · c${r.orderCost} · max ${r.priceCeiling}</td>
        <td class="mono" style="color:var(--ink-soft)">${esc(fmtOpp(r.oppBidX, r.oppBidY))}</td>
        <td class="mono">${esc(fmtOutcome(r.bidX, r.wonX, r.profitX, r.winnerSeatX))}</td>
        <td class="mono" style="font-weight:900;color:#ffffff">${esc(fmtOutcome(r.bidY, r.wonY, r.profitY, r.winnerSeatY))}</td>
        <td><span class="badge ${dCls}">${dText} · ${esc(r.swingLabel)}</span></td>
      </tr>
    `;
  }).join('');

  return `
    <section class="kpi-hero">
      <div class="kpi-tile kpi-blue">
        <span class="kpi-k">VERSION X → Y</span>
        <span class="kpi-v" style="font-size:30px">${esc(res.botX.name)} → ${esc(res.botY.name)}</span>
        <span class="kpi-sub">3 opponents · ${res.seeds.length} identical seeds</span>
      </div>
      <div class="kpi-tile ${res.deltaScore >= 0 ? 'kpi-green' : ''}">
        <span class="kpi-k">TOTAL SCORE DELTA</span>
        <span class="kpi-v">${signDelta} pts</span>
        <span class="kpi-sub">${res.totalScoreX} → ${res.totalScoreY} own total pts</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">DUEL RECORD</span>
        <span class="kpi-v">${res.recordX.wins}W → ${res.recordY.wins}W</span>
        <span class="kpi-sub">X ${res.recordX.wins}-${res.recordX.draws}-${res.recordX.losses} | Y ${res.recordY.wins}-${res.recordY.draws}-${res.recordY.losses}</span>
      </div>
      <div class="kpi-tile kpi-gold">
        <span class="kpi-k">CHANGED ORDERS</span>
        <span class="kpi-v">${res.changedOrders.length} / ${res.totalOrdersCompared}</span>
        <span class="kpi-sub">+${res.gainCount} gain · −${res.regressionCount} reg · ${res.neutralCount} opp-only</span>
      </div>
    </section>

    <section class="controls-bar">
      <div class="control-group">
        <label class="field">Version X <select id="cmp-bot-x">${botOptions(compare.botXId)}</select></label>
        <label class="field">Version Y <select id="cmp-bot-y">${botOptions(compare.botYId)}</select></label>
        <button class="btn btn-primary" data-action="compare-run" type="button">Compare Versions</button>
      </div>
      <div class="control-group">
        <button class="btn btn-sm ${compare.filter === 'all' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="all" type="button">All (${res.changedOrders.length})</button>
        <button class="btn btn-sm ${compare.filter === 'gain' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="gain" type="button">Gains (+${res.gainCount})</button>
        <button class="btn btn-sm ${compare.filter === 'loss' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="loss" type="button">Regressions (−${res.regressionCount})</button>
        <button class="btn btn-sm ${compare.filter === 'neutral' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="neutral" type="button">Opp-Only (${res.neutralCount})</button>
      </div>
    </section>

    <section class="opp-cards">${oppCards}</section>

    <div class="panel" style="flex:1;display:flex;flex-direction:column;min-height:0">
      <div class="panel-head">
        <h2 class="panel-title">Orders Where Result Changed (Top 5 Gains &amp; Top 4 Regressions · Click Row → Replay)</h2>
        <span class="mono" style="font-size:11.5px;color:var(--ink-soft)">Seeds: ${esc(res.seeds.join(', '))}</span>
      </div>
      <div class="table-scroll" style="flex:1;max-height:335px">
        <table class="data-table compare-table">
          <thead>
            <tr>
              <th>Seed</th>
              <th>Order</th>
              <th>Opponent</th>
              <th>Size · Cost · Ceil</th>
              <th>Opp Bid (X→Y)</th>
              <th>Version X (${esc(res.botX.name)})</th>
              <th>Version Y (${esc(res.botY.name)})</th>
              <th>Profit Swing</th>
            </tr>
          </thead>
          <tbody>${changedRows || '<tr><td colspan="8" style="text-align:center;color:var(--muted)">No orders differed between Version X and Version Y.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="table-footer-note">
        <span>Showing top ${displayedRows.length} swings of ${filtered.length} matching (${res.changedOrders.length} / ${res.totalOrdersCompared} orders · 3 opponents × ${res.seeds.length} seeds)</span>
        <span style="color:var(--seat-a)">Opp Bid (X→Y) shifts when earlier wins alter rival capacity</span>
      </div>
    </div>
  `;
}

export function renderDeveloperScreen(state) {
  const { developer, replay } = state;
  const fieldRows = BOT_STATE_FIELDS.map(
    (f) => `<tr><td class="mono" style="font-weight:800;color:var(--seat-a)">${esc(f.field)}</td><td class="mono">${esc(f.type)}</td><td>${esc(f.description)}</td></tr>`,
  ).join('');

  const codePreview = generateBotCodePreview(developer.draft);
  const notice = developer.notice
    ? `<div class="toast ${developer.noticeOk ? 'toast-ok' : 'toast-err'}">${esc(developer.notice)}</div>`
    : '';

  return `
    ${notice}
    <div class="dev-grid">
      <div style="display:flex;flex-direction:column;gap:9px">
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Bot Interface — decide(state, rng) =&gt; integer | null</h2>
            <span class="badge badge-a">Pure ES Module API</span>
          </div>
          <pre id="dev-live-code" class="code-block">${esc(codePreview)}</pre>
          <table class="data-table" style="margin-top:8px">
            <thead><tr><th>State Field</th><th>Type</th><th>Visible Rule Contract</th></tr></thead>
            <tbody>${fieldRows}</tbody>
          </table>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:9px">
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Register Custom Policy Bot (Safe, Zero eval)</h2>
            <span class="badge badge-win">Live Arena &amp; League</span>
          </div>
          <div class="form-grid">
            <label class="form-item">Bot Name <input id="dev-bot-name" type="text" value="${esc(developer.draft.name)}"></label>
            <label class="form-item">Min Yield / Unit <input id="dev-min-margin" type="number" step="0.2" min="0.2" max="8" value="${developer.draft.minMarginPerUnit}"></label>
            <label class="form-item">Base Ceiling Share (0.1–0.9) <input id="dev-base-share" type="number" step="0.05" min="0.05" max="0.95" value="${developer.draft.baseCeilingFraction}"></label>
            <label class="form-item">Endgame Window (orders) <input id="dev-endgame" type="number" min="1" max="20" value="${developer.draft.endgameOrders}"></label>
          </div>
          <div style="margin-top:9px;display:flex;gap:8px">
            <button class="btn btn-primary" data-action="dev-register-bot" type="button">Register Bot to Arena &amp; League</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Duel Log JSON Export &amp; Hash-Verified Import</h2>
            <span class="mono" style="font-size:11.5px;color:var(--win)">Active Hash: ${esc(replay.duel.hash)}</span>
          </div>
          <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <button class="btn btn-primary" data-action="dev-export-json" type="button">Load Active Duel JSON</button>
            <button class="btn" data-action="dev-download-json" type="button">Download .json</button>
            <button class="btn btn-accent" data-action="dev-import-json" type="button">Verify &amp; Import to Replay</button>
          </div>
          <textarea id="dev-json-text" rows="11" style="width:100%;font-size:11px" placeholder="Click 'Load Active Duel JSON' or paste a botarena/duel-log/v1 JSON log here...">${esc(developer.jsonText)}</textarea>
        </div>
      </div>
    </div>
  `;
}
