// The table itself: every wall, bumper, rollover, ramp rail and slingshot, as numbers.
// No drawing and no browser here — the renderer reads this and paints it, the world
// reads it and collides with it. Angles are radians, y down, so a positive angle turns
// clockwise on screen. All coordinates are in the 1280x720 logical field from config.js.
import { BUMPER, FIELD, FLIPPER, LIGHTHOUSE, RAMP, ROLLOVER, SLING, TABLE_GAP_SHRINK, TABLE_GAP_SHRINK_MAX } from './config.js';

/** The y a ball's centre must pass for the ball to be drained (below the flippers). */
export const DRAIN_Y = 700;

/**
 * Where a fresh ball enters play: at the foot of the plunger lane on the right, shot straight
 * up. The curved wall at the top-right (see WALLS) bends it left into the field, the way a
 * real plunger lane does. The first spawn sent the ball down the right side and it drained
 * in seconds without ever scoring.
 */
export const SPAWN = { x: 1185, y: 540, vx: 0, vy: -1500 };

/** A wall is a segment the ball bounces off. Restitution is the wall's own liveliness. */
function wall(x1, y1, x2, y2, restitution = 0.55) {
  return { x1, y1, x2, y2, restitution };
}

/** Sample an arc into short wall segments: centre (cx, cy), radius r, angles a0..a1. */
function arcSegments(cx, cy, r, a0, a1) {
  const segments = [];
  const steps = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 0.2));
  let px = cx + r * Math.cos(a0);
  let py = cy + r * Math.sin(a0);
  for (let i = 1; i <= steps; i += 1) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    segments.push(wall(px, py, x, y, 0.6));
    px = x;
    py = y;
  }
  return segments;
}

// ---- Static geometry (the same on every table) ----

/** Outer walls: top, sides, and the two lower slants that deliver the ball onto the flippers.
 * The top-right corner is a curved plunger wall: a ball shot up the right lane hits it and is
 * bent left into the field instead of falling straight back down the lane. */
export const WALLS = [
  wall(70, 96, 1055, 96, 0.6),
  ...arcSegments(1055, 255, 155, -Math.PI / 2, 0),
  wall(70, 96, 70, 540, 0.55),
  wall(1210, 255, 1210, 540, 0.55),
  wall(70, 540, 512, 600, 0.5),
  wall(1210, 540, 768, 600, 0.5),
  // The lower slants are steep enough (60 px over 442) that the ball rolls back to the
  // flippers in about a second instead of creeping along a near-flat shelf.
];

/** Pop bumpers: three mid-field, plus the lighthouse bumper crowning the top centre. */
export const BUMPERS = [
  { x: 400, y: 310, r: BUMPER.radius, kick: BUMPER.kick, points: BUMPER.points, kind: 'pop' },
  { x: 640, y: 280, r: BUMPER.radius, kick: BUMPER.kick, points: BUMPER.points, kind: 'pop' },
  { x: 880, y: 310, r: BUMPER.radius, kick: BUMPER.kick, points: BUMPER.points, kind: 'pop' },
  { x: LIGHTHOUSE.x, y: LIGHTHOUSE.y, r: LIGHTHOUSE.radius, kick: 800, points: LIGHTHOUSE.points, kind: 'lighthouse' },
];

/** The seven rollover sensors, left to right, spelling L-A-N-T-E-R-N. */
export const ROLLOVERS = [
  { x: 340, y: 245, r: ROLLOVER.radius, letter: 'L' },
  { x: 440, y: 220, r: ROLLOVER.radius, letter: 'A' },
  { x: 540, y: 205, r: ROLLOVER.radius, letter: 'N' },
  { x: 640, y: 212, r: ROLLOVER.radius, letter: 'T' },
  { x: 740, y: 205, r: ROLLOVER.radius, letter: 'E' },
  { x: 840, y: 220, r: ROLLOVER.radius, letter: 'R' },
  { x: 940, y: 245, r: ROLLOVER.radius, letter: 'N' },
];

/**
 * The two tide ramps: C-shaped rails hugging the left and right walls, mouth at the bottom,
 * exit at the top. A fast ball that enters the mouth rides the rail around and out the exit.
 * Each ramp also carries its mouth/exit sensor circles, used for the ramp-chain scoring.
 */
function makeRamp(side) {
  const cx = side === 'left' ? 255 : 1025;
  // Left: angles 1.92 -> 5.21 rad (mouth low, through west, exit high). Right: the mirror
  // (a point at angle a on the left maps to angle PI - a on the right), so the arc bulges east.
  const a0 = side === 'left' ? 1.92 : Math.PI - 5.21;
  const a1 = side === 'left' ? 5.21 : Math.PI - 1.92;
  const segments = arcSegments(cx, 395, 135, a0, a1);
  const mouth = side === 'left' ? { x: 209, y: 522 } : { x: 1071, y: 522 };
  const exit = side === 'left' ? { x: 318, y: 276 } : { x: 962, y: 276 };
  // The "RAMP" label sits above the arc's crown, clear of the rollover row below it.
  const label = { x: cx, y: 228 };
  return { side, segments, mouth: { ...mouth, r: 30 }, exit: { ...exit, r: 30 }, label };
}

export const RAMPS = [makeRamp('left'), makeRamp('right')];

/** Slingshots: the angled faces above the inlanes. `nx, ny` is the unit normal into the field.
 * They sit high enough that a ball can pass between a slingshot's lower end and its flipper
 * (56 px of free space for a 20 px ball) — the first placement sealed that gap and the ball
 * could never reach the flippers at all. */
export const SLINGSHOTS = [
  { x1: 430, y1: 500, x2: 500, y2: 555, nx: 0.62, ny: -0.79, kick: SLING.kick, points: SLING.points },
  { x1: 850, y1: 500, x2: 780, y2: 555, nx: -0.62, ny: -0.79, kick: SLING.kick, points: SLING.points },
];

/** Every wall segment the ball can touch, ramps included, in one list for the world. */
export const ALL_WALLS = [...WALLS, ...RAMPS.flatMap((ramp) => ramp.segments)];

// ---- Per-table variation ----

/**
 * Flipper pivots for a table: higher tables pull the pivots inward, narrowing the drain gap.
 * Table 1: (520,620) / (760,620), 64 px between the tips at rest. Each table above 1 moves
 * each pivot inward by TABLE_GAP_SHRINK px, capped at TABLE_GAP_SHRINK_MAX.
 */
export function flipperPivots(table) {
  const shrink = Math.min(TABLE_GAP_SHRINK * Math.max(0, table - 1), TABLE_GAP_SHRINK_MAX);
  return {
    left: { x: 520 + shrink, y: 620 },
    right: { x: 760 - shrink, y: 620 },
  };
}

/** The moving buoy, live from table 2: a bumper circling the mid-field on a fixed period. */
export function buoyAt(table, time) {
  if (table < 2) return null;
  const period = 3.2;
  const phase = (time % period) / period;
  return {
    x: 640 + 160 * Math.sin(phase * Math.PI * 2),
    y: 420 + 26 * Math.sin(phase * Math.PI * 4),
    r: 26,
    kick: 600,
    points: 150,
    kind: 'buoy',
  };
}

/** The storm wind, live from table 3: a sideways push that breathes in and out. */
export function windAccel(table, time) {
  if (table < 3) return 0;
  const amp = Math.min(60 + 40 * (table - 3), 220);
  return amp * Math.sin(time * 0.9);
}

/** True while `table` is a storm table (every 3rd): timed bonus, points doubled. */
export function isStormTable(table) {
  return table % 3 === 0;
}

export { FIELD, FLIPPER, RAMP };
