import type { PlayerInput } from './types';

interface KeyState {
  held: Set<string>;
  justPressed: Set<string>;
}

/**
 * Supports split-keyboard 2P controls AND up to 2 standard Gamepads.
 *
 * Player 1: WASD + Q / E / LeftShift
 * Player 2: Arrow keys + Slash / Enter / RightShift (or IJKL + U / O)
 */
export class InputManager {
  private keys: KeyState = {
    held: new Set(),
    justPressed: new Set(),
  };

  private prevPadJump = [false, false];
  private prevPadAction = [false, false];

  constructor() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (!this.keys.held.has(code)) {
      this.keys.justPressed.add(code);
    }
    this.keys.held.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.held.clear();
    this.keys.justPressed.clear();
  };

  private anyHeld(codes: string[]): boolean {
    for (const c of codes) {
      if (this.keys.held.has(c)) return true;
    }
    return false;
  }

  private anyPressed(codes: string[]): boolean {
    for (const c of codes) {
      if (this.keys.justPressed.has(c)) return true;
    }
    return false;
  }

  private pollGamepad(index: 0 | 1): Partial<PlayerInput> {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[index];
    if (!pad) {
      this.prevPadJump[index] = false;
      this.prevPadAction[index] = false;
      return {};
    }

    const axX = pad.axes[0] ?? 0;
    const axY = pad.axes[1] ?? 0;
    const dLeft = pad.buttons[14]?.pressed ?? false;
    const dRight = pad.buttons[15]?.pressed ?? false;
    const dUp = pad.buttons[12]?.pressed ?? false;
    const dDown = pad.buttons[13]?.pressed ?? false;

    const btnJump = Boolean(pad.buttons[0]?.pressed || dUp || axY < -0.55);
    const btnAction = Boolean(pad.buttons[2]?.pressed || pad.buttons[1]?.pressed || pad.buttons[5]?.pressed);

    const jumpPressed = btnJump && !this.prevPadJump[index];
    const actionPressed = btnAction && !this.prevPadAction[index];
    this.prevPadJump[index] = btnJump;
    this.prevPadAction[index] = btnAction;

    return {
      left: axX < -0.35 || dLeft,
      right: axX > 0.35 || dRight,
      up: axY < -0.5 || dUp || Boolean(pad.buttons[0]?.pressed),
      down: axY > 0.5 || dDown,
      jumpPressed,
      actionPressed,
    };
  }

  public readPlayerInput(playerId: 0 | 1, singlePlayerShortcuts = false): PlayerInput {
    const pad = this.pollGamepad(playerId);

    if (playerId === 0) {
      const leftCodes = singlePlayerShortcuts ? ['KeyA', 'ArrowLeft'] : ['KeyA'];
      const rightCodes = singlePlayerShortcuts ? ['KeyD', 'ArrowRight'] : ['KeyD'];
      const upCodes = singlePlayerShortcuts ? ['KeyW', 'ArrowUp'] : ['KeyW'];
      const downCodes = singlePlayerShortcuts ? ['KeyS', 'ArrowDown'] : ['KeyS'];
      const actionCodes = singlePlayerShortcuts
        ? ['KeyQ', 'KeyE', 'ShiftLeft', 'Space', 'KeyF', 'Enter', 'Slash']
        : ['KeyQ', 'KeyE', 'ShiftLeft', 'KeyF'];

      return {
        left: this.anyHeld(leftCodes) || Boolean(pad.left),
        right: this.anyHeld(rightCodes) || Boolean(pad.right),
        up: this.anyHeld(upCodes) || Boolean(pad.up),
        down: this.anyHeld(downCodes) || Boolean(pad.down),
        jumpPressed: this.anyPressed(upCodes) || Boolean(pad.jumpPressed),
        actionPressed: this.anyPressed(actionCodes) || Boolean(pad.actionPressed),
      };
    }

    const leftCodes = ['ArrowLeft', 'KeyJ'];
    const rightCodes = ['ArrowRight', 'KeyL'];
    const upCodes = ['ArrowUp', 'KeyI'];
    const downCodes = ['ArrowDown', 'KeyK'];
    const actionCodes = ['Slash', 'Enter', 'ShiftRight', 'KeyU', 'KeyO', 'Period'];

    return {
      left: this.anyHeld(leftCodes) || Boolean(pad.left),
      right: this.anyHeld(rightCodes) || Boolean(pad.right),
      up: this.anyHeld(upCodes) || Boolean(pad.up),
      down: this.anyHeld(downCodes) || Boolean(pad.down),
      jumpPressed: this.anyPressed(upCodes) || Boolean(pad.jumpPressed),
      actionPressed: this.anyPressed(actionCodes) || Boolean(pad.actionPressed),
    };
  }

  public consumeJustPressed(): void {
    this.keys.justPressed.clear();
  }
}
