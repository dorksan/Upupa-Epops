import {
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  Box3,
  Matrix4,
  Mesh,
  Ray,
} from "three";
import { MyCamera } from "./camera/MyCamera";
import { MyScene } from "./MyScene";

// Чтобы не было переполнения при пуше
export const _maxPushIndicesSize = 100000;

export class MyRayCaster {
  static rayCastRange = 250;
  static standardThreshold = 0.025;

  static _getRay(
    event: MouseEvent,
    container: HTMLElement,
    myCamera: MyCamera
  ): Ray | null {
    const raycaster = this._getRayCaster(event, container, myCamera);
    return raycaster ? raycaster.ray : null;
  }

  static _getRayCaster(
    event: MouseEvent,
    container: HTMLElement,
    myCamera: MyCamera
  ): Raycaster | null {
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      return null;
    }

    const pointer = new Vector2();
    pointer.x = (x / rect.width) * 2 - 1;
    pointer.y = -(y / rect.height) * 2 + 1;

    const rayCaster = new Raycaster();
    rayCaster.setFromCamera(pointer, myCamera.camera);
    return rayCaster;
  }

  static beamRayCastGetPointsIndices(
    event: MouseEvent,
    container: HTMLElement,
    myCamera: MyCamera,
    myScene: MyScene,
    threshold: number = MyRayCaster.standardThreshold
  ): { index: number; position: Vector3; distanceToCamera: number }[] | null {
    if (!myScene.chunks || myScene.chunks.length < 1) {
      return null;
    }
    const ray = this._getRay(event, container, myCamera);
    if (!ray) {
      return null;
    }

    return this.beamRayPoints(ray, myCamera, myScene, threshold);
  }

  static beamRayCastChunksFromCamera(myCamera: MyCamera, myScene: MyScene) {
    if (!myScene.chunks || myScene.chunks.length < 1) {
      return null;
    }

    const origin = myCamera.getCameraPosition();
    const direction = new Vector3();
    myCamera.camera.getWorldDirection(direction);

    const ray = new Ray(origin, direction);

    if (!ray) {
      return null;
    }

    const intersectionVector = new Vector3();
    const cameraPosVector = myCamera.getCameraPosition();
    let minDistance = Infinity;
    const intersection = new Vector3();
    for (let i = 0; i < myScene.chunks.length; i++) {
      if (!ray.intersectBox(myScene.chunks[i].box, intersectionVector)) {
        continue;
      }

      if (intersectionVector.distanceTo(cameraPosVector) > this.rayCastRange) {
        continue;
      }

      const distance = cameraPosVector.distanceTo(intersectionVector);
      if (distance < minDistance) {
        minDistance = distance;
        intersection.copy(intersectionVector);
      }
    }

    if (minDistance !== Infinity) {
      return { intersection, minDistance };
    }
    return null;
  }

  static beamRayCastGetPointsIndicesFromCamera(
    myCamera: MyCamera,
    myScene: MyScene,
    threshold: number = MyRayCaster.standardThreshold
  ): { index: number; position: Vector3; distanceToCamera: number }[] | null {
    if (!myScene.chunks || myScene.chunks.length < 1) {
      return null;
    }

    const origin = myCamera.getCameraPosition();
    const direction = new Vector3();
    myCamera.camera.getWorldDirection(direction);

    const ray = new Ray(origin, direction);

    return this.beamRayPoints(ray, myCamera, myScene, threshold);
  }

  private static beamRayPoints(
    ray: Ray,
    myCamera: MyCamera,
    myScene: MyScene,
    threshold: number
  ) {
    if (!myScene.chunks || myScene.chunks.length < 1) {
      return null;
    }

    if (!ray) {
      return null;
    }

    const candidateIndexes = [];
    const intersectionVector = new Vector3();
    const cameraPosVector = myCamera.getCameraPosition();
    for (let i = 0; i < myScene.chunks.length; i++) {
      if (!ray.intersectBox(myScene.chunks[i].box, intersectionVector)) {
        continue;
      }

      if (intersectionVector.distanceTo(cameraPosVector) > this.rayCastRange) {
        continue;
      }

      const indices = myScene.chunks[i].indices;
      const indicesCount = indices.length;
      if (indicesCount <= _maxPushIndicesSize) {
        candidateIndexes.push(...indices);
      } else {
        for (
          let start = 0;
          start < indicesCount;
          start += _maxPushIndicesSize
        ) {
          const end = Math.min(start + _maxPushIndicesSize, indicesCount);
          candidateIndexes.push(...indices.slice(start, end));
        }
      }
    }

    if (candidateIndexes.length < 1) {
      return null;
    }

    const intersections = [];
    const posArray = myScene.getPointsCoords();
    if (!posArray) return null;
    const pointPosVector = new Vector3();

    for (let i = 0; i < candidateIndexes.length; i++) {
      const index = candidateIndexes[i] * 3;
      const x = posArray[index];
      const y = posArray[index + 1];
      const z = posArray[index + 2];
      pointPosVector.set(x, y, z);

      const distToRay = ray.distanceToPoint(pointPosVector);
      if (distToRay > threshold) {
        continue;
      }

      intersections.push({
        index: candidateIndexes[i],
        position: pointPosVector.clone(),
        distanceToCamera: pointPosVector.distanceTo(cameraPosVector),
      });
    }

    if (intersections.length < 1) {
      return null;
    }

    intersections.sort((a, b) => a.distanceToCamera - b.distanceToCamera);
    return intersections;
  }

  static planeRaycastGetIntersectPoint(
    event: MouseEvent,
    container: HTMLElement,
    myCamera: MyCamera,
    normal: Vector3,
    y: number
  ): Vector3 | null {
    const ray = this._getRay(event, container, myCamera);
    if (!ray) {
      return null;
    }

    const plane = new Plane(normal, -y);
    return ray.intersectPlane(plane, new Vector3());
  }

  // 🔹 Новая функция: точки внутри куба
  static getPointsInsideBox(
    cube: Mesh,
    myScene: MyScene
  ): { index: number; position: Vector3 }[] | null {
    if (!myScene.chunks || myScene.chunks.length < 1) {
      return null;
    }

    // Получаем AABB куба в мировых координатах
    const box = new Box3().setFromObject(cube);

    const candidateIndexes = [];
    for (let i = 0; i < myScene.chunks.length; i++) {
      // Проверяем пересечение чанка с кубом
      if (!box.intersectsBox(myScene.chunks[i].box)) {
        continue;
      }

      const indices = myScene.chunks[i].indices;
      const indicesCount = indices.length;

      if (indicesCount <= _maxPushIndicesSize) {
        candidateIndexes.push(...indices);
      } else {
        for (
          let start = 0;
          start < indicesCount;
          start += _maxPushIndicesSize
        ) {
          const end = Math.min(start + _maxPushIndicesSize, indicesCount);
          candidateIndexes.push(...indices.slice(start, end));
        }
      }
    }

    if (candidateIndexes.length < 1) {
      return null;
    }

    const intersections = [];
    const posArray = myScene.getPointsCoords();
    if (!posArray) return null;
    const pointPosVectorWorld = new Vector3();
    const geometry = cube.geometry;
    geometry.computeBoundingBox();
    const bbox = geometry.boundingBox;
    if (!bbox) return null;
    const min = bbox.min;
    const max = bbox.max;
    const inverseMatrix = new Matrix4().copy(cube.matrixWorld).invert();
    for (let i = 0; i < candidateIndexes.length; i++) {
      const index = candidateIndexes[i] * 3;
      const x = posArray[index];
      const y = posArray[index + 1];
      const z = posArray[index + 2];
      pointPosVectorWorld.set(x, y, z);

      const pointLocal = pointPosVectorWorld.applyMatrix4(inverseMatrix);

      const inside =
        pointLocal.x >= min.x &&
        pointLocal.x <= max.x &&
        pointLocal.y >= min.y &&
        pointLocal.y <= max.y &&
        pointLocal.z >= min.z &&
        pointLocal.z <= max.z;

      if (inside) {
        intersections.push({
          index: candidateIndexes[i],
          position: pointPosVectorWorld.clone(),
        });
      }
    }

    if (intersections.length < 1) {
      return null;
    }

    return intersections;
  }

  static beamRayCastCubes(
    event: MouseEvent,
    container: HTMLElement,
    myCamera: MyCamera,
    cubesArray: Mesh[]
  ): Mesh | null {
    const rayCaster = this._getRayCaster(event, container, myCamera);
    if (!rayCaster) {
      return null;
    }
    const intersects = rayCaster.intersectObjects(cubesArray, false);

    if (intersects.length === 0) {
      return null;
    }

    const obj = intersects[0].object;
    if (obj instanceof Mesh) {
      return obj;
    }

    return null;
  }
}
