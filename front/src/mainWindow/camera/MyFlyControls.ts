import { FlyControls } from "three/examples/jsm/controls/FlyControls";
import { BaseEvent, Camera, Quaternion, Vector3 } from "three";
import { KeybindingsManager } from "./KeybindingsManager";

const _changeEvent: BaseEvent<"change"> = { type: "change" };
const _EPS = 0.000001;

declare global {
  interface HTMLElement {
    mozRequestPointerLock?: () => void;
    webkitRequestPointerLock?: () => void;
  }
}

export class MyFlyControls extends FlyControls {
  movementSpeedMultiplier = 5;
  _movementSpeedMultiplier = 1;
  movementSpeed = 20;
  rollSpeed = 0.001;
  yawSpeed = 1;

  autoForward = false;
  _mouseMoveOn = false;

  _oldMousePosX = 0;
  _oldMousePosY = 0;
  _currentMousePosX = 0;
  _currentMousePosY = 0;

  // Менеджер клавиш
  private keybindingsManager: KeybindingsManager;

  constructor(
    object: Camera,
    domElement: HTMLElement,
    manager?: KeybindingsManager
  ) {
    super(object, null);

    // Используем переданный менеджер или создаём новый
    this.keybindingsManager = manager || new KeybindingsManager();

    this._onKeyDown = this.onKeyDown.bind(this);
    this._onKeyUp = this.onKeyUp.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerUp = this.onPointerUpOrCancel.bind(this);
    this._onPointerCancel = this.onPointerUpOrCancel.bind(this);
    this._onContextMenu = this.onContextMenu.bind(this);

    this.connect(domElement);

    document.addEventListener("pointerlockchange", () => {
      if (!document.pointerLockElement) {
        this._mouseMoveOn = false;
      }
    });
  }

  stopMovement() {
    this._moveState.up = 0;
    this._moveState.down = 0;
    this._moveState.left = 0;
    this._moveState.right = 0;
    this._moveState.forward = 0;
    this._moveState.back = 0;
    this._moveState.pitchUp = 0;
    this._moveState.pitchDown = 0;
    this._moveState.yawLeft = 0;
    this._moveState.yawRight = 0;
    this._moveState.rollLeft = 0;
    this._moveState.rollRight = 0;
    this._movementSpeedMultiplier = 1;
    this._updateMovementVector();
    this._updateRotationVector();
  }

  // Публичный метод для получения менеджера клавиш
  getKeybindingsManager(): KeybindingsManager {
    return this.keybindingsManager;
  }

  update(delta: number): void {
    if (this.enabled === false) return;

    const object = this.object;
    const moveMulti =
      delta * this.movementSpeed * this._movementSpeedMultiplier;

    // Движение
    object.translateX(this._moveVector.x * moveMulti);
    object.translateY(this._moveVector.y * moveMulti);
    object.translateZ(this._moveVector.z * moveMulti);

    // Разница движения мыши
    const deltaX = this._currentMousePosX - this._oldMousePosX;
    const deltaY = this._currentMousePosY - this._oldMousePosY;

    // Получаем чувствительность из менеджера
    const sensitivity = this.keybindingsManager.getMouseSensitivity();

    // yaw вокруг глобальной Y
    if (deltaX !== 0) {
      const qYaw = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        -deltaX * sensitivity
      );
      object.quaternion.premultiply(qYaw);
    }

    // pitch вокруг локальной X
    if (deltaY !== 0) {
      const qPitch = new Quaternion().setFromAxisAngle(
        new Vector3(1, 0, 0),
        -deltaY * sensitivity
      );
      object.quaternion.multiply(qPitch);
    }

    // roll только с клавиш Q/E
    if (this._rotationVector.z !== 0) {
      const qRoll = new Quaternion().setFromAxisAngle(
        new Vector3(0, 0, 1),
        this._rotationVector.z * delta * this.yawSpeed
      );
      object.quaternion.multiply(qRoll);
    }

    // Обновляем старую позицию мыши
    this._oldMousePosX = this._currentMousePosX;
    this._oldMousePosY = this._currentMousePosY;

    // Диспатчим событие если что-то изменилось
    if (
      this._lastPosition.distanceToSquared(object.position) > _EPS ||
      8 * (1 - this._lastQuaternion.dot(object.quaternion)) > _EPS
    ) {
      this.dispatchEvent(_changeEvent);
      this._lastQuaternion.copy(object.quaternion);
      this._lastPosition.copy(object.position);
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (this.enabled === false) return;

    const kb = this.keybindingsManager;

    // Проверяем привязки клавиш через менеджер
    if (kb.matchesAction(event, "speedBoost")) {
      this._movementSpeedMultiplier = this.movementSpeedMultiplier;
    } else if (kb.matchesAction(event, "forward")) {
      this._moveState.forward = 1;
    } else if (kb.matchesAction(event, "back")) {
      this._moveState.back = 1;
    } else if (kb.matchesAction(event, "left")) {
      this._moveState.left = 1;
    } else if (kb.matchesAction(event, "right")) {
      this._moveState.right = 1;
    } else if (kb.matchesAction(event, "up")) {
      this._moveState.up = 1;
    } else if (kb.matchesAction(event, "down")) {
      this._moveState.down = 1;
    } else if (kb.matchesAction(event, "rollLeft")) {
      this._moveState.rollLeft = 1;
    } else if (kb.matchesAction(event, "rollRight")) {
      this._moveState.rollRight = 1;
    }

    this._updateMovementVector();
    this._updateRotationVector();
  }

  onKeyUp(event: KeyboardEvent): void {
    if (this.enabled === false) return;

    const kb = this.keybindingsManager;

    if (kb.matchesAction(event, "speedBoost")) {
      this._movementSpeedMultiplier = 1;
    } else if (kb.matchesAction(event, "forward")) {
      this._moveState.forward = 0;
    } else if (kb.matchesAction(event, "back")) {
      this._moveState.back = 0;
    } else if (kb.matchesAction(event, "left")) {
      this._moveState.left = 0;
    } else if (kb.matchesAction(event, "right")) {
      this._moveState.right = 0;
    } else if (kb.matchesAction(event, "up")) {
      this._moveState.up = 0;
    } else if (kb.matchesAction(event, "down")) {
      this._moveState.down = 0;
    } else if (kb.matchesAction(event, "rollLeft")) {
      this._moveState.rollLeft = 0;
    } else if (kb.matchesAction(event, "rollRight")) {
      this._moveState.rollRight = 0;
    }

    this._updateMovementVector();
    this._updateRotationVector();
  }

  onPointerDown(event: PointerEvent): void {
    if (this.enabled === false || event.button !== 2) return;
    this._mouseMoveOn = true;

    const element = event.target as HTMLElement;
    if (!element) return;

    element.requestPointerLock =
      element.requestPointerLock ||
      element.mozRequestPointerLock ||
      element.webkitRequestPointerLock;

    if (element.requestPointerLock) {
      element.requestPointerLock();
    }

    this._oldMousePosX = 0;
    this._oldMousePosY = 0;
    this._currentMousePosX = 0;
    this._currentMousePosY = 0;
  }

  onPointerMove(event: PointerEvent): void {
    if (this.enabled === false || this._mouseMoveOn === false) return;

    this._currentMousePosX += event.movementX;
    this._currentMousePosY += event.movementY;
  }

  onPointerUpOrCancel(): void {
    if (this.enabled === false) return;

    this._mouseMoveOn = false;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  onContextMenu(event: MouseEvent): void {
    if (this.enabled === false) return;
    event.preventDefault();
  }

  dispose(): void {
    // Удаляем обработчики
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);

    super.dispose();
  }
}
