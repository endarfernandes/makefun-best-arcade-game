// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (fire the flipper under a falling ball), so the frame is what a short game really looks
// like and the same seed always gives the same frame. The wave scene stages a storm table
// at multiball first — score set to the table-3 threshold (the game's own rule raises the
// table), letters lit and the jackpot armed, one ball placed rising into the lighthouse so
// the jackpot fires through the real rules — then plays forward. Nothing here draws a frame
// the game did not play.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
// 8 s of storm-table multiball: long enough for the jackpot to fire and the frame to fill,
// short enough that the score stays under 90,000 (table 4 would end the storm).
const WAVE_SECONDS = 8;
const END_PLAY_SECONDS = 60;
const END_LIMIT_SECONDS = 600;

/**
 * Fire the flipper under a falling ball. `threshold` is how low the ball must be before the
 * pilot reacts: low (520) for a careful player, high (625) for a hurried one who is usually
 * too late. One flipper only: firing both when the ball is over the drain gap shoves it
 * down the gap (measured: a both-flippers pilot loses all 3 balls in 26 s; the one-flipper
 * pilot survives with ~3,600 points).
 */
function pilot(state, threshold) {
  const input = { left: false, right: false, nudge: false, nudgeDir: 0 };
  for (const ball of state.balls) {
    if (ball.vy > 0 && ball.y > threshold) {
      if (ball.x < 640) input.left = true;
      else input.right = true;
    }
  }
  return input;
}

function playFor(world, seconds, threshold) {
  let events = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    events = world.step(pilot(world.state, threshold), false);
    if (events & EVENT_OVER) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step({ left: false, right: false, nudge: false, nudgeDir: 0 }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    // Storm table 3: the score threshold raises the table through the game's own rule.
    world.state.score = 60000;
    world.step({ left: false, right: false, nudge: false, nudgeDir: 0 }, false);
    // Light LANTERN and arm the jackpot, then put the ball rising into the lighthouse:
    // the jackpot fires through the real rules and starts multiball.
    world.state.letters = world.state.letters.map(() => true);
    world.state.jackpotArmed = true;
    const ball = world.state.balls[0];
    if (ball) {
      ball.x = 640;
      ball.y = 200;
      ball.vx = 0;
      ball.vy = -150;
    }
    playFor(world, WAVE_SECONDS, 520);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A game played well, then lost: careful play first, so the final score is a real
    // one, then the flippers stay down and the balls drain for the game-over screen.
    playFor(world, END_PLAY_SECONDS, 520);
    if (!world.state.gameOver) {
      for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
        if (world.step({ left: false, right: false, nudge: false, nudgeDir: 0 }, false) & EVENT_OVER) break;
      }
    }
    const over = world.state.gameOver;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  playFor(world, PLAY_SECONDS, 520);
  const over = world.state.gameOver;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
