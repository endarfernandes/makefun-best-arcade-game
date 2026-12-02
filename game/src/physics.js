// Collision primitives, with no drawing and no browser in them. A ball is
// {x, y, vx, vy, r}. Walls are line segments, bumpers are circles, flippers are
// rotating capsules. All speeds are px/s, all angles radians (y down, so a positive
// angle turns clockwise on screen).

/** Circle vs line segment. Pushes the ball out and reflects the approaching part. */
export function collideSegment(ball, x1, y1, x2, y2, restitution) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((ball.x - x1) * dx + (ball.y - y1) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  let dist = Math.sqrt(nx * nx + ny * ny);
  if (dist >= ball.r) return false;
  if (dist === 0) {
    nx = 0;
    ny = -1;
    dist = 1;
  } else {
    nx /= dist;
    ny /= dist;
  }
  ball.x += nx * (ball.r - dist);
  ball.y += ny * (ball.r - dist);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const push = (1 + restitution) * vn;
    ball.vx -= push * nx;
    ball.vy -= push * ny;
  }
  return true;
}

/**
 * Circle vs circle. `kick` is a minimum outward speed the ball leaves with
 * (a pop bumper's kick; 0 for a plain wall circle). Returns true on a hit.
 */
export function collideCircle(ball, cx, cy, radius, restitution, kick) {
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  let dist = Math.sqrt(nx * nx + ny * ny);
  const min = radius + ball.r;
  if (dist >= min) return false;
  if (dist === 0) {
    nx = 0;
    ny = -1;
    dist = 1;
  } else {
    nx /= dist;
    ny /= dist;
  }
  ball.x += nx * (min - dist);
  ball.y += ny * (min - dist);
  const vn = ball.vx * nx + ball.vy * ny;
  // Leave with at least `kick` outward: a fast ball keeps its reflected speed when that
  // is higher, a slow or resting ball is kicked away at `kick`. (The first version of this
  // function double-counted the reflection and threw the ball out near 3x the kick.)
  if (vn < 0) {
    const reflected = -restitution * vn;
    const target = Math.max(reflected, kick);
    const delta = target - vn;
    ball.vx += delta * nx;
    ball.vy += delta * ny;
  } else if (vn < kick) {
    const delta = kick - vn;
    ball.vx += delta * nx;
    ball.vy += delta * ny;
  }
  return true;
}

/** A flipper: a capsule rotating about its pivot between a rest and an active angle. */
export function createFlipper(pivotX, pivotY, side, length, radius, restAngle, angularSpeed) {
  // Left flipper: rest below horizontal pointing right, active above it.
  // Right flipper: the mirror (rest points left-down, active left-up).
  const rest = side === 'left' ? restAngle : Math.PI - restAngle;
  const active = side === 'left' ? -restAngle : Math.PI + restAngle;
  const flipper = {
    pivotX,
    pivotY,
    side,
    length,
    radius,
    angle: rest,
    rest,
    active,
    angularSpeed,
    /** Radians per second this step (signed), for the surface velocity at contact. */
    omega: 0,
    /** Move the angle toward `active` when `held` is true, else toward `rest`. */
    update(dt, held) {
      const target = held ? this.active : this.rest;
      const before = this.angle;
      const step = this.angularSpeed * dt;
      if (this.angle < target) this.angle = Math.min(target, this.angle + step);
      else if (this.angle > target) this.angle = Math.max(target, this.angle - step);
      this.omega = (this.angle - before) / dt;
    },
    /** The tip's position at the current angle. */
    tip() {
      return {
        x: this.pivotX + this.length * Math.cos(this.angle),
        y: this.pivotY + this.length * Math.sin(this.angle),
      };
    },
  };
  return flipper;
}

/**
 * Ball vs flipper capsule. The contact point carries the flipper's surface velocity,
 * so a firing flipper really throws the ball; a falling flipper lets it roll off.
 * Returns true on a hit.
 */
export function collideFlipper(ball, flipper, restitution) {
  const tip = flipper.tip();
  const dx = tip.x - flipper.pivotX;
  const dy = tip.y - flipper.pivotY;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((ball.x - flipper.pivotX) * dx + (ball.y - flipper.pivotY) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = flipper.pivotX + dx * t;
  const cy = flipper.pivotY + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  let dist = Math.sqrt(nx * nx + ny * ny);
  const min = ball.r + flipper.radius;
  if (dist >= min) return false;
  if (dist === 0) {
    nx = 0;
    ny = -1;
    dist = 1;
  } else {
    nx /= dist;
    ny /= dist;
  }
  ball.x += nx * (min - dist);
  ball.y += ny * (min - dist);
  // Surface velocity at the contact point: omega x (contact - pivot).
  const rx = cx - flipper.pivotX;
  const ry = cy - flipper.pivotY;
  const svx = -flipper.omega * ry;
  const svy = flipper.omega * rx;
  const rvx = ball.vx - svx;
  const rvy = ball.vy - svy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const push = (1 + restitution) * vn;
    ball.vx -= push * nx;
    ball.vy -= push * ny;
  }
  return true;
}
