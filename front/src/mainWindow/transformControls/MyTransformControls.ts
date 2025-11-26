import {
  BaseEvent,
  Object3D,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import {
  TransformControls,
  TransformControlsEventMap,
  TransformControlsMode,
} from "three/examples/jsm/Addons";

type GrabDirection = "forward" | "backward";
type AxisType = "X" | "Y" | "Z";

const _raycaster = new Raycaster();
const _tempQuaternion = new Quaternion();
const _tempVector = new Vector3();
const _tempVector2 = new Vector3();
const _unit = {
  X: new Vector3(1, 0, 0),
  Y: new Vector3(0, 1, 0),
  Z: new Vector3(0, 0, 1),
};

interface ExtendedTransformEvent
  extends BaseEvent<keyof TransformControlsEventMap> {
  mode: TransformControlsMode | null;
}

const _mouseDownEvent = {
  type: "mouseDown",
  mode: null,
} as ExtendedTransformEvent;

const _changeEvent = { type: "change" } as BaseEvent<
  keyof TransformControlsEventMap
>;
const _objectChangeEvent = { type: "objectChange" } as BaseEvent<
  keyof TransformControlsEventMap
>;

function intersectObjectWithRay(
  object: Object3D,
  raycaster: Raycaster,
  includeInvisible: boolean
) {
  const allIntersections = raycaster.intersectObject(object, true);

  for (let i = 0; i < allIntersections.length; i++) {
    if (allIntersections[i].object.visible || includeInvisible) {
      return allIntersections[i];
    }
  }

  return false;
}

export class MyTransformControls extends TransformControls {
  grabDirection: GrabDirection = "backward";
  private _initialSize = new Vector3(1, 1, 1);
  minScale = 0.2;
  attach(object: Object3D) {
    super.attach(object);
    
    // Получаем размер геометрии с правильной типизацией
    if (object && typeof object === 'object' && 'geometry' in object) {
      const mesh = object as any;
      if (mesh.geometry && typeof mesh.geometry === 'object' && 'parameters' in mesh.geometry) {
        const params = mesh.geometry.parameters as any;
        this._initialSize.set(
          params.width ?? 1,
          params.height ?? 1,
          params.depth ?? 1
        );
      } else {
        this._initialSize.set(1, 1, 1);
      }
    } else {
      this._initialSize.set(1, 1, 1);
    }
    
    return this;
  }
  pointerMove(pointer: PointerEvent) {
    const axis = this.axis;
    const mode = this.mode;
    const object = this.object;
    let space = this.space;

    if (mode === "scale") {
      space = "local";
    } else if (axis === "E" || axis === "XYZE" || axis === "XYZ") {
      space = "world";
    }

    if (
      object === undefined ||
      axis === null ||
      this.dragging === false ||
      (pointer !== null && pointer.button !== -1)
    )
      return;

    if (pointer !== null)
      _raycaster.setFromCamera(new Vector2(pointer.x, pointer.y), this.camera);

    const planeIntersect = intersectObjectWithRay(
      this._plane,
      _raycaster,
      true
    );

    if (!planeIntersect) return;

    this.pointEnd.copy(planeIntersect.point).sub(this.worldPositionStart);

    if (mode === "translate") {
      // Apply translate

      this._offset.copy(this.pointEnd).sub(this.pointStart);

      if (space === "local" && axis !== "XYZ") {
        this._offset.applyQuaternion(this._worldQuaternionInv);
      }

      if (axis.indexOf("X") === -1) this._offset.x = 0;
      if (axis.indexOf("Y") === -1) this._offset.y = 0;
      if (axis.indexOf("Z") === -1) this._offset.z = 0;

      if (space === "local" && axis !== "XYZ") {
        this._offset
          .applyQuaternion(this._quaternionStart)
          .divide(this._parentScale);
      } else {
        this._offset
          .applyQuaternion(this._parentQuaternionInv)
          .divide(this._parentScale);
      }

      object.position.copy(this._offset).add(this._positionStart);

      // Apply translation snap

      if (this.translationSnap) {
        if (space === "local") {
          object.position.applyQuaternion(
            _tempQuaternion.copy(this._quaternionStart).invert()
          );

          if (axis.search("X") !== -1) {
            object.position.x =
              Math.round(object.position.x / this.translationSnap) *
              this.translationSnap;
          }

          if (axis.search("Y") !== -1) {
            object.position.y =
              Math.round(object.position.y / this.translationSnap) *
              this.translationSnap;
          }

          if (axis.search("Z") !== -1) {
            object.position.z =
              Math.round(object.position.z / this.translationSnap) *
              this.translationSnap;
          }

          object.position.applyQuaternion(this._quaternionStart);
        }

        if (space === "world") {
          if (object.parent) {
            object.position.add(
              _tempVector.setFromMatrixPosition(object.parent.matrixWorld)
            );
          }

          if (axis.search("X") !== -1) {
            object.position.x =
              Math.round(object.position.x / this.translationSnap) *
              this.translationSnap;
          }

          if (axis.search("Y") !== -1) {
            object.position.y =
              Math.round(object.position.y / this.translationSnap) *
              this.translationSnap;
          }

          if (axis.search("Z") !== -1) {
            object.position.z =
              Math.round(object.position.z / this.translationSnap) *
              this.translationSnap;
          }

          if (object.parent) {
            object.position.sub(
              _tempVector.setFromMatrixPosition(object.parent.matrixWorld)
            );
          }
        }
      }

      object.position.x = Math.max(
        this.minX,
        Math.min(this.maxX, object.position.x)
      );
      object.position.y = Math.max(
        this.minY,
        Math.min(this.maxY, object.position.y)
      );
      object.position.z = Math.max(
        this.minZ,
        Math.min(this.maxZ, object.position.z)
      );
    } else if (mode === "scale") {
      if (axis.search("XYZ") !== -1) {
        let d = this.pointEnd.length() / this.pointStart.length();

        if (this.pointEnd.dot(this.pointStart) < 0) d *= -1;

        _tempVector2.set(d, d, d);
      } else {
        _tempVector.copy(this.pointStart);
        _tempVector2.copy(this.pointEnd);

        _tempVector.applyQuaternion(this._worldQuaternionInv);
        _tempVector2.applyQuaternion(this._worldQuaternionInv);

        _tempVector2.divide(_tempVector);

        if (axis.search("X") === -1) {
          _tempVector2.x = 1;
        }

        if (axis.search("Y") === -1) {
          _tempVector2.y = 1;
        }

        if (axis.search("Z") === -1) {
          _tempVector2.z = 1;
        }
      }

      // Apply scale

      if (axis === "X" || axis === "Y" || axis === "Z") {
        const offsetScale = this._getOffsetVectorForScale(
          this._scaleStart,
          _tempVector2,
          this.grabDirection,
          axis
        );

        offsetScale
          .applyQuaternion(this._quaternionStart)
          .divide(this._parentScale);

        object.position.copy(offsetScale).add(this._positionStart);
      }

      const tempScale = this._scaleStart.clone().multiply(_tempVector2);

      tempScale.x = tempScale.x < this.minScale ? this.minScale : tempScale.x;
      tempScale.y = tempScale.y < this.minScale ? this.minScale : tempScale.y;
      tempScale.z = tempScale.z < this.minScale ? this.minScale : tempScale.z;

      object.scale.copy(tempScale);

      if (this.scaleSnap) {
        if (axis.search("X") !== -1) {
          object.scale.x =
            Math.round(object.scale.x / this.scaleSnap) * this.scaleSnap ||
            this.scaleSnap;
        }

        if (axis.search("Y") !== -1) {
          object.scale.y =
            Math.round(object.scale.y / this.scaleSnap) * this.scaleSnap ||
            this.scaleSnap;
        }

        if (axis.search("Z") !== -1) {
          object.scale.z =
            Math.round(object.scale.z / this.scaleSnap) * this.scaleSnap ||
            this.scaleSnap;
        }
      }
    } else if (mode === "rotate") {
      this._offset.copy(this.pointEnd).sub(this.pointStart);

      const ROTATION_SPEED =
        20 /
        this.worldPosition.distanceTo(
          _tempVector.setFromMatrixPosition(this.camera.matrixWorld)
        );

      let _inPlaneRotation = false;

      if (axis === "XYZE") {
        this.rotationAxis.copy(this._offset).cross(this.eye).normalize();
        this.rotationAngle =
          this._offset.dot(
            _tempVector.copy(this.rotationAxis).cross(this.eye)
          ) * ROTATION_SPEED;
      } else if (axis === "X" || axis === "Y" || axis === "Z") {
        this.rotationAxis.copy(_unit[axis]);

        _tempVector.copy(_unit[axis]);

        if (space === "local") {
          _tempVector.applyQuaternion(this.worldQuaternion);
        }

        _tempVector.cross(this.eye);

        // When _tempVector is 0 after cross with this.eye the vectors are parallel and should use in-plane rotation logic.
        if (_tempVector.length() === 0) {
          _inPlaneRotation = true;
        } else {
          this.rotationAngle =
            this._offset.dot(_tempVector.normalize()) * ROTATION_SPEED;
        }
      }

      if (axis === "E" || _inPlaneRotation) {
        this.rotationAxis.copy(this.eye);
        this.rotationAngle = this.pointEnd.angleTo(this.pointStart);

        this._startNorm.copy(this.pointStart).normalize();
        this._endNorm.copy(this.pointEnd).normalize();

        this.rotationAngle *=
          this._endNorm.cross(this._startNorm).dot(this.eye) < 0 ? 1 : -1;
      }

      // Apply rotation snap

      if (this.rotationSnap)
        this.rotationAngle =
          Math.round(this.rotationAngle / this.rotationSnap) *
          this.rotationSnap;

      // Apply rotate
      if (space === "local" && axis !== "E" && axis !== "XYZE") {
        object.quaternion.copy(this._quaternionStart);
        object.quaternion
          .multiply(
            _tempQuaternion.setFromAxisAngle(
              this.rotationAxis,
              this.rotationAngle
            )
          )
          .normalize();
      } else {
        this.rotationAxis.applyQuaternion(this._parentQuaternionInv);
        object.quaternion.copy(
          _tempQuaternion.setFromAxisAngle(
            this.rotationAxis,
            this.rotationAngle
          )
        );
        object.quaternion.multiply(this._quaternionStart).normalize();
      }
    }

    this.dispatchEvent(_changeEvent);
    this.dispatchEvent(_objectChangeEvent);
  }

  pointerDown(pointer: PointerEvent) {
    if (
      this.object === undefined ||
      this.dragging === true ||
      (pointer != null && pointer.button !== 0)
    )
      return;

    if (this.axis !== null) {
      if (pointer !== null)
        _raycaster.setFromCamera(
          new Vector2(pointer.x, pointer.y),
          this.camera
        );

      const planeIntersect = intersectObjectWithRay(
        this._plane,
        _raycaster,
        true
      );

      if (planeIntersect) {
        this.object.updateMatrixWorld();
        this.object.parent?.updateMatrixWorld();

        this._positionStart.copy(this.object.position);
        this._quaternionStart.copy(this.object.quaternion);
        this._scaleStart.copy(this.object.scale);

        this.object.matrixWorld.decompose(
          this.worldPositionStart,
          this.worldQuaternionStart,
          this._worldScaleStart
        );

        this.pointStart.copy(planeIntersect.point).sub(this.worldPositionStart);

        if (this.axis === "X" || this.axis === "Y" || this.axis === "Z") {
          this.grabDirection = this._getGrabDirection(
            this.worldPositionStart,
            planeIntersect.point,
            this.axis
          );
        }
      }

      this.dragging = true;
      _mouseDownEvent.mode = this.mode;

      this.dispatchEvent(_mouseDownEvent);
    }
  }

  _getGrabDirection(
    worldObjectCenter: Vector3,
    worldGrabPoint: Vector3,
    axis: AxisType
  ): GrabDirection {
    const localGrabPoint = new Vector3()
      .copy(worldGrabPoint)
      .sub(worldObjectCenter)
      .divide(this._parentScale);

    const directionVector = new Vector3(0, 0, 0);
    this._setVectorComponent(1, directionVector, axis);

    directionVector
      .applyQuaternion(this._quaternionStart)
      .divide(this._parentScale);

    const almostCos = localGrabPoint.dot(directionVector);

    console.log(this._scaleStart);

    return almostCos >= 0 ? "forward" : "backward";
  }

  _getVectorComponent(vector: Vector3, axis: AxisType): number {
    return vector[axis.toLocaleLowerCase() as keyof Vector3] as number;
  }

  _setVectorComponent(value: number, vector: Vector3, axis: AxisType): void {
    vector[axis.toLocaleLowerCase() as "x" | "y" | "z"] = value;
  }

  _getOffsetVectorForScale(
  startScaleVector: Vector3,
  endScaleVector: Vector3,
  grabDirection: GrabDirection,
  axis: AxisType
) {
  const scaleVector = startScaleVector.clone().multiply(endScaleVector);

  const tempScale = Math.max(
    this.minScale,
    this._getVectorComponent(scaleVector, axis)
  );

  const deltaScale = tempScale - this._getVectorComponent(startScaleVector, axis);
  const directionSign = grabDirection === "backward" ? -1 : 1;

  // ИСПРАВЛЕНИЕ: умножаем на начальный размер геометрии
  const initialSize = this._getVectorComponent(this._initialSize, axis);
  const realDelta = deltaScale * initialSize;

  const offset = new Vector3(0, 0, 0);
  this._setVectorComponent((realDelta / 2) * directionSign, offset, axis);

  return offset;
}

}
