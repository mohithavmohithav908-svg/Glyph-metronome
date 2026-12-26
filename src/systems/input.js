const PREVENTED_GAMEPLAY_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "Tab",
]);

/**
 * Input management for keyboard and pointer interactions.
 * Tracks edge-safe dragging on window, converts pointer coordinates into logical
 * canvas space, and prevents accidental browser scrolling/selection during play.
 */
export class InputManager {
  constructor(targetElement, { screenToWorld } = {}) {
    this.target = targetElement;
    this.screenToWorld = screenToWorld ?? ((x, y) => ({ x, y }));
    this.gameplayActive = false;

    this.keysDown = new Set();
    this.justPressed = new Set();

    this.pointer = {
      id: null,
      clientX: 0,
      clientY: 0,
      x: 0,
      y: 0,
      isDown: false,
      justPressed: false,
      justReleased: false,
      active: false,
    };

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handlePointerCancel = this._handlePointerCancel.bind(this);
    this._handleContextMenu = this._handleContextMenu.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);

    window.addEventListener("keydown", this._handleKeyDown);
    window.addEventListener("keyup", this._handleKeyUp);
    window.addEventListener("pointermove", this._handlePointerMove);
    window.addEventListener("pointerup", this._handlePointerUp);
    window.addEventListener("pointercancel", this._handlePointerCancel);
    window.addEventListener("blur", this._handleBlur);
    document.addEventListener("visibilitychange", this._handleVisibilityChange);

    if (this.target) {
      this.target.addEventListener("pointerdown", this._handlePointerDown);
      this.target.addEventListener("contextmenu", this._handleContextMenu);
    }
  }

  setGameplayActive(active) {
    const nextActive = Boolean(active);
    if (this.gameplayActive === nextActive) return;

    this.gameplayActive = nextActive;
    if (!nextActive) {
      this.clearTransientInputs();
    }
  }

  clearTransientInputs() {
    this.keysDown.clear();
    this.justPressed.clear();
    this.pointer.id = null;
    this.pointer.isDown = false;
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
  }

  isKeyDown(code) {
    return this.keysDown.has(code);
  }

  wasKeyPressed(code) {
    return this.justPressed.has(code);
  }

  updatePointerWorld() {
    if (!this.pointer.active) return;
    const world = this.screenToWorld(this.pointer.clientX, this.pointer.clientY);
    this.pointer.x = world.x;
    this.pointer.y = world.y;
  }

  endFrame() {
    this.justPressed.clear();
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
  }

  _isInteractiveTarget(target) {
    if (!target || typeof target.closest !== "function") return false;
    return Boolean(target.closest("button, input, select, textarea, a"));
  }

  _handleKeyDown(event) {
    if (this._isInteractiveTarget(event.target) && event.code !== "Escape") {
      return;
    }

    if (this.gameplayActive && PREVENTED_GAMEPLAY_KEYS.has(event.code)) {
      event.preventDefault();
    }

    if (!event.repeat && !this.keysDown.has(event.code)) {
      this.justPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _handleKeyUp(event) {
    this.keysDown.delete(event.code);
  }

  _updatePointerFromEvent(event) {
    this.pointer.clientX = event.clientX;
    this.pointer.clientY = event.clientY;
    this.pointer.active = true;
    const world = this.screenToWorld(event.clientX, event.clientY);
    this.pointer.x = world.x;
    this.pointer.y = world.y;
  }

  _handlePointerMove(event) {
    if (this.pointer.id !== null && event.pointerId !== this.pointer.id) return;
    this._updatePointerFromEvent(event);
  }

  _handlePointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (this.pointer.id !== null && event.pointerId !== this.pointer.id) return;

    if (this.gameplayActive) {
      event.preventDefault();
    }

    this.pointer.id = event.pointerId ?? null;
    this._updatePointerFromEvent(event);
    this.pointer.isDown = true;
    this.pointer.justPressed = true;
  }

  _handlePointerUp(event) {
    if (this.pointer.id !== null && event.pointerId !== this.pointer.id) return;
    if (!this.pointer.isDown && !this.pointer.justPressed) return;
    this._updatePointerFromEvent(event);
    this.pointer.id = null;
    this.pointer.isDown = false;
    this.pointer.justReleased = true;
  }

  _handlePointerCancel(event) {
    if (this.pointer.id !== null && event?.pointerId !== this.pointer.id) return;
    this.pointer.id = null;
    this.pointer.isDown = false;
    this.pointer.justReleased = true;
  }

  _handleContextMenu(event) {
    if (this.gameplayActive) {
      event.preventDefault();
    }
  }

  _handleBlur() {
    this.clearTransientInputs();
  }

  _handleVisibilityChange() {
    if (document.hidden) {
      this.clearTransientInputs();
    }
  }

  dispose() {
    window.removeEventListener("keydown", this._handleKeyDown);
    window.removeEventListener("keyup", this._handleKeyUp);
    window.removeEventListener("pointermove", this._handlePointerMove);
    window.removeEventListener("pointerup", this._handlePointerUp);
    window.removeEventListener("pointercancel", this._handlePointerCancel);
    window.removeEventListener("blur", this._handleBlur);
    document.removeEventListener("visibilitychange", this._handleVisibilityChange);

    if (this.target) {
      this.target.removeEventListener("pointerdown", this._handlePointerDown);
      this.target.removeEventListener("contextmenu", this._handleContextMenu);
    }
  }
}
