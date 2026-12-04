// Keyboard and mouse input for Stellar Cartographer.
// Tracks held keys, edge-triggered presses, and the mouse position in canvas
// coordinates. The ship can be steered with WASD or arrows; the mouse steers
// too when its button is held (click-to-thrust toward the cursor).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, inside: false };
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this.mouse.inside = true;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.down = true;
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
  }

  held(...keys) {
    return keys.some((k) => this.keys.has(k));
  }

  // True only on the frame the key went down.
  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  get thrust() {
    return this.held('w', 'arrowup');
  }

  get reverse() {
    return this.held('s', 'arrowdown');
  }

  get turnLeft() {
    return this.held('a', 'arrowleft');
  }

  get turnRight() {
    return this.held('d', 'arrowright');
  }

  get scan() {
    return this.held('e') || this.held(' ');
  }

  // Restart / confirm actions.
  get restart() {
    return this.wasPressed('r', 'enter');
  }

  get anyKey() {
    return this.keys.size > 0 || this.mouse.down;
  }

  // Call at the end of each frame so presses do not linger.
  endFrame() {
    this.pressed.clear();
  }
}
