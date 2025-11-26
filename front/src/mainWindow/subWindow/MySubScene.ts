import {
  BufferAttribute,
  BufferGeometry,
  Controls,
  TypedArray,
  Vector3,
} from "three";
import { MyScene } from "../MyScene";
import { Points } from "three";
import { Box3 } from "three";
import { ArcballControls } from "three/examples/jsm/Addons";

declare module "three/examples/jsm/controls/ArcballControls" {
  interface ArcballControls {
    target: Vector3;
  }
}
export class MySubScene extends MyScene {
  setPoints(points: TypedArray | null, controls: ArcballControls) {
    if (this._points !== null) {
      this.scene.remove(this._points);
    }
    if (!points || points.length < 1) {
      return;
    }
    points = new Float32Array(points);

    const geometry = new BufferGeometry();
    geometry.setAttribute(
      this.POSITION_ATTRIBUTE_NAME,
      new BufferAttribute(points, 3)
    );

    const newPoints = new Points(
      geometry,
      this.myShaderMaterial.shaderMaterial
    );

    this.scene.add(newPoints);
    this._points = newPoints;

    const box = new Box3().setFromObject(this._points);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());

    const maxSize = Math.max(size.x, size.y, size.z);
    let cameraDistance = maxSize * 1.5;

    if (cameraDistance < 1) {
      cameraDistance = 1;
    }

    controls.object.position.copy(center);
    controls.object.position.z += cameraDistance;
    controls.object.position.y += cameraDistance;
    controls.target.copy(center);
  }

  _getCombinedAttributeFromArray(newArray: TypedArray, attributeName: string) {
    if (this._points === null) {
      return newArray;
    }

    const currentArray =
      this._points.geometry.getAttribute(attributeName).array;
    const combinedArray = new Float32Array(
      currentArray.length + newArray.length
    );
    combinedArray.set(currentArray, 0);
    combinedArray.set(newArray, currentArray.length);
    return combinedArray;
  }
}
