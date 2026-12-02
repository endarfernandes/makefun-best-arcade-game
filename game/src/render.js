// The look: a painted dusk harbour on canvas, no images, no assets. The table is a brass-edged
// panel over an indigo sky; the ball is a lantern flame — bright amber, so the eye always finds
// it. The HUD sits in the top bar (score centre, balls left, table right, LANTERN letters and
// multiplier on a second row) because the drain occupies the bottom of the field. Everything
// drawn here is a function of `state` and `state.time` only, so a staged scene always paints
// the same frame.
import { BALLS_PER_GAME, FIELD, FONT, PALETTE } from './config.js';
import { BUMPERS, DRAIN_Y, RAMPS, ROLLOVERS, SLINGSHOTS, WALLS, buoyAt, isStormTable } from './table.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Fixed-seed stars, so the sky never changes between renders. */
const STARS = (() => {
  let a = 1234567;
  const stars = [];
  for (let i = 0; i < 70; i += 1) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    stars.push({ x: (a % 1280), y: (a >> 7) % 92, r: 0.6 + ((a >> 13) % 10) / 12, tw: (a >> 19) % 3 });
  }
  return stars;
})();

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** A little lantern: the icon for a ball left, and the flame the ball itself is. */
function lanternIcon(ctx, x, y, s, lit) {
  ctx.save();
  ctx.translate(x, y);
  if (lit) {
    ctx.shadowColor = PALETTE.ball;
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = lit ? PALETTE.brass : '#3a2f22';
  roundRectPath(ctx, -s * 0.32, -s * 0.5, s * 0.64, s, s * 0.18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = lit ? PALETTE.ballCore : '#5a5142';
  roundRectPath(ctx, -s * 0.2, -s * 0.32, s * 0.4, s * 0.6, s * 0.1);
  ctx.fill();
  ctx.fillStyle = PALETTE.copper;
  ctx.fillRect(-s * 0.42, -s * 0.62, s * 0.84, s * 0.14);
  ctx.fillRect(-s * 0.42, s * 0.5, s * 0.84, s * 0.14);
  ctx.restore();
}

function flameBall(ctx, x, y, r, time) {
  const flicker = 1 + 0.07 * Math.sin(time * 9 + x * 0.05);
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 181, 46, 0.55)');
  glow.addColorStop(0.5, 'rgba(255, 120, 30, 0.16)');
  glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  // The flame: a teardrop leaning into the ball's rise, bright core inside.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, flicker);
  const body = ctx.createRadialGradient(0, -r * 0.15, r * 0.1, 0, 0, r * 1.05);
  body.addColorStop(0, PALETTE.ballCore);
  body.addColorStop(0.55, PALETTE.ball);
  body.addColorStop(1, '#e5532a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.5);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.2, r * 0.7, r * 0.55);
  ctx.quadraticCurveTo(0, r * 1.05, -r * 0.7, r * 0.55);
  ctx.quadraticCurveTo(-r * 0.95, -r * 0.2, 0, -r * 1.5);
  ctx.fill();
  ctx.restore();
}

function drawFlipper(ctx, flipper) {
  const tip = flipper.tip();
  ctx.save();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineCap = 'round';
  ctx.lineWidth = flipper.radius * 2;
  ctx.beginPath();
  ctx.moveTo(flipper.pivotX, flipper.pivotY);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.copper;
  ctx.lineWidth = flipper.radius * 0.9;
  ctx.beginPath();
  ctx.moveTo(flipper.pivotX, flipper.pivotY);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = PALETTE.copper;
  ctx.beginPath();
  ctx.arc(flipper.pivotX, flipper.pivotY, flipper.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function drawBackground(state) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.45, PALETTE.skyMid);
    sky.addColorStop(0.8, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.sea);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars above the table, twinkling on a fixed rhythm (deterministic: state.time).
    for (const star of STARS) {
      const alpha = 0.35 + 0.3 * Math.sin(state.time * 1.4 + star.tw * 2.1);
      ctx.fillStyle = `rgba(242, 234, 216, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Moon glow, top left, behind the HUD (the top-right corner holds the TABLE readout).
    const moon = ctx.createRadialGradient(36, 50, 4, 36, 50, 50);
    moon.addColorStop(0, 'rgba(242, 234, 216, 0.5)');
    moon.addColorStop(1, 'rgba(242, 234, 216, 0)');
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(36, 50, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.arc(36, 50, 12, 0, Math.PI * 2);
    ctx.fill();
    // Sea strip below the table.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, 700, FIELD.width, 20);
    ctx.strokeStyle = 'rgba(47, 179, 163, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 16) {
      const y = 710 + 2.5 * Math.sin(x * 0.02 + state.time * 0.8);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawTablePanel() {
    const panel = ctx.createLinearGradient(0, 96, 0, 700);
    panel.addColorStop(0, '#16324a');
    panel.addColorStop(1, PALETTE.table);
    ctx.fillStyle = panel;
    roundRectPath(ctx, 64, 90, 1152, 616, 18);
    ctx.fill();
    // Wood plank lines, faint and regular.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.09)';
    ctx.lineWidth = 1;
    for (let y = 140; y < 700; y += 46) {
      ctx.beginPath();
      ctx.moveTo(70, y);
      ctx.lineTo(1210, y);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.tableEdge;
    ctx.lineWidth = 4;
    roundRectPath(ctx, 64, 90, 1152, 616, 18);
    ctx.stroke();
  }

  function drawWalls() {
    ctx.save();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (const w of WALLS) {
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const w of WALLS) {
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRamps(state) {
    for (const ramp of RAMPS) {
      ctx.save();
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineCap = 'round';
      ctx.lineWidth = 12;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      const segs = ramp.segments;
      ctx.moveTo(segs[0].x1, segs[0].y1);
      for (const s of segs) ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#9ff5e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(segs[0].x1, segs[0].y1);
      for (const s of segs) ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      // Mouth chevrons point the way in; the exit glows while a chain is armed.
      const armed = state.rampArmed[ramp.side] > state.time;
      ctx.fillStyle = armed ? '#9ff5e8' : 'rgba(159, 245, 232, 0.55)';
      ctx.font = `700 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('›', ramp.mouth.x + (ramp.side === 'left' ? 26 : -26), ramp.mouth.y);
      if (armed) {
        ctx.fillStyle = '#9ff5e8';
        ctx.fillText('RAMP', ramp.label.x, ramp.label.y);
      }
      ctx.restore();
    }
  }

  function drawLighthouse(state) {
    const lit = state.jackpotArmed ? 1 : 0.35 + 0.3 * (state.table > 1 ? 0.5 : 0);
    const glow = ctx.createRadialGradient(640, 118, 6, 640, 118, 120);
    glow.addColorStop(0, `rgba(255, 200, 90, ${0.55 * lit + 0.15})`);
    glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(640, 118, 120, 0, Math.PI * 2);
    ctx.fill();
    // Tower: a small striped lighthouse rising behind the bumper, lamp at the top.
    ctx.save();
    ctx.translate(640, 118);
    ctx.fillStyle = '#e8dcc3';
    ctx.beginPath();
    ctx.moveTo(-13, 30);
    ctx.lineTo(-8, -26);
    ctx.lineTo(8, -26);
    ctx.lineTo(13, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(-11, 8, 22, 9);
    ctx.fillStyle = '#2b2118';
    ctx.fillRect(-10, -34, 20, 10);
    ctx.fillStyle = lit > 0.5 ? '#fff3c4' : '#c9a227';
    ctx.beginPath();
    ctx.arc(0, -29, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBumpers(state) {
    for (let i = 0; i < BUMPERS.length; i += 1) {
      const b = BUMPERS[i];
      const flashed = state.time - (state.bumperFlash[i] ?? -99) < 0.15;
      const isLight = b.kind === 'lighthouse';
      ctx.save();
      if (flashed || (isLight && state.jackpotArmed)) {
        ctx.shadowColor = PALETTE.ball;
        ctx.shadowBlur = 22;
      }
      ctx.fillStyle = isLight ? PALETTE.copper : PALETTE.brass;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = flashed || (isLight && state.jackpotArmed) ? PALETTE.ballCore : (isLight ? '#f2ead8' : PALETTE.teal);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d2f45';
      ctx.font = `700 ${isLight ? 15 : 13}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.points), b.x, b.y);
      ctx.restore();
    }
    const buoy = buoyAt(state.table, state.time);
    if (buoy) {
      ctx.save();
      ctx.fillStyle = '#e5534b';
      ctx.beginPath();
      ctx.arc(buoy.x, buoy.y, buoy.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath();
      ctx.arc(buoy.x, buoy.y, buoy.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d2f45';
      ctx.font = '700 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('150', buoy.x, buoy.y);
      ctx.restore();
    }
  }

  function drawRollovers(state) {
    for (let i = 0; i < ROLLOVERS.length; i += 1) {
      const roll = ROLLOVERS[i];
      const lit = state.letters[i];
      const flashed = state.time - (state.rolloverFlash[i] ?? -99) < 0.3;
      ctx.save();
      if (lit || flashed) {
        ctx.shadowColor = PALETTE.ball;
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = lit ? PALETTE.ball : 'rgba(47, 179, 163, 0.35)';
      ctx.beginPath();
      ctx.arc(roll.x, roll.y, roll.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? '#1d2f45' : PALETTE.muted;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(roll.letter, roll.x, roll.y);
      ctx.restore();
    }
  }

  function drawSlingshots(state) {
    for (let i = 0; i < SLINGSHOTS.length; i += 1) {
      const s = SLINGSHOTS[i];
      const side = i === 0 ? 'left' : 'right';
      const flashed = state.time - (state.slingFlash[side] ?? -99) < 0.15;
      ctx.save();
      ctx.fillStyle = flashed ? PALETTE.ball : PALETTE.brass;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.lineTo(s.x1, s.y2 + (side === 'left' ? 26 : 26));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBalls(state) {
    for (const ball of state.balls) flameBall(ctx, ball.x, ball.y, ball.r, state.time);
    // The drain gap glows red while a ball is down low — the nearest threat, always visible.
    const low = state.balls.some((ball) => ball.y > 640);
    if (low) {
      const pulse = 0.25 + 0.2 * Math.sin(state.time * 6);
      ctx.fillStyle = `rgba(229, 83, 75, ${pulse.toFixed(2)})`;
      ctx.fillRect(600, 668, 80, 26);
    }
  }

  function drawHud(state, screen, best) {
    // Top row: balls left, score centre, table + ball right.
    ctx.save();
    text(ctx, 'BALLS', 96, 20, 13, PALETTE.muted, 'left', '600');
    const shown = BALLS_PER_GAME;
    const remaining = state.ballsLeft + state.balls.length;
    for (let i = 0; i < shown; i += 1) {
      lanternIcon(ctx, 118 + i * 30, 46, 22, i < remaining);
    }
    text(ctx, 'SCORE', 640, 20, 13, PALETTE.muted, 'center', '600');
    text(ctx, state.score.toLocaleString('en-US'), 640, 48, 40, PALETTE.text, 'center', '800');
    text(ctx, `BEST ${Math.max(best, state.score).toLocaleString('en-US')}`, 800, 30, 15, PALETTE.muted, 'left', '600');
    text(ctx, `TABLE ${state.table}`, 1184, 22, 16, PALETTE.text, 'right', '700');
    // The ball in play, clamped so the game-over screen never reads "BALL 4 / 3".
    const ballNumber = Math.min(BALLS_PER_GAME - state.ballsLeft + 1, BALLS_PER_GAME);
    text(ctx, `BALL ${ballNumber} / ${BALLS_PER_GAME}`, 1184, 46, 15, PALETTE.muted, 'right', '600');
    // Second row: bonus meter, LANTERN letters, multiplier.
    const bonusFrac = Math.min(state.bonus / 5000, 1);
    text(ctx, 'BONUS', 96, 72, 12, PALETTE.muted, 'left', '600');
    ctx.fillStyle = '#0a1626';
    roundRectPath(ctx, 150, 64, 130, 12, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.teal;
    if (bonusFrac > 0) {
      roundRectPath(ctx, 150, 64, 130 * bonusFrac, 12, 6);
      ctx.fill();
    }
    text(ctx, state.bonus.toLocaleString('en-US'), 288, 70, 13, PALETTE.text, 'left', '600');
    let lx = 640 - (ROLLOVERS.length * 26) / 2;
    for (let i = 0; i < ROLLOVERS.length; i += 1) {
      const lit = state.letters[i];
      text(ctx, ROLLOVERS[i].letter, lx + i * 26 + 13, 72, 19, lit ? PALETTE.ball : 'rgba(157, 179, 200, 0.45)', 'center', '800');
    }
    const mult = state.time < state.multiballUntil || state.time < state.stormUntil || state.rampChain >= 2;
    const multText = `x${Math.max(1, Math.min(4, (state.time < state.multiballUntil ? 2 : 1) * (state.time < state.stormUntil ? 2 : 1) * (state.rampChain >= 3 ? 4 : state.rampChain === 2 ? 2 : 1)))}`;
    text(ctx, multText, 1184, 72, 19, mult ? PALETTE.ball : PALETTE.muted, 'right', '800');
    if (state.time < state.stormUntil) text(ctx, 'STORM x2', 1080, 72, 13, '#9ff5e8', 'right', '700');
    else if (state.time < state.multiballUntil) text(ctx, 'MULTIBALL x2', 1080, 72, 13, PALETTE.ball, 'right', '700');
    ctx.restore();
  }

  function drawPopups(state) {
    // Oldest first: the earliest popup claims its spot, and a later popup that
    // would print on top of an already-placed one shifts down 24 px per
    // collision (recomputed every frame, so the shift follows the popups as
    // they rise and age out). Pure layout — state is never mutated.
    const placed = [];
    const live = [...state.popups].sort((a, b) => b.age - a.age);
    for (const popup of live) {
      const alpha = 1 - popup.age / 1.2;
      const baseY = popup.y - popup.age * 46;
      ctx.save();
      ctx.font = `800 17px ${FONT}`;
      const halfW = ctx.measureText(popup.text).width / 2;
      ctx.restore();
      let y = baseY;
      for (let guard = 0; guard <= placed.length; guard += 1) {
        const hit = placed.some((box) => Math.abs(y - box.y) < 17 && Math.abs(popup.x - box.x) < halfW + box.halfW);
        if (!hit) break;
        y += 24;
      }
      placed.push({ x: popup.x, y, halfW });
      ctx.save();
      ctx.globalAlpha = Math.max(alpha, 0);
      text(ctx, popup.text, popup.x, y, 17, PALETTE.ballCore, 'center', '800');
      ctx.restore();
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const left = state.banner.until - state.time;
    if (left <= 0) return;
    const alpha = Math.min(1, left / 0.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(7, 10, 28, 0.72)';
    roundRectPath(ctx, 390, 300, 500, 96, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    roundRectPath(ctx, 390, 300, 500, 96, 12);
    ctx.stroke();
    text(ctx, state.banner.text, 640, 330, 34, PALETTE.ball, 'center', '800');
    if (state.banner.sub) text(ctx, state.banner.sub, 640, 366, 16, PALETTE.text, 'center', '600');
    ctx.restore();
  }

  function dimOverlay(alpha) {
    ctx.fillStyle = `rgba(7, 10, 28, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10, 22, 38, 0.92)';
    roundRectPath(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    roundRectPath(ctx, x, y, w, h, 14);
    ctx.stroke();
  }

  function draw(state, screen, best) {
    drawBackground(state);
    drawTablePanel();
    drawWalls();
    drawRamps(state);
    drawLighthouse(state);
    drawBumpers(state);
    drawRollovers(state);
    drawSlingshots(state);
    for (const side of ['left', 'right']) drawFlipper(ctx, state.flippers[side]);
    drawBalls(state);
    drawHud(state, screen, best);
    drawPopups(state);
    // The world banner (TABLE up, BALL n, …) is for play; on the title screen it would
    // sit on top of the game's own heading, so it stays hidden there.
    if (screen !== SCREEN_TITLE) drawBanner(state);

    if (screen === SCREEN_TITLE) {
      dimOverlay(0.55);
      text(ctx, 'LANTERN TIDE', 640, 250, 74, PALETTE.ball, 'center', '800');
      text(ctx, 'a lighthouse pinball', 640, 306, 24, PALETTE.text, 'center', '600');
      text(ctx, 'Keep the lantern-flame ball alive. Light L-A-N-T-E-R-N, wake the lighthouse, win the jackpot.', 640, 348, 18, PALETTE.muted, 'center', '600');
      text(ctx, 'Z  or  ←  left flipper      /  or  →  right flipper      N  nudge      P  pause      R  restart', 640, 400, 17, PALETTE.text, 'center', '600');
      text(ctx, 'Press SPACE or click to start', 640, 452, 20, PALETTE.ballCore, 'center', '700');
      if (best > 0) text(ctx, `BEST ${best.toLocaleString('en-US')}`, 640, 496, 17, PALETTE.muted, 'center', '600');
    } else if (screen === SCREEN_PAUSED) {
      dimOverlay(0.5);
      text(ctx, 'PAUSED', 640, 330, 54, PALETTE.text, 'center', '800');
      text(ctx, 'P or Space to resume', 640, 384, 19, PALETTE.muted, 'center', '600');
    } else if (screen === SCREEN_OVER) {
      dimOverlay(0.6);
      panel(380, 220, 520, 280);
      text(ctx, 'GAME OVER', 640, 262, 44, PALETTE.danger, 'center', '800');
      text(ctx, state.lastDrainReason || 'The flame went out.', 640, 306, 18, PALETTE.text, 'center', '600');
      text(ctx, 'FINAL SCORE', 640, 344, 14, PALETTE.muted, 'center', '600');
      text(ctx, state.score.toLocaleString('en-US'), 640, 384, 52, PALETTE.ball, 'center', '800');
      text(ctx, `TABLE ${state.table}  ·  BEST ${Math.max(best, state.score).toLocaleString('en-US')}`, 640, 434, 17, PALETTE.text, 'center', '600');
      text(ctx, 'Press R or Space to play again', 640, 472, 17, PALETTE.ballCore, 'center', '700');
    }
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER };
}
