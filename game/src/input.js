// input.js — one job: keyboard (and click) state with edge detection.
// Actions fire within 3-5 frames of the press: responsiveness beats animation.
export function makeInput() {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys,
    pressed,
    // Movement vector from WASD / arrows, normalised.
    move() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    get sprint() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    get charging() {
      return keys.has('Space') || keys.has('KeyJ');
    },
    wasPressed(code) {
      return pressed.has(code);
    },
    endFrame() {
      pressed.clear();
    },
    attach(target) {
      target.addEventListener('keydown', (e) => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      target.addEventListener('keyup', (e) => keys.delete(e.code));
      target.addEventListener('blur', () => keys.clear());
    },
  };
  return input;
}
