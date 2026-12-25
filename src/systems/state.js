/**
 * Canonical game states prepared for the full campaign lifecycle.
 */
export const GameState = Object.freeze({
  MAIN_MENU: "MAIN_MENU",
  LEVEL_SELECT: "LEVEL_SELECT",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  CAMPAIGN_COMPLETE: "CAMPAIGN_COMPLETE",
});

const VALID_STATES = new Set(Object.values(GameState));

/**
 * Lightweight state manager that notifies listeners on state transitions.
 */
export class StateManager {
  constructor(initialState = GameState.MAIN_MENU) {
    this.current = VALID_STATES.has(initialState) ? initialState : GameState.MAIN_MENU;
    this.previous = null;
    this.listeners = new Set();
  }

  getState() {
    return this.current;
  }

  getPreviousState() {
    return this.previous;
  }

  is(state) {
    return this.current === state;
  }

  setState(nextState) {
    if (!VALID_STATES.has(nextState)) {
      throw new Error(`Invalid game state: ${String(nextState)}`);
    }

    if (this.current === nextState) {
      return false;
    }

    this.previous = this.current;
    this.current = nextState;

    for (const listener of this.listeners) {
      listener(this.current, this.previous);
    }

    return true;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
