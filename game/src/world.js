// The game itself: state, fixed-step simulation, scoring, tables, multiball, storm.
// No drawing and no browser here — the renderer paints `state`, the loop feeds it input.
// One call to step() advances the world by exactly one STEP (1/60 s), run as several
// substeps (see step(): the count follows the fastest thing on the table, so a fast ball
// or flipper tip cannot tunnel through a wall between collision checks).
import {
  BALL,
  BALLS_PER_GAME,
  BUMPER,
  EXTRA_BALL_AT,
  FLIPPER,
  JACKPOT,
  LIGHTHOUSE,
  MULTIBALL_SECONDS,
  RAMP,
  RAMP_CHAIN_SECONDS,
  SAVE_BONUS,
  SLING,
  STEP,
  TABLE_SCORE_STEP,
  TABLE_SPEED_PER,
} from './config.js';
import { collideCircle, collideFlipper, collideSegment, createFlipper } from './physics.js';
import {
  ALL_WALLS,
  BUMPERS,
  DRAIN_Y,
  RAMPS,
  ROLLOVERS,
  SLINGSHOTS,
  SPAWN,
  buoyAt,
  flipperPivots,
  isStormTable,
  windAccel,
} from './table.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1; // any scoring hit (a sound plays)
export const EVENT_ROLLOVER = 2;
export const EVENT_RAMP = 4;
export const EVENT_JACKPOT = 8;
export const EVENT_MULTIBALL = 16;
export const EVENT_EXTRA_BALL = 32;
export const EVENT_SAVE = 64;
export const EVENT_DRAIN = 128;
export const EVENT_OVER = 256;
export const EVENT_TABLE = 512;
export const EVENT_STORM = 1024;
export const EVENT_FLIP = 2048;

/** Seconds a ball may sit nearly still before the watchdog frees it. */
const STUCK_SECONDS = 2.5;
/** Below this speed (px/s) a lone ball counts as stuck. */
const STUCK_SPEED = 8;
/** A rollover or bumper cannot pay twice within this window. */
const HIT_COOLDOWN = 0.12;
/** How far below the flippers a ball must get to count as a near-drain. */
const DANGER_Y = 680;
/** A ball is back to safety above this line. */
const SAFE_Y = 600;
/** A ramp entry needs this much upward speed to count. */
const RAMP_MIN_SPEED = 450;
/** Nudge: impulse, and the seconds before it can be used again. */
const NUDGE_VX = 170;
const NUDGE_VY = -90;
const NUDGE_COOLDOWN = 1;
/** Storm tables give a timed bonus of this many seconds. */
const STORM_SECONDS = 20;

/**
 * Multiplier: multiball doubles, a storm doubles, a ramp chain doubles (2 in a row) or
 * quadruples (3 in a row); the total never passes x4, which is what the HUD shows.
 */
function currentMultiplier(state) {
  let mult = 1;
  if (state.time < state.multiballUntil) mult *= 2;
  if (state.time < state.stormUntil) mult *= 2;
  if (state.rampChain >= 3) mult *= 4;
  else if (state.rampChain === 2) mult *= 2;
  return Math.min(mult, 4);
}

export function createWorld(random) {
  const state = {
    score: 0,
    bonus: 0,
    table: 1,
    tableTime: 0,
    time: 0,
    ballsLeft: BALLS_PER_GAME,
    balls: [],
    flippers: null,
    letters: ROLLOVERS.map(() => false),
    jackpotArmed: false,
    multiballUntil: 0,
    stormUntil: 0,
    extraBallAwarded: false,
    rampChain: 0,
    rampChainTimer: 0,
    rampArmed: { left: 0, right: 0 },
    popups: [],
    banner: null,
    lastDrainReason: '',
    gameOver: false,
    wasLow: false,
    stuckTimer: 0,
    stuckCount: 0,
    nudgeCooldown: 0,
    slingFlash: { left: 0, right: 0 },
    bumperFlash: {},
    rolloverFlash: {},
    lighthouseFlash: 0,
  };

  function makeFlippers() {
    const pivots = flipperPivots(state.table);
    return {
      left: createFlipper(pivots.left.x, pivots.left.y, 'left', FLIPPER.length, FLIPPER.radius, FLIPPER.restAngle, FLIPPER.angularSpeed),
      right: createFlipper(pivots.right.x, pivots.right.y, 'right', FLIPPER.length, FLIPPER.radius, FLIPPER.restAngle, FLIPPER.angularSpeed),
    };
  }

  function showBanner(text, sub, seconds) {
    state.banner = { text, sub: sub ?? '', until: state.time + seconds };
  }

  function addPopup(x, y, text) {
    state.popups.push({ x, y, text, age: 0 });
    if (state.popups.length > 12) state.popups.shift();
  }

  /** Score `base` points at (x, y): the multiplier applies, a tenth is banked as bonus. */
  function addPoints(base, x, y, label) {
    const points = base * currentMultiplier(state);
    state.score += points;
    state.bonus += Math.floor(base / 10);
    addPopup(x, y, `+${points.toLocaleString('en-US')}${label ? ` ${label}` : ''}`);
    return points;
  }

  function serveBall() {
    if (state.ballsLeft <= 0) return false;
    state.ballsLeft -= 1;
    state.balls.push({ x: SPAWN.x, y: SPAWN.y, vx: SPAWN.vx, vy: SPAWN.vy, r: BALL.radius });
    state.wasLow = false;
    state.stuckTimer = 0;
    return true;
  }

  function startMultiball() {
    state.multiballUntil = state.time + MULTIBALL_SECONDS;
    serveBall();
    showBanner('MULTIBALL', 'two balls — every point x2 for 30 s', 2.5);
    return EVENT_MULTIBALL;
  }

  function reset() {
    state.score = 0;
    state.bonus = 0;
    state.table = 1;
    state.tableTime = 0;
    state.time = 0;
    state.ballsLeft = BALLS_PER_GAME;
    state.balls = [];
    state.flippers = makeFlippers();
    state.letters = ROLLOVERS.map(() => false);
    state.jackpotArmed = false;
    state.multiballUntil = 0;
    state.stormUntil = 0;
    state.extraBallAwarded = false;
    state.rampChain = 0;
    state.rampChainTimer = 0;
    state.rampArmed = { left: 0, right: 0 };
    state.popups = [];
    state.banner = null;
    state.lastDrainReason = '';
    state.gameOver = false;
    state.wasLow = false;
    state.stuckTimer = 0;
    state.stuckCount = 0;
    state.nudgeCooldown = 0;
    state.slingFlash = { left: 0, right: 0 };
    state.bumperFlash = {};
    state.rolloverFlash = {};
    state.lighthouseFlash = 0;
    serveBall();
    showBanner('LANTERN TIDE', 'keep the flame alive — Z / Left, / Right to flip', 3);
  }

  /** One half-step of physics for a single ball. Returns events raised by this ball. */
  function stepBall(ball, dt, input, events) {
    const gravity = BALL.gravity * (1 + TABLE_SPEED_PER * (state.table - 1));
    ball.vy += gravity * dt;
    ball.vx += windAccel(state.table, state.time) * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.vy > BALL.maxSpeed) ball.vy = BALL.maxSpeed;
    if (ball.vx > BALL.maxSpeed) ball.vx = BALL.maxSpeed;
    else if (ball.vx < -BALL.maxSpeed) ball.vx = -BALL.maxSpeed;

    for (const wall of ALL_WALLS) collideSegment(ball, wall.x1, wall.y1, wall.x2, wall.y2, wall.restitution);

    // Bumpers (the moving buoy joins them from table 2).
    const buoy = buoyAt(state.table, state.time);
    const targets = buoy ? [...BUMPERS, buoy] : BUMPERS;
    for (let i = 0; i < targets.length; i += 1) {
      const bumper = targets[i];
      const last = state.bumperFlash[i] ?? -99;
      if (collideCircle(ball, bumper.x, bumper.y, bumper.r, BALL.restitution, bumper.kick)) {
        if (state.time - last > HIT_COOLDOWN) {
          state.bumperFlash[i] = state.time;
          if (bumper.kind === 'lighthouse') {
            state.lighthouseFlash = state.time;
            if (state.jackpotArmed) {
              state.jackpotArmed = false;
              state.letters = ROLLOVERS.map(() => false);
              addPoints(JACKPOT, bumper.x, bumper.y - 50, 'JACKPOT');
              events |= EVENT_JACKPOT | EVENT_HIT;
              events |= startMultiball();
            } else {
              addPoints(bumper.points, bumper.x, bumper.y - 50, '');
              events |= EVENT_HIT;
            }
          } else {
            addPoints(bumper.points, bumper.x, bumper.y - bumper.r - 8, '');
            events |= EVENT_HIT;
          }
        }
      }
    }

    // Flippers.
    for (const side of ['left', 'right']) {
      const flipper = state.flippers[side];
      if (collideFlipper(ball, flipper, FLIPPER.restitution)) {
        if (ball.y > DANGER_Y - 20 && state.wasLow) {
          state.wasLow = false;
          addPoints(SAVE_BONUS, ball.x, ball.y - 24, 'NEAR-DRAIN SAVE');
          events |= EVENT_SAVE | EVENT_HIT;
        }
        events |= EVENT_FLIP;
      }
    }

    // Slingshots: the face kicks the ball back up the table.
    for (let i = 0; i < SLINGSHOTS.length; i += 1) {
      const sling = SLINGSHOTS[i];
      const side = i === 0 ? 'left' : 'right';
      if (collideSegment(ball, sling.x1, sling.y1, sling.x2, sling.y2, 0.4)) {
        if (state.time - (state.slingFlash[side] ?? -99) > HIT_COOLDOWN) {
          state.slingFlash[side] = state.time;
          ball.vx += sling.nx * sling.kick;
          ball.vy += sling.ny * sling.kick;
          addPoints(sling.points, ball.x, ball.y - 20, '');
          events |= EVENT_HIT;
        }
      }
    }

    // Rollovers: lighting one spells LANTERN; all seven arms the lighthouse jackpot.
    for (let i = 0; i < ROLLOVERS.length; i += 1) {
      const roll = ROLLOVERS[i];
      const dx = ball.x - roll.x;
      const dy = ball.y - roll.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < roll.r + ball.r && !state.letters[i]) {
        state.letters[i] = true;
        state.rolloverFlash[i] = state.time;
        addPoints(250, roll.x, roll.y - 24, roll.letter);
        events |= EVENT_ROLLOVER | EVENT_HIT;
        if (state.letters.every(Boolean) && !state.jackpotArmed) {
          state.jackpotArmed = true;
          showBanner('LANTERN LIT', 'hit the lighthouse for the jackpot', 2.5);
          events |= EVENT_JACKPOT;
        }
      }
    }

    // Ramps: a fast upward entry arms the ramp; reaching the exit pays the chain.
    for (const ramp of RAMPS) {
      const mdx = ball.x - ramp.mouth.x;
      const mdy = ball.y - ramp.mouth.y;
      if (Math.sqrt(mdx * mdx + mdy * mdy) < ramp.mouth.r + ball.r) {
        const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        if (ball.vy < -50 && speed > RAMP_MIN_SPEED && state.rampArmed[ramp.side] <= state.time) {
          state.rampArmed[ramp.side] = state.time + 2.5;
        }
      }
      const edx = ball.x - ramp.exit.x;
      const edy = ball.y - ramp.exit.y;
      if (state.rampArmed[ramp.side] > state.time && Math.sqrt(edx * edx + edy * edy) < ramp.exit.r + ball.r) {
        state.rampArmed[ramp.side] = 0;
        state.rampChain += 1;
        state.rampChainTimer = RAMP_CHAIN_SECONDS;
        const chainMult = state.rampChain >= 3 ? 4 : state.rampChain === 2 ? 2 : 1;
        const points = RAMP.points * chainMult;
        state.score += points;
        state.bonus += Math.floor(RAMP.points / 10);
        addPopup(ramp.exit.x, ramp.exit.y - 24, `+${points.toLocaleString('en-US')} RAMP x${chainMult}`);
        events |= EVENT_RAMP | EVENT_HIT;
      }
    }

    if (ball.y > DANGER_Y) state.wasLow = true;
    else if (ball.y < SAFE_Y) state.wasLow = false;
    return events;
  }

  /**
   * Advance the world one fixed step. `input` is { left, right, nudge, nudgeDir }.
   * In attract mode the flippers fire themselves and drained balls are served again forever.
   * Returns an EVENT_* bitmask for this step.
   */
  function step(input, attract) {
    let events = EVENT_NONE;
    if (state.gameOver && !attract) return events;
    state.time += STEP;
    state.tableTime += STEP;

    // Storm tables: a 20 s timed bonus from the moment the table starts.
    if (isStormTable(state.table) && state.stormUntil <= state.time && state.tableTime < STORM_SECONDS) {
      if (state.stormUntil === 0 || state.time - state.stormUntil > STORM_SECONDS) {
        state.stormUntil = state.time + STORM_SECONDS;
        showBanner(`STORM TABLE ${state.table}`, '20 s — every point x2', 2.5);
        events |= EVENT_STORM;
      }
    }
    if (state.rampChainTimer > 0) {
      state.rampChainTimer -= STEP;
      if (state.rampChainTimer <= 0) state.rampChain = 0;
    }
    if (state.nudgeCooldown > 0) state.nudgeCooldown -= STEP;

    const held = attract
      ? { left: false, right: false }
      : { left: !!input.left, right: !!input.right };
    if (attract && state.balls.length > 0) {
      const ball = state.balls[0];
      if (ball.vy > 0 && ball.y > 520) {
        if (ball.x < 640) held.left = true;
        else held.right = true;
      }
    }
    if (!attract && input.nudge && state.nudgeCooldown <= 0) {
      state.nudgeCooldown = NUDGE_COOLDOWN;
      const dir = input.nudgeDir || 0;
      for (const ball of state.balls) {
        ball.vx += dir * NUDGE_VX;
        ball.vy += NUDGE_VY;
      }
    }

    // The ball and the flipper tips move fast enough to jump clean through a wall in one
    // step (tunnelling: a 1,500 px/s ball covers 25 px per step, more than its radius), so
    // the step is split into substeps small enough that nothing moves more than ~8 px per
    // substep. The count follows the fastest thing on the table — a ball, or a rising
    // flipper tip at 24 rad/s × 100 px = 2,400 px/s.
    let vmax = 0;
    for (const ball of state.balls) {
      vmax = Math.max(vmax, Math.hypot(ball.vx, ball.vy));
    }
    if (state.flippers.left.omega !== 0 || state.flippers.right.omega !== 0) {
      vmax = Math.max(vmax, 2400);
    }
    const substeps = Math.max(2, Math.min(16, Math.ceil((vmax * STEP) / 8)));
    for (let sub = 0; sub < substeps; sub += 1) {
      const dt = STEP / substeps;
      state.flippers.left.update(dt, held.left);
      state.flippers.right.update(dt, held.right);
      for (const ball of [...state.balls]) {
        events = stepBall(ball, dt, input, events);
      }
    }

    // Drains.
    const drained = state.balls.filter((ball) => ball.y > DRAIN_Y);
    if (drained.length > 0) {
      for (const ball of drained) {
        state.lastDrainReason = ball.x < 640 ? 'DRAINED — left side' : 'DRAINED — right side';
        const index = state.balls.indexOf(ball);
        if (index >= 0) state.balls.splice(index, 1);
      }
      events |= EVENT_DRAIN;
      if (state.bonus > 0) {
        addPopup(640, 660, `END-OF-BALL BONUS +${state.bonus.toLocaleString('en-US')}`);
        state.score += state.bonus;
        state.bonus = 0;
      }
      if (state.balls.length === 0) {
        if (attract) {
          // Attract mode never runs out of demo balls.
          state.ballsLeft = Math.max(state.ballsLeft, 1);
          serveBall();
        } else if (state.ballsLeft > 0) {
          serveBall();
          showBanner(`BALL ${BALLS_PER_GAME - state.ballsLeft + 1}`, '', 1.5);
        } else {
          state.gameOver = true;
          events |= EVENT_OVER;
        }
      }
    }

    // Table up: score thresholds raise the table, with a banner and new hazards.
    const nextTable = 1 + Math.floor(state.score / TABLE_SCORE_STEP);
    if (nextTable > state.table) {
      state.table = nextTable;
      state.tableTime = 0;
      state.stormUntil = 0;
      state.flippers = makeFlippers();
      const sub = state.table === 2 ? 'a moving buoy joins the table'
        : state.table === 3 ? 'storm wind pushes the ball'
        : isStormTable(state.table) ? 'storm table — 20 s bonus x2'
        : 'faster ball, narrower drain';
      showBanner(`TABLE ${state.table}`, sub, 2.5);
      events |= EVENT_TABLE;
    }

    // Extra ball at 500,000, once per game.
    if (!state.extraBallAwarded && state.score >= EXTRA_BALL_AT) {
      state.extraBallAwarded = true;
      state.ballsLeft += 1;
      showBanner('EXTRA BALL', '500,000 — one more lantern', 2.5);
      events |= EVENT_EXTRA_BALL;
    }

    // Watchdog: a lone ball that sits still is freed with a deterministic nudge.
    if (state.balls.length === 1) {
      const ball = state.balls[0];
      const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      if (speed < STUCK_SPEED) {
        state.stuckTimer += STEP;
        if (state.stuckTimer > STUCK_SECONDS) {
          state.stuckTimer = 0;
          state.stuckCount += 1;
          ball.vx = state.stuckCount % 2 === 0 ? 260 : -260;
          ball.vy = -420;
        }
      } else {
        state.stuckTimer = 0;
      }
    }

    // Popups age out; the banner clears itself.
    for (const popup of state.popups) popup.age += STEP;
    state.popups = state.popups.filter((popup) => popup.age < 1.2);
    if (state.banner && state.time > state.banner.until) state.banner = null;

    return events;
  }

  reset();
  return { state, step, reset, serveBall, multiplier: () => currentMultiplier(state) };
}
