import { BaseEvent, Quaternion, Vector3 } from "three";
import { FlyControls } from "three/examples/jsm/controls/FlyControls";
import { KeybindingsManager } from "./KeybindingsManager";

declare module "three/examples/jsm/controls/FlyControls" {
  interface FlyControls {
    _onKeyDown: (event: KeyboardEvent) => void;
    _onKeyUp: (event: KeyboardEvent) => void;
    _onPointerMove: (event: PointerEvent) => void;
    _onPointerDown: (event: PointerEvent) => void;
    _onPointerUp: (event: PointerEvent) => void;
    _onPointerCancel: (event: PointerEvent) => void;
    _onContextMenu: (event: MouseEvent) => void;
    _moveVector: Vector3;
    _rotationVector: Vector3;
    _lastPosition: Vector3;
    _lastQuaternion: Quaternion;
    _moveState: {
      up: number;
      down: number;
      left: number;
      right: number;
      forward: number;
      back: number;
      pitchUp: number;
      pitchDown: number;
      yawLeft: number;
      yawRight: number;
      rollLeft: number;
      rollRight: number;
    };
    _updateMovementVector(): void;
    _updateRotationVector(): void;
    
    // Добавляем новый метод
    getKeybindingsManager(): KeybindingsManager;
  }
}