/**
 * Input management foundation for keyboard and pointer interactions.
 * Gameplay bindings will be connected in later milestones.
 */
export class InputManager {
  constructor(targetElement) {
    this.target = targetElement;
    this.keysDown = new Set();
    this.justPressed = new Set();
    this.pointer = {
      x: 0,
      y: 0,
      isDown: false,
      active: false,
    };

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);

    window.addEventListener("keydown", this._handleKeyDown);
    window.addEventListener("keyup", this._handleKeyUp);
    window.addEventListener("blur", this._handleBlur);

    if (this.target) {
      this.target.addEventListener("pointermove", this._handlePointerMove);
      this.target.addEventListener("pointerdown", this._handlePointerDown);
      window.addEventListener("pointerup", this._handlePointerUp);
    }
  }

  isKeyDown(code) {
    return this.keysDown.has(code);
  }

  wasKeyPressed(code) {
    return this.justPressed.has(code);
  }

  endFrame() {
    this.justPressed.clear();
  }

  _handleKeyDown(event) {
    if (!this.keysDown.has(event.code)) {
      this.justPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _handleKeyUp(event) {
    this.keysDown.delete(event.code);
  }

  _handlePointerMove(event) {
    const rect = this.target.getBoundingClientRect();
    this.pointer.x = event.clientX - rect.left;
    this.pointer.y = event.clientY - rect.top;
    this.pointer.active = true;
  }

  _handlePointerDown(event) {
    this._handlePointerMove(event);
    this.pointer.isDown = true;
  }

  _handlePointerUp() {
    this.pointer.isDown = false;
  }

  _handleBlur() {
    this.keysDown.clear();
    this.justPressed.clear();
    this.pointer.isDown = false;
  }

  dispose() {
    window.removeEventListener("keydown", this._handleKeyDown);
    window.removeEventListener("keyup", this._handleKeyUp);
    window.removeEventListener("blur", this._handleBlur);

    if (this.target) {
      this.target.removeEventListener("pointermove", this._handlePointerMove);
      this.target.removeEventListener("pointerdown", this._handlePointerDown);
      window.removeEventListener("pointerup", this._handlePointerUp);
    }
  }
}
