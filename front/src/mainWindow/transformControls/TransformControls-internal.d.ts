import { Quaternion, Raycaster, Vector3 } from "three";
import { TransformControls } from "three/examples/jsm/Addons";

declare module "three/examples/jsm/Addons" {
  interface TransformControls {
    _plane: TransformControlsPlane;
    pointStart: Vector3;
    pointEnd: Vector3;
    worldPositionStart: Vector3;
    _offset: Vector3;
    _worldQuaternionInv: Quaternion;
    _parentQuaternionInv: Quaternion;
    _quaternionStart: Quaternion;
    _parentScale: Vector3;
    _positionStart: Vector3;
    minX: number;
    _scaleStart: Vector3;
    worldPosition: Vector3;
    rotationAxis: Vector3;
    eye: Vector3;
    rotationAngle: number;
    worldQuaternion: Quaternion;
    _startNorm: Vector3;
    _endNorm: Vector3;
    worldQuaternionStart: Quaternion;
    _worldScaleStart: Vector3;
  }
}
