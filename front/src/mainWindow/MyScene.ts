import {
  Scene,
  Points,
  Color,
  Box3,
  Vector3,
  BufferGeometry,
  BufferAttribute,
  Box3Helper,
  TypedArray,
} from "three";
import { MyCamera } from "./camera/MyCamera";
import { MyShaderMaterial } from "./MyShaderMaterial";
import { MySubShaderMaterial } from "./subWindow/MySubShaderMaterial";
import { Brush } from "./instruments/Brush/Brush";

export class MyScene {
  POSITION_ATTRIBUTE_NAME = "position";
  LABEL_ATTRIBUTE_NAME = "label";

  scene = new Scene();
  _points: Points | null = null;

  _chunkSize = 25;
  chunks: { box: Box3; indices: number[] }[] | null = null;

  myShaderMaterial;

  constructor(
    myShaderMaterial: typeof MyShaderMaterial | typeof MySubShaderMaterial
  ) {
    this.myShaderMaterial = myShaderMaterial;
    this.scene.background = new Color(0x000000);
  }

  addPoints(points: Points) {
    const newPositions = this._getCombinedAttributeFromPoints(
      points,
      this.POSITION_ATTRIBUTE_NAME
    );
    const newLabels = this._getCombinedAttributeFromPoints(
      points,
      this.LABEL_ATTRIBUTE_NAME
    );

    if (this._points !== null) {
      this.scene.remove(this._points);
    }

    const combinedGeometry = new BufferGeometry();
    combinedGeometry.setAttribute(
      this.POSITION_ATTRIBUTE_NAME,
      new BufferAttribute(newPositions, 3)
    );
    combinedGeometry.setAttribute(
      this.LABEL_ATTRIBUTE_NAME,
      new BufferAttribute(newLabels, 1)
    );
    const combinedPoints = new Points(
      combinedGeometry,
      this.myShaderMaterial.shaderMaterial
    );

    this.scene.add(combinedPoints);
    this._points = combinedPoints;
  }

  async calculateChunks() {
    if (!this._points) {
      return;
    }

    const box = new Box3().setFromObject(this._points);

    const size = new Vector3();
    box.getSize(size);

    const boxSize = { x: size.x, y: size.y, z: size.z };
    const boxMin = { x: box.min.x, y: box.min.y, z: box.min.z };
    const currentArray = this._points.geometry.getAttribute("position").array;
    const cubeSize = this.myShaderMaterial.shaderMaterial.uniforms.size.value;
    const chunkSize = this._chunkSize;

    const worker = new Worker(new URL("./Worker.ts", import.meta.url), {
      type: "module",
    });

    console.log("Start calculated chunks!");
    worker.postMessage({ boxSize, boxMin, chunkSize, currentArray, cubeSize });

    worker.onmessage = (e) => {
      const chunks = e.data;
      Brush.loadChunksToWorker(chunks);
      const newChunks: { box: Box3; indices: number[] }[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const min = chunk.box.min;
        const max = chunk.box.max;
        const indices = chunk.indices;

        const box = new Box3(
          new Vector3(min.x, min.y, min.z),
          new Vector3(max.x, max.y, max.z)
        );

        newChunks.push({ box: box, indices: indices });
      }

      this.chunks = newChunks;
      // this.chunks.forEach((chunk) => {
      //   const boxHelper = new Box3Helper(chunk.box, 0xffff00);
      //   this.scene.add(boxHelper);
      // });
      console.log("Chunks calculated!");
      console.log("Chunks count = " + chunks.length);
    };
  }

  centerCamera(myCamera: MyCamera) {
    if (!this._points) {
      return;
    }

    const box = new Box3().setFromObject(this._points);

    const center = box.getCenter(new Vector3());
    const cameraPos = center.clone();
    cameraPos.z += 10;
    myCamera.setCameraPosition(cameraPos);
    myCamera.setCameraLookAt(center);
  }

  getPointsCoords(): TypedArray | null {
    return this._points
      ? this._points.geometry.getAttribute("position").array
      : null;
  }

  getPointsLabel(): TypedArray | null {
    return this._points
      ? this._points.geometry.getAttribute("label").array
      : null;
  }

  updatePointsLabels(indices: Iterable<number>, value: number) {
    const labelArray = this.getPointsLabel();
    if (!this._points || !labelArray) return;
    for (const idx of indices) {
      labelArray[idx] = value;
    }

    this._points.geometry.getAttribute("label").needsUpdate = true;
  }

  getPointsCount(): number {
    return this._points ? this._points.geometry.getAttribute("label").count : 0;
  }

  _getCombinedAttributeFromPoints(
    points: Points,
    attributeName: string
  ): TypedArray {
    let newArray;
    if (points.geometry.getAttribute(attributeName) === undefined) {
      const pointCount = points.geometry.getAttribute(
        this.POSITION_ATTRIBUTE_NAME
      ).count;
      newArray = new Float32Array(pointCount);
    } else {
      newArray = points.geometry.getAttribute(attributeName).array;
    }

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
