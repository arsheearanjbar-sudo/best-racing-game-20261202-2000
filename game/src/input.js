// Emberline GP — keyboard and mouse. Arrows or WASD drive, Space is the handbrake,
// R resets the car to the track, P pauses, M mutes, Enter starts. The mouse only ever
// clicks the title screen's track and car cards.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = null;
    this.pressed = new Set();
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('click', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.clicked = {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  /** The driving input for this frame, from the keys held down. */
  drive() {
    const k = this.keys;
    const up = k.has('arrowup') || k.has('w');
    const down = k.has('arrowdown') || k.has('s');
    const left = k.has('arrowleft') || k.has('a');
    const right = k.has('arrowright') || k.has('d');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: k.has(' '),
    };
  }

  /** True once for a key pressed since the last call. */
  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  /** The mouse click since the last call, or null; consuming it clears it. */
  takeClick() {
    const click = this.clicked;
    this.clicked = null;
    return click;
  }

  endFrame() {
    this.pressed.clear();
  }
}
