// Screen renderers for BotArena: Arena, Replay, Leaderboard, Version Comparison, and Developer Page.

import { DUEL_RULES, formatRejectReason } from './engine.js';
import { BOT_STATE_FIELDS } from './bot-interface.js';
import { buildHeadToHeadMatrix } from './leaderboard.js';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatBidCell(bid, valid, reason) {
  if (valid) return `<span class="mono" style="font-weight:800">${bid}</span>`;
  if (reason === 'PASS') return '<span class="badge badge-neutral">PASS</span>';
  return `<span class="badge badge-loss" title="${esc(formatRejectReason(reason))}">${bid ?? '—'} (${esc(reason.slice(0, 6))})</span>`;
}

function renderScoreChartSvg(duel, currentStepIndex) {
  const w = 720;
  const h = 152;
  const padL = 36;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxScore = Math.max(
    40,
    duel.totals.bot1Total,
    duel.totals.bot2Total,
  );

  const steps = duel.steps;
  const xFor = (idx) => padL + ((idx + 1) / steps.length) * plotW;
  const yFor = (val) => padT + plotH - (val / maxScore) * plotH;

  let pts1 = `${padL},${yFor(0)}`;
  let pts2 = `${padL},${yFor(0)}`;
  const upto = Math.max(0, Math.min(steps.length - 1, currentStepIndex));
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

  return `
    <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Running total score chart across Leg 1 and Leg 2">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#f8fafc" stroke="#cbd5e1" />
      <line x1="${swapX}" y1="${padT}" x2="${swapX}" y2="${padT + plotH}" stroke="#64748b" stroke-dasharray="4 3" stroke-width="1.5" />
      <text x="${padL + 6}" y="${padT + 13}" font-size="11" font-weight="700" fill="#475569">LEG 1 (Bot 1 = Seat A)</text>
      <text x="${swapX + 6}" y="${padT + 13}" font-size="11" font-weight="700" fill="#475569">LEG 2 (Seats Swapped, 24 Cap Reset)</text>
      <polyline points="${ghost1}" fill="none" stroke="#93c5fd" stroke-width="1.5" stroke-dasharray="3 3" />
      <polyline points="${ghost2}" fill="none" stroke="#fdba74" stroke-width="1.5" stroke-dasharray="3 3" />
      <polyline points="${pts1}" fill="none" stroke="#0052cc" stroke-width="3" />
      <polyline points="${pts2}" fill="none" stroke="#c2410c" stroke-width="3" />
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + plotH}" stroke="#0f172a" stroke-width="1.5" />
      <circle cx="${curX}" cy="${yFor(curStep.bot1RunningTotal)}" r="4.5" fill="#0052cc" stroke="#ffffff" stroke-width="1.5" />
      <circle cx="${curX}" cy="${yFor(curStep.bot2RunningTotal)}" r="4.5" fill="#c2410c" stroke="#ffffff" stroke-width="1.5" />
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#475569">${maxScore}</text>
      <text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#475569">0</text>
      <text x="${padL}" y="${h - 5}" font-size="10.5" font-family="monospace" fill="#475569">O1</text>
      <text x="${swapX}" y="${h - 5}" text-anchor="middle" font-size="10.5" font-family="monospace" fill="#475569">O30 / Swap</text>
      <text x="${padL + plotW}" y="${h - 5}" text-anchor="end" font-size="10.5" font-family="monospace" fill="#475569">L2 O30</text>
    </svg>
  `;
}

function renderOrderScale(step, nameA, nameB) {
  const maxAxis = DUEL_RULES.maxCeiling;
  const costPct = (step.orderCost / maxAxis) * 100;
  const validLeftPct = Math.min(100, ((step.orderCost + 1) / maxAxis) * 100);
  const ceilPct = (step.priceCeiling / maxAxis) * 100;
  const validWidthPct = Math.max(0, ceilPct - validLeftPct);

  const pinA = step.bidAValid
    ? `<span class="bid-pin pin-a" style="left:${((step.bidA / maxAxis) * 100).toFixed(1)}%">A:${step.bidA}</span>`
    : '';
  const pinB = step.bidBValid
    ? `<span class="bid-pin pin-b" style="left:${((step.bidB / maxAxis) * 100).toFixed(1)}%">B:${step.bidB}</span>`
    : '';

  return `
    <div class="scale-box">
      <div class="scale-header">
        <span>Sealed-Bid Valid Window: <span class="mono">${step.feasible ? `${step.orderCost + 1}..${step.priceCeiling} pts` : 'INFEASIBLE (cost >= ceiling)'}</span></span>
        <span class="mono" style="color:var(--muted)">Cost = 3 × ${step.orderSize}u = ${step.orderCost} | Ceiling = ${step.priceCeiling}</span>
      </div>
      <div class="scale-bar">
        <div class="scale-cost-zone" style="width:${costPct.toFixed(1)}%" title="Invalid zone <= cost (${step.orderCost})"></div>
        ${step.feasible ? `<div class="scale-valid-zone" style="left:${validLeftPct.toFixed(1)}%;width:${validWidthPct.toFixed(1)}%" title="Valid integer bid zone"></div>` : ''}
        ${pinA}
        ${pinB}
      </div>
      <div class="reason-callout ${step.winnerSeat === 'A' ? 'won-a' : step.winnerSeat === 'B' ? 'won-b' : 'none'}">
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
  const seatAScore = isLeg1 ? step.bot1RunningTotal : step.bot2RunningTotal;
  const seatBScore = isLeg1 ? step.bot2RunningTotal : step.bot1RunningTotal;
  const seatALegScore = step.scoreAAfter;
  const seatBLegScore = step.scoreBAfter;

  const botOptions = (selectedId) => bots.map(
    (b) => `<option value="${esc(b.id)}" ${b.id === selectedId ? 'selected' : ''}>${esc(b.name)} (${esc(b.tag)})</option>`,
  ).join('');

  const visibleStart = Math.max(0, arena.stepIndex - 11);
  const visibleEnd = Math.min(duel.steps.length, visibleStart + 14);
  const logRows = duel.steps.slice(visibleStart, visibleEnd).map((s) => {
    const isCur = s.stepIndex === arena.stepIndex;
    const winTag = s.winnerSeat === 'A'
      ? `<span class="badge badge-a">A +${s.profit}</span>`
      : s.winnerSeat === 'B'
        ? `<span class="badge badge-b">B +${s.profit}</span>`
        : '<span class="badge badge-neutral">NONE</span>';
    return `
      <tr class="clickable-row ${isCur ? 'active-row' : ''}" data-action="arena-jump" data-step="${s.stepIndex}">
        <td class="mono">L${s.leg}#${String(s.orderNumber).padStart(2, '0')}</td>
        <td class="mono">${s.orderSize}u / ${s.priceCeiling}</td>
        <td>${formatBidCell(s.bidA, s.bidAValid, s.bidAReason)}</td>
        <td>${formatBidCell(s.bidB, s.bidBValid, s.bidBReason)}</td>
        <td>${winTag}</td>
        <td class="num">${s.capAAfter}/${s.capBAfter}</td>
      </tr>
    `;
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
          <select id="arena-bot1">${botOptions(arena.bot1Id)}</select>
        </label>
        <label class="field">Bot 2
          <select id="arena-bot2">${botOptions(arena.bot2Id)}</select>
        </label>
        <label class="field">Seed
          <input id="arena-seed" type="text" value="${esc(arena.seed)}" size="12">
        </label>
        <button class="btn btn-primary" data-action="arena-run" type="button">Run Duel</button>
      </div>

      <div class="control-group">
        <button class="btn" data-action="arena-reset" type="button">|◀ Start</button>
        <button class="btn" data-action="arena-prev" type="button">◀ Back</button>
        <button class="btn btn-accent" data-action="arena-play" type="button">${arena.playing ? '|| Pause' : '▶ Play'}</button>
        <button class="btn" data-action="arena-next" type="button">Next ▶</button>
        <button class="btn" data-action="arena-leg2" type="button">Leg 2 Swap</button>
        <button class="btn" data-action="open-in-replay" type="button">Inspect in Replay</button>
      </div>
    </section>

    <div class="arena-grid">
      <div class="arena-left">
        <div class="bots-head-to-head">
          <div class="bot-card seat-a ${step.winnerSeat === 'A' ? 'winner-glow' : ''}">
            <div class="bot-card-top">
              <span class="badge badge-a">SEAT A (Tie Priority)</span>
              <span class="badge badge-neutral">${esc(seatABot.tag)}</span>
            </div>
            <div class="bot-name">${esc(seatABot.name)}</div>
            <div class="bot-score-row">
              <div>
                <div class="bot-big-score" style="color:var(--bot-a)">${seatAScore}</div>
                <div class="mono" style="font-size:11px;color:var(--muted)">Leg ${step.leg}: ${seatALegScore} pts</div>
              </div>
              <div class="bot-bid-box">
                <div style="font-size:11px;color:var(--muted);font-weight:700">SEALED BID</div>
                <div class="bot-bid-num">${step.bidAValid ? `${step.bidA} pt` : esc(step.bidAReason)}</div>
                <div class="mono" style="font-size:11px;color:${step.winnerSeat === 'A' ? 'var(--win)' : 'var(--muted)'}">
                  ${step.winnerSeat === 'A' ? `WON +${step.profit} pts` : 'No award'}
                </div>
              </div>
            </div>
            <div class="cap-bar-wrap">
              <div class="cap-meta">
                <span>Capacity Left</span>
                <span>${step.capAAfter} / ${DUEL_RULES.startCapacity} u</span>
              </div>
              <div class="cap-track"><div class="cap-fill-a" style="width:${(step.capAAfter / DUEL_RULES.startCapacity) * 100}%"></div></div>
            </div>
          </div>

          <div class="vs-card">
            <span class="badge badge-warn">LEG ${step.leg} OF 2</span>
            <div class="vs-order-num">ORDER #${step.orderNumber}</div>
            <div class="vs-spec-grid">
              <div class="vs-spec"><span class="vs-spec-k">SIZE</span><span class="vs-spec-v">${step.orderSize}u</span></div>
              <div class="vs-spec"><span class="vs-spec-k">COST</span><span class="vs-spec-v">${step.orderCost}</span></div>
              <div class="vs-spec"><span class="vs-spec-k">CEIL</span><span class="vs-spec-v">${step.priceCeiling}</span></div>
            </div>
            <div class="badge ${step.winnerSeat === 'A' ? 'badge-a' : step.winnerSeat === 'B' ? 'badge-b' : 'badge-neutral'}" style="margin-top:4px;font-size:12px">
              ${step.winnerSeat === 'A' ? `★ ${esc(seatABot.name)} WON +${step.profit}` : step.winnerSeat === 'B' ? `★ ${esc(seatBBot.name)} WON +${step.profit}` : 'UNASSIGNED'}
            </div>
          </div>

          <div class="bot-card seat-b ${step.winnerSeat === 'B' ? 'winner-glow' : ''}">
            <div class="bot-card-top">
              <span class="badge badge-b">SEAT B</span>
              <span class="badge badge-neutral">${esc(seatBBot.tag)}</span>
            </div>
            <div class="bot-name">${esc(seatBBot.name)}</div>
            <div class="bot-score-row">
              <div>
                <div class="bot-big-score" style="color:var(--bot-b)">${seatBScore}</div>
                <div class="mono" style="font-size:11px;color:var(--muted)">Leg ${step.leg}: ${seatBLegScore} pts</div>
              </div>
              <div class="bot-bid-box">
                <div style="font-size:11px;color:var(--muted);font-weight:700">SEALED BID</div>
                <div class="bot-bid-num">${step.bidBValid ? `${step.bidB} pt` : esc(step.bidBReason)}</div>
                <div class="mono" style="font-size:11px;color:${step.winnerSeat === 'B' ? 'var(--win)' : 'var(--muted)'}">
                  ${step.winnerSeat === 'B' ? `WON +${step.profit} pts` : 'No award'}
                </div>
              </div>
            </div>
            <div class="cap-bar-wrap">
              <div class="cap-meta">
                <span>Capacity Left</span>
                <span>${step.capBAfter} / ${DUEL_RULES.startCapacity} u</span>
              </div>
              <div class="cap-track"><div class="cap-fill-b" style="width:${(step.capBAfter / DUEL_RULES.startCapacity) * 100}%"></div></div>
            </div>
          </div>
        </div>

        ${renderOrderScale(step, seatABot.name, seatBBot.name)}

        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Cumulative Duel Score (2-Leg Seat Swap)</h2>
            <span class="mono" style="font-size:11.5px">
              <strong style="color:var(--bot-a)">■ ${esc(duel.bot1.name)} (${duel.totals.bot1Total})</strong>
              &nbsp;&nbsp;
              <strong style="color:var(--bot-b)">■ ${esc(duel.bot2.name)} (${duel.totals.bot2Total})</strong>
            </span>
          </div>
          ${renderScoreChartSvg(duel, arena.stepIndex)}
          <div class="mono" style="margin-top:5px;padding:4px 8px;background:#f1f5f9;border-radius:3px;font-size:10.5px;color:#334155">
            <strong>Rules:</strong> 30 orders (1–5u, ceil 8–28) · 24u/leg · Valid: 3×size &lt; bid ≤ ceil · Lowest wins (tie→Seat A) · Profit = bid−cost · 2 swapped legs
          </div>
        </div>
      </div>

      <div class="panel" style="display:flex;flex-direction:column;min-height:0">
        <div class="panel-head">
          <h2 class="panel-title">Live Order Tape (Step ${arena.stepIndex + 1}/60)</h2>
          <span class="badge badge-win">Deterministic</span>
        </div>
        <div class="table-scroll" style="flex:1">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Size/Ceil</th>
                <th>Bid A</th>
                <th>Bid B</th>
                <th>Winner</th>
                <th class="num">Cap A/B</th>
              </tr>
            </thead>
            <tbody>${logRows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderReplayScreen(state) {
  const { bots, replay } = state;
  const duel = replay.duel;
  const step = duel.steps[replay.stepIndex];
  const seatAName = step.leg === 1 ? duel.bot1.name : duel.bot2.name;
  const seatBName = step.leg === 1 ? duel.bot2.name : duel.bot1.name;

  const botOptions = (selectedId) => bots.map(
    (b) => `<option value="${esc(b.id)}" ${b.id === selectedId ? 'selected' : ''}>${esc(b.name)}</option>`,
  ).join('');

  const renderLegStrip = (legNum) => {
    const start = (legNum - 1) * 30;
    return duel.steps.slice(start, start + 30).map((s) => {
      const cls = [
        'tl-cell',
        s.winnerSeat === 'A' ? 'won-a' : s.winnerSeat === 'B' ? 'won-b' : '',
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
          <li class="${hasCap ? 'check-ok' : 'check-fail'}">${hasCap ? '✓' : '✗'} Capacity ${capBefore}u &gt;= ${step.orderSize}u</li>
          <li class="check-fail">• Strategy returned PASS (null)</li>
          <li class="check-fail">• Not eligible to win order</li>
        </ul>
      `;
    }
    return `
      <ul class="check-list">
        <li class="${hasCap ? 'check-ok' : 'check-fail'}">${hasCap ? '✓' : '✗'} Capacity: ${capBefore}u &gt;= ${step.orderSize}u</li>
        <li class="${aboveCost ? 'check-ok' : 'check-fail'}">${aboveCost ? '✓' : '✗'} Bid ${bid} &gt; Cost ${step.orderCost} (3 × ${step.orderSize})</li>
        <li class="${withinCeil ? 'check-ok' : 'check-fail'}">${withinCeil ? '✓' : '✗'} Bid ${bid} &lt;= Ceiling ${step.priceCeiling}</li>
        <li class="${valid ? 'check-ok' : 'check-fail'}">${valid ? '✓ VALID SEALED BID' : `✗ REJECTED (${esc(reason)})`}</li>
      </ul>
    `;
  };

  const jsonPreview = `{"schema":"botarena/duel-log/v1","seed":"${duel.seed}","hash":"${duel.hash}","totals":{"${duel.bot1.id}":${duel.totals.bot1Total},"${duel.bot2.id}":${duel.totals.bot2Total}}}`;

  return `
    <section class="det-banner" aria-label="Replay determinism header">
      <div class="det-group">
        <span class="det-label">REPLAY SEED</span>
        <span class="det-value">${esc(duel.seed)}</span>
      </div>
      <div class="det-group">
        <span class="det-label">LOG HASH</span>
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
        <label class="field">Seed <input id="replay-seed" type="text" value="${esc(duel.seed)}" size="12"></label>
        <button class="btn btn-primary" data-action="replay-load" type="button">Load Deterministic Replay</button>
      </div>
      <div class="control-group">
        <button class="btn" data-action="replay-prev" type="button">◀ Prev Order</button>
        <button class="btn btn-accent" data-action="replay-next" type="button">Next Order ▶</button>
        <button class="btn" data-action="replay-next-tie" type="button">Next Tie / Edge</button>
      </div>
    </section>

    <div class="panel">
      <div class="panel-head" style="margin-bottom:5px;padding-bottom:4px">
        <h2 class="panel-title">60-Order Deterministic Timeline (Click Any Order)</h2>
        <span class="mono" style="font-size:12px">Final: <strong>${esc(duel.bot1.name)} ${duel.totals.bot1Total}</strong> vs <strong>${esc(duel.bot2.name)} ${duel.totals.bot2Total}</strong> (${duel.totals.winner === 'draw' ? 'DRAW' : `${esc(duel.totals.winner === 'bot1' ? duel.bot1.name : duel.bot2.name)} WON +${duel.totals.margin}`})</span>
      </div>
      <div style="display:grid;gap:5px">
        <div style="display:grid;grid-template-columns:54px 1fr;align-items:center;gap:6px">
          <span class="mono" style="font-size:11px;font-weight:800">LEG 1</span>
          <div class="timeline-strip">${renderLegStrip(1)}</div>
        </div>
        <div style="display:grid;grid-template-columns:54px 1fr;align-items:center;gap:6px">
          <span class="mono" style="font-size:11px;font-weight:800">LEG 2</span>
          <div class="timeline-strip">${renderLegStrip(2)}</div>
        </div>
      </div>
    </div>

    <div class="replay-grid">
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Decision Anatomy — Leg ${step.leg}, Order #${step.orderNumber}</h2>
          <span class="badge ${step.reasonCode === 'TIE_SEAT_PRIORITY' ? 'badge-warn' : step.winnerSeat ? 'badge-win' : 'badge-neutral'}">${esc(step.reasonCode)}</span>
        </div>
        ${renderOrderScale(step, seatAName, seatBName)}
        <div class="anatomy-cards" style="margin-top:8px">
          <div class="bot-card seat-a ${step.winnerSeat === 'A' ? 'winner-glow' : ''}">
            <div class="bot-card-top">
              <strong>${esc(seatAName)}</strong>
              <span class="badge badge-a">Seat A · Bid ${step.bidA ?? 'PASS'}</span>
            </div>
            ${renderChecks(step.bidA, step.bidAValid, step.bidAReason, step.capABefore)}
            <div class="mono" style="font-size:11.5px;margin-top:4px">Cap: ${step.capABefore} → <strong>${step.capAAfter}u</strong> · Leg Score: <strong>${step.scoreAAfter}</strong></div>
          </div>
          <div class="bot-card seat-b ${step.winnerSeat === 'B' ? 'winner-glow' : ''}">
            <div class="bot-card-top">
              <strong>${esc(seatBName)}</strong>
              <span class="badge badge-b">Seat B · Bid ${step.bidB ?? 'PASS'}</span>
            </div>
            ${renderChecks(step.bidB, step.bidBValid, step.bidBReason, step.capBBefore)}
            <div class="mono" style="font-size:11.5px;margin-top:4px">Cap: ${step.capBBefore} → <strong>${step.capBAfter}u</strong> · Leg Score: <strong>${step.scoreBAfter}</strong></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">2-Leg Seat-Swap Summary</h2>
          <span class="badge badge-win">Hash Verified</span>
        </div>
        <table class="data-table">
          <thead>
            <tr><th>Bot</th><th class="num">Leg 1</th><th class="num">Leg 2</th><th class="num">Total</th><th class="num">Won</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${esc(duel.bot1.name)}</strong></td>
              <td class="num">${duel.totals.bot1Leg1}</td>
              <td class="num">${duel.totals.bot1Leg2}</td>
              <td class="num" style="font-weight:900;font-size:15px">${duel.totals.bot1Total}</td>
              <td class="num">${duel.totals.bot1OrdersWon}</td>
            </tr>
            <tr>
              <td><strong>${esc(duel.bot2.name)}</strong></td>
              <td class="num">${duel.totals.bot2Leg1}</td>
              <td class="num">${duel.totals.bot2Leg2}</td>
              <td class="num" style="font-weight:900;font-size:15px">${duel.totals.bot2Total}</td>
              <td class="num">${duel.totals.bot2OrdersWon}</td>
            </tr>
          </tbody>
        </table>
        <div style="margin-top:8px;font-size:12px;color:var(--muted)">
          Unassigned orders (no valid bid / infeasible): <strong class="mono">${duel.totals.unassignedOrders}</strong> / 60.<br>
          Same seed + same bots always yields identical hash <strong class="mono">${esc(duel.hash)}</strong>.
        </div>
        <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
            <strong style="font-size:12.5px">Developer Bot Interface</strong>
            <span class="badge badge-a">ES Module API</span>
          </div>
          <pre class="code-block" style="max-height:105px;font-size:11px">export function myBot(state, rng) {
  // state: { orderSize, priceCeiling, orderCost, remainingCapacity, seat, leg }
  if (state.remainingCapacity &lt; state.orderSize) return null;
  return Math.min(state.priceCeiling, state.orderCost + 2);
}</pre>
        </div>
      </div>
    </div>

    <section class="dev-quick-bar" aria-label="Developer JSON export and Bot API">
      <div class="mono" style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <strong style="color:#4ade80">DEV LOG JSON:</strong> ${esc(jsonPreview)}
      </div>
      <div class="control-group" style="flex-shrink:0">
        <button class="btn btn-sm" data-action="export-replay-json" type="button">Export JSON Log</button>
        <button class="btn btn-sm" data-action="goto-developer" type="button">Import JSON / Bot API</button>
      </div>
    </section>
  `;
}

export function renderLeaderboardScreen(state) {
  const { leaderboard, leagueSeedPreset } = state;
  const top = leaderboard.standings[0];
  const matrixRows = buildHeadToHeadMatrix(leaderboard);

  const standingsRows = leaderboard.standings.map((s) => {
    const rankCls = s.rank <= 3 ? `rank-${s.rank}` : '';
    const capPct = Math.round(s.capUtilization * 100);
    return `
      <tr>
        <td><span class="rank-pill ${rankCls}">${s.rank}</span></td>
        <td>
          <div style="font-weight:800;font-size:15px">${esc(s.bot.name)}</div>
          <div style="font-size:11px;color:var(--muted)">${esc(s.bot.tag)} · v${esc(s.bot.version)}</div>
        </td>
        <td class="num">${s.played}</td>
        <td class="num" style="font-weight:800"><span style="color:var(--win)">${s.wins}</span>-${s.draws}-<span style="color:var(--loss)">${s.losses}</span></td>
        <td class="num pts-cell">${s.leaguePoints}</td>
        <td class="num" style="font-weight:800">${s.avgScore.toFixed(1)}</td>
        <td class="num">${s.avgOrdersWon.toFixed(1)}</td>
        <td class="num">${capPct}%</td>
      </tr>
    `;
  }).join('');

  const matrixHead = leaderboard.standings.map((s) => `<th>${esc(s.bot.name)}</th>`).join('');
  const matrixBody = matrixRows.map((row) => {
    const cells = row.cells.map((c) => {
      if (c.self) return '<td class="matrix-cell-self">—</td>';
      const cls = c.wins > c.losses ? 'matrix-cell-win' : c.wins < c.losses ? 'matrix-cell-loss' : 'matrix-cell-draw';
      const sign = c.scoreDiff >= 0 ? '+' : '';
      return `<td class="${cls}" data-action="open-matrix-replay" data-bot1="${esc(row.rowBot.id)}" data-bot2="${esc(c.colBot.id)}" data-seed="${esc(c.seed)}" title="Click to open replay (${esc(c.seed)})">${c.wins}-${c.draws}-${c.losses}<br><span style="font-size:10.5px">(${sign}${c.scoreDiff})</span></td>`;
    }).join('');
    return `<tr><th style="text-align:left">${esc(row.rowBot.name)}</th>${cells}</tr>`;
  }).join('');

  return `
    <section class="kpi-hero">
      <div class="kpi-tile kpi-blue">
        <span class="kpi-k">LEAGUE LEADER</span>
        <span class="kpi-v">${esc(top.bot.name)}</span>
        <span class="kpi-sub">${top.wins}W-${top.draws}D-${top.losses}L · ${top.leaguePoints} pts</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">TOP AVG SCORE</span>
        <span class="kpi-v">${top.avgScore.toFixed(1)}</span>
        <span class="kpi-sub">2-leg total per duel</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">ROUND-ROBIN DUELS</span>
        <span class="kpi-v">${leaderboard.totalDuels}</span>
        <span class="kpi-sub">${leaderboard.totalLegs} swapped legs (${leaderboard.seeds.length} seeds)</span>
      </div>
      <div class="kpi-tile kpi-green">
        <span class="kpi-k">SCORING RULE</span>
        <span class="kpi-v">3 / 1 / 0</span>
        <span class="kpi-sub">Win 3 · Draw 1 · Loss 0</span>
      </div>
    </section>

    <section class="controls-bar">
      <div class="control-group">
        <strong style="font-size:13px">Round-Robin Seed Suite:</strong>
        <button class="btn ${leagueSeedPreset === 'standard' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="standard" type="button">3 Seeds (LEAGUE-101..303)</button>
        <button class="btn ${leagueSeedPreset === 'single' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="single" type="button">1 Seed (ARENA-2026)</button>
        <button class="btn ${leagueSeedPreset === 'extended' ? 'btn-primary' : ''}" data-action="league-preset" data-preset="extended" type="button">5 Seeds Stress Suite</button>
      </div>
      <span class="mono" style="font-size:12px;color:var(--muted)">Seeds: ${esc(leaderboard.seeds.join(', '))} · Every pair plays both seat orders</span>
    </section>

    <div class="leaderboard-grid">
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Standings — All Built-In &amp; Registered Bots</h2>
          <span class="badge badge-win">Real Engine Results</span>
        </div>
        <table class="data-table standings-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Bot Strategy</th>
              <th class="num">Duels</th>
              <th class="num">W-D-L</th>
              <th class="num">League Pts</th>
              <th class="num">Avg Score</th>
              <th class="num">Avg Won</th>
              <th class="num">Cap Used</th>
            </tr>
          </thead>
          <tbody>${standingsRows}</tbody>
        </table>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Head-to-Head Matrix (Row vs Column)</h2>
          <span class="mono" style="font-size:11px;color:var(--muted)">Click any cell → Replay</span>
        </div>
        <table class="matrix-table">
          <thead>
            <tr><th>Bot</th>${matrixHead}</tr>
          </thead>
          <tbody>${matrixBody}</tbody>
        </table>
        <div style="margin-top:10px;font-size:12px;color:var(--muted)">
          Every cell reports cumulative <strong class="mono">W-D-L</strong> and net score margin across all suite seeds. Each duel runs all 30 orders twice with Seat A / Seat B swapped and capacity reset to 24u.
        </div>
      </div>
    </div>

    <section class="strategy-legend" aria-label="Built-in bot strategies">
      ${leaderboard.standings.slice(0, 5).map((s) => `
        <div class="strategy-pill">
          <div class="strategy-pill-head">
            <strong style="font-size:12.5px">${esc(s.bot.name)}</strong>
            <span class="badge badge-neutral">${esc(s.bot.tag)}</span>
          </div>
          <div style="font-size:11px;color:var(--muted)">${esc(s.bot.summary)}</div>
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
  const oppCards = res.byOpponent.map((o) => {
    const maxS = Math.max(1, o.scoreX, o.scoreY);
    const dSign = o.deltaScore >= 0 ? `+${o.deltaScore}` : `${o.deltaScore}`;
    return `
      <div class="opp-card">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <strong style="font-size:15px">vs ${esc(o.opponent.name)}</strong>
          <span class="opp-delta ${o.deltaScore >= 0 ? 'delta-pos' : 'delta-neg'}">${dSign}</span>
        </div>
        <div class="bar-pair">
          <div class="bar-row">
            <span>${esc(res.botX.name)}</span>
            <div class="bar-track"><div class="bar-x" style="width:${(o.scoreX / maxS) * 100}%"></div></div>
            <span class="num">${o.scoreX}</span>
          </div>
          <div class="bar-row">
            <span>${esc(res.botY.name)}</span>
            <div class="bar-track"><div class="bar-y" style="width:${(o.scoreY / maxS) * 100}%"></div></div>
            <span class="num">${o.scoreY}</span>
          </div>
        </div>
        <div class="mono" style="font-size:11px;color:var(--muted);margin-top:6px">
          Record: X ${o.winsX}-${o.drawsX}-${o.lossesX} → Y ${o.winsY}-${o.drawsY}-${o.lossesY}
        </div>
      </div>
    `;
  }).join('');

  const gainCount = res.changedOrders.filter((r) => r.deltaProfit > 0).length;
  const lossCount = res.changedOrders.filter((r) => r.deltaProfit < 0).length;
  const filtered = res.changedOrders.filter((row) => {
    if (compare.filter === 'gain') return row.deltaProfit > 0;
    if (compare.filter === 'loss') return row.deltaProfit < 0;
    return true;
  });

  // In "All" view, show largest gains and largest regressions interleaved so trade-offs stay visible.
  let displayedRows = filtered.slice(0, 14);
  if (compare.filter === 'all' && gainCount > 0 && lossCount > 0) {
    const topGains = res.changedOrders.filter((r) => r.deltaProfit > 0).slice(0, 5);
    const topLosses = res.changedOrders.filter((r) => r.deltaProfit < 0).slice(0, 3);
    const seen = new Set();
    displayedRows = [];
    for (let i = 0; i < Math.max(topGains.length, topLosses.length); i += 1) {
      if (topGains[i]) { displayedRows.push(topGains[i]); seen.add(topGains[i]); }
      if (topLosses[i]) { displayedRows.push(topLosses[i]); seen.add(topLosses[i]); }
    }
    for (const r of filtered) {
      if (!seen.has(r) && displayedRows.length < 14) displayedRows.push(r);
    }
  }

  const changedRows = displayedRows.map((r) => {
    const dCls = r.deltaProfit > 0 ? 'badge-win' : 'badge-loss';
    const dText = r.deltaProfit > 0 ? `+${r.deltaProfit}` : `${r.deltaProfit}`;
    return `
      <tr class="clickable-row" data-action="open-compare-replay" data-bot1="${esc(res.botY.id)}" data-bot2="${esc(r.opponentId)}" data-seed="${esc(r.seed)}" data-step="${r.stepIndex}">
        <td class="mono">${esc(r.seed)}</td>
        <td class="mono">L${r.leg}#${String(r.orderNumber).padStart(2, '0')}</td>
        <td><strong>${esc(r.opponentName)}</strong></td>
        <td class="mono">${r.orderSize}u / c${r.orderCost} / max ${r.priceCeiling}</td>
        <td class="mono">${r.bidX ?? 'PASS'} (${r.wonX ? `WIN +${r.profitX}` : 'LOST'})</td>
        <td class="mono" style="font-weight:800">${r.bidY ?? 'PASS'} (${r.wonY ? `WIN +${r.profitY}` : 'LOST'})</td>
        <td><span class="badge ${dCls}">${dText} · ${esc(r.swingLabel)}</span></td>
      </tr>
    `;
  }).join('');

  return `
    <section class="kpi-hero">
      <div class="kpi-tile kpi-blue">
        <span class="kpi-k">VERSION X → VERSION Y</span>
        <span class="kpi-v" style="font-size:28px">${esc(res.botX.name)} → ${esc(res.botY.name)}</span>
        <span class="kpi-sub">3 shared opponents · ${res.seeds.length} identical seeds</span>
      </div>
      <div class="kpi-tile ${res.deltaScore >= 0 ? 'kpi-green' : ''}">
        <span class="kpi-k">NET SCORE DELTA (Y − X)</span>
        <span class="kpi-v">${signDelta} pts</span>
        <span class="kpi-sub">${res.totalScoreX} → ${res.totalScoreY} total pts</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">DUEL RECORD CHANGE</span>
        <span class="kpi-v">${res.recordX.wins}W → ${res.recordY.wins}W</span>
        <span class="kpi-sub">X: ${res.recordX.wins}-${res.recordX.draws}-${res.recordX.losses} | Y: ${res.recordY.wins}-${res.recordY.draws}-${res.recordY.losses}</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-k">CHANGED ORDERS</span>
        <span class="kpi-v">${res.changedOrders.length}</span>
        <span class="kpi-sub">out of ${res.totalOrdersCompared} order decisions</span>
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
        <button class="btn btn-sm ${compare.filter === 'gain' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="gain" type="button">Gains (+${gainCount})</button>
        <button class="btn btn-sm ${compare.filter === 'loss' ? 'btn-primary' : ''}" data-action="compare-filter" data-filter="loss" type="button">Regressions (−${lossCount})</button>
      </div>
    </section>

    <section class="opp-cards">${oppCards}</section>

    <div class="panel" style="flex:1;display:flex;flex-direction:column;min-height:0">
      <div class="panel-head">
        <h2 class="panel-title">Orders Where Result Changed (Top Swings — Click Row to Inspect in Replay)</h2>
        <span class="mono" style="font-size:11.5px;color:var(--muted)">Seeds: ${esc(res.seeds.join(', '))}</span>
      </div>
      <div class="table-scroll" style="flex:1;max-height:290px">
        <table class="data-table">
          <thead>
            <tr>
              <th>Seed</th>
              <th>Order</th>
              <th>Opponent</th>
              <th>Size / Cost / Ceil</th>
              <th>Version X (${esc(res.botX.name)})</th>
              <th>Version Y (${esc(res.botY.name)})</th>
              <th>Profit Swing</th>
            </tr>
          </thead>
          <tbody>${changedRows || '<tr><td colspan="7" style="text-align:center;color:var(--muted)">No orders differed between Version X and Version Y.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderDeveloperScreen(state) {
  const { developer, replay } = state;
  const fieldRows = BOT_STATE_FIELDS.map(
    (f) => `<tr><td class="mono" style="font-weight:700">${esc(f.field)}</td><td class="mono">${esc(f.type)}</td><td>${esc(f.description)}</td></tr>`,
  ).join('');

  const snippet = `// game/src/my-bot.js — pure deterministic ES module bot
export const myBot = {
  id: 'my-bot-v1',
  name: 'My Bot v1',
  version: '1.0',
  tag: 'Custom',
  decide(state, rng) {
    if (state.remainingCapacity < state.orderSize) return null;
    const minBid = state.orderCost + 1;
    if (minBid > state.priceCeiling) return null;
    const margin = state.priceCeiling - state.orderCost;
    return Math.min(state.priceCeiling, state.orderCost + Math.max(1, Math.round(margin * 0.65)));
  },
};`;

  const notice = developer.notice
    ? `<div class="toast ${developer.noticeOk ? 'toast-ok' : 'toast-err'}">${esc(developer.notice)}</div>`
    : '';

  return `
    ${notice}
    <div class="dev-grid">
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Bot Interface — decide(state, rng) =&gt; integer | null</h2>
            <span class="badge badge-a">Zero-Network ES Module</span>
          </div>
          <pre class="code-block">${esc(snippet)}</pre>
          <table class="data-table" style="margin-top:8px">
            <thead><tr><th>State Field</th><th>Type</th><th>Meaning</th></tr></thead>
            <tbody>${fieldRows}</tbody>
          </table>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Register Parametric Bot (Safe, No eval)</h2>
            <span class="badge badge-win">Instant Arena &amp; Compare</span>
          </div>
          <div class="form-grid">
            <label class="form-item">Bot Name <input id="dev-bot-name" type="text" value="${esc(developer.draft.name)}"></label>
            <label class="form-item">Min Yield / Unit <input id="dev-min-margin" type="number" step="0.2" min="0.2" max="8" value="${developer.draft.minMarginPerUnit}"></label>
            <label class="form-item">Base Ceiling Share (0.1–0.9) <input id="dev-base-share" type="number" step="0.05" min="0.05" max="0.95" value="${developer.draft.baseCeilingFraction}"></label>
            <label class="form-item">Endgame Window (orders) <input id="dev-endgame" type="number" min="1" max="20" value="${developer.draft.endgameOrders}"></label>
          </div>
          <div style="margin-top:8px;display:flex;gap:8px">
            <button class="btn btn-primary" data-action="dev-register-bot" type="button">Register Bot to Arena &amp; League</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Duel Log JSON Export &amp; Verified Import</h2>
            <span class="mono" style="font-size:11px">Active Hash: ${esc(replay.duel.hash)}</span>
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
