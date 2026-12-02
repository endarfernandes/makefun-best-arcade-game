// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
//
// Table layout (x right, y down, origin top-left):
//   Outer walls run x 70..1210, y 96..700. The lower walls slant in toward the flippers.
//   Flippers pivot at (520,620) and (760,620), length 100, rest 28 deg below horizontal.
//   The drain gap between the flipper tips at rest is 64 px; the ball is 20 px across.
//   Three pop bumpers sit mid-field, the lighthouse bumper crowns the top centre,
//   seven rollover sensors arc across the upper table (they spell L-A-N-T-E-R-N),
//   two ramps curve up the left and right sides, and the slingshots guard the inlanes.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = { radius: 10, gravity: 2600, maxSpeed: 1600, restitution: 0.55 };

export const FLIPPER = {
  length: 100,
  radius: 12,
  /** Rest angle below horizontal (radians); active is the mirror above it. */
  restAngle: 0.49,
  /** Radians per second the flipper sweeps when it fires or falls back. */
  angularSpeed: 24,
  restitution: 0.35,
};

export const BALLS_PER_GAME = 3;

export const BUMPER = { radius: 34, kick: 720, points: 100 };
export const LIGHTHOUSE = { x: 640, y: 145, radius: 42, points: 500 };
export const SLING = { kick: 520, points: 50 };
export const ROLLOVER = { radius: 17, points: 250 };
export const RAMP = { points: 500 };
export const SAVE_BONUS = 1000;
export const JACKPOT = 5000;
export const EXTRA_BALL_AT = 500000;
export const MULTIBALL_SECONDS = 30;

/** Score thresholds that raise the table: table = 1 + floor(score / TABLE_SCORE_STEP). */
export const TABLE_SCORE_STEP = 30000;
/** Extra ball speed per table above 1, as a fraction of gravity. */
export const TABLE_SPEED_PER = 0.07;
/** Flipper pivots move inward this far per table above 1, each side (px), capped. */
export const TABLE_GAP_SHRINK = 4;
export const TABLE_GAP_SHRINK_MAX = 12;

/** Seconds a ramp chain stays open; a second ramp inside it pays x2, a third x4. */
export const RAMP_CHAIN_SECONDS = 5;

export const PALETTE = {
  backdrop: '#070a1c',
  skyTop: '#0d1030',
  skyMid: '#14224e',
  skyLow: '#0f3a44',
  sea: '#0a2e38',
  table: '#12233a',
  tableEdge: '#8a6a3b',
  brass: '#c9a227',
  copper: '#b87333',
  teal: '#2fb3a3',
  tealDark: '#177a6e',
  wood: '#6b4a2b',
  woodDark: '#4a3220',
  lane: '#1d4d5e',
  ball: '#ffb52e',
  ballCore: '#fff3c4',
  text: '#f2ead8',
  muted: '#9db3c8',
  danger: '#e5534b',
  panel: '#101a2e',
  panelEdge: '#c9a227',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-tide.best';
