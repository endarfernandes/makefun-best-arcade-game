// Keyboard and pointer input. Flippers are held keys; one-shot presses (start or restart,
// pause, mute, nudge) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_NUDGE = 8;
export const ACTION_RESTART = 16;

const LEFT_FLIP = new Set(['ArrowLeft', 'KeyA', 'KeyZ']);
const RIGHT_FLIP = new Set(['ArrowRight', 'KeyD', 'Slash']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const NUDGE = new Set(['KeyN', 'ShiftLeft', 'ShiftRight']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let leftFlip = false;
  let rightFlip = false;
  let actions = 0;
  let nudgeDirection = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT_FLIP.has(event.code)) leftFlip = true;
    else if (RIGHT_FLIP.has(event.code)) rightFlip = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (NUDGE.has(event.code)) {
      if (!event.repeat) {
        actions |= ACTION_NUDGE;
        nudgeDirection = leftFlip ? -1 : rightFlip ? 1 : 0;
      }
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_FLIP.has(event.code)) leftFlip = false;
    else if (RIGHT_FLIP.has(event.code)) rightFlip = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    leftFlip = false;
    rightFlip = false;
  });
  // Pointer: pressing the left half of the table fires the left flipper, the right half the
  // right one; a tap anywhere also confirms (start / restart) on the title and game-over screens.
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    if (event.clientX - rect.left < rect.width / 2) leftFlip = true;
    else rightFlip = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', (event) => {
    const rect = target.getBoundingClientRect();
    if (event.clientX - rect.left < rect.width / 2) leftFlip = false;
    else rightFlip = false;
  });
  target.addEventListener('pointercancel', () => {
    leftFlip = false;
    rightFlip = false;
  });

  return {
    /** True while the left flipper key (or the left half of the table) is held. */
    left() {
      return leftFlip;
    },
    /** True while the right flipper key (or the right half) is held. */
    right() {
      return rightFlip;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** -1, 0 or 1: which way the last nudge was aimed. */
    nudgeDirection() {
      return nudgeDirection;
    },
  };
}
