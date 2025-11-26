import { Box3, Plane, Ray, Vector3 } from "three";

interface myVector3 {
  x: number;
  y: number;
  z: number;
}

interface InputChunk {
  box: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
  };
  indices: number[];
}

interface Chunk {
  box: Box3;
  indices: number[];
}

interface inputPointsMessage {
  type: "initPoints";
  posArray: Float32Array;
}

interface inputChunksMessage {
  type: "initChunks";
  chunks: InputChunk[];
}

interface InputMessage {
  type: "input";
  rayOriginInput: myVector3;
  rayDirectionInput: myVector3;
  cameraPositionInput: myVector3;
  brushRadius: number;
  brushDepth: number;
}

interface OutputMessage {
  success: boolean;
  resultIndices: number[];
  normal: myVector3;
  planePoint: myVector3;
}

type MessageData = inputPointsMessage | inputChunksMessage | InputMessage;

let globalPoints: myVector3[] | null = null;

function initPoints(posArray: Float32Array) {
  const n = posArray.length / 3;
  globalPoints = new Array(n);
  for (let i = 0; i < n; i++) {
    globalPoints[i] = {
      x: posArray[i * 3],
      y: posArray[i * 3 + 1],
      z: posArray[i * 3 + 2],
    };
  }
  console.log(`В кисточку загружено ${n} точек`);
}

let globalChunks: Chunk[] | null = null;

function initChunks(chunks: InputChunk[]) {
  globalChunks = new Array(chunks.length);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const min = chunk.box.min;
    const max = chunk.box.max;
    const indices = chunk.indices;

    const box = new Box3(
      new Vector3(min.x, min.y, min.z),
      new Vector3(max.x, max.y, max.z)
    );

    globalChunks[i] = { box, indices };
  }

  console.log("Чанки в кисточку загружены!");
}

const plane = new Plane();
const planePoint = new Vector3();
const rayOrigin = new Vector3();
const rayDirection = new Vector3();
const ray = new Ray(rayOrigin, rayDirection);
const cameraPosition = new Vector3();
const intersectionVector = new Vector3();
const pointPosVector = new Vector3();
const normal = new Vector3();
const chunkCenter = new Vector3();
const resultIndices: number[] = [];
const intersections: {
  index: number;
  position: myVector3;
  distanceToCamera: number;
}[] = [];

const _maxPushIndicesSize = 100000;
const rayCastRange = 250;

const candidateIndexes: number[] = [];
let i: number;

self.onmessage = (e: MessageEvent<MessageData>) => {
  // Инициализация
  if (e.data.type === "initPoints") {
    initPoints(e.data.posArray);
    return;
  }

  if (e.data.type === "initChunks") {
    initChunks(e.data.chunks);
    return;
  }

  const {
    rayOriginInput,
    rayDirectionInput,
    cameraPositionInput,
    brushRadius,
    brushDepth,
  } = e.data;

  rayOrigin.x = rayOriginInput.x;
  rayOrigin.y = rayOriginInput.y;
  rayOrigin.z = rayOriginInput.z;

  rayDirection.x = rayDirectionInput.x;
  rayDirection.y = rayDirectionInput.y;
  rayDirection.z = rayDirectionInput.z;

  cameraPosition.x = cameraPositionInput.x;
  cameraPosition.y = cameraPositionInput.y;
  cameraPosition.z = cameraPositionInput.z;

  if (!beamRayPoints(brushRadius, brushDepth)) {
    self.postMessage({ success: false });
    return;
  }

  self.postMessage({
    success: true,
    resultIndices: resultIndices,
    normal: { x: normal.x, y: normal.y, z: normal.z },
    planePoint: { x: planePoint.x, y: planePoint.y, z: planePoint.z },
  });
};

function beamRayPoints(threshold: number, depth: number) {
  if (!globalChunks || globalChunks.length < 1) {
    return false;
  }

  if (!ray) {
    return false;
  }

  candidateIndexes.length = 0;
  for (let i = 0; i < globalChunks.length; i++) {
    globalChunks[i].box.getCenter(chunkCenter);
    if (cameraPosition.distanceTo(chunkCenter) > rayCastRange) {
      continue;
    }

    if (!ray.intersectBox(globalChunks[i].box, intersectionVector)) {
      continue;
    }

    const indices = globalChunks[i].indices;
    const indicesCount = indices.length;
    if (indicesCount <= _maxPushIndicesSize) {
      candidateIndexes.push(...indices);
    } else {
      for (let start = 0; start < indicesCount; start += _maxPushIndicesSize) {
        const end = Math.min(start + _maxPushIndicesSize, indicesCount);
        candidateIndexes.push(...indices.slice(start, end));
      }
    }
  }

  if (candidateIndexes.length < 1) {
    return false;
  }

  intersections.length = 0;
  if (!globalPoints) return false;

  for (let i = 0; i < candidateIndexes.length; i++) {
    const index = candidateIndexes[i];
    const x = globalPoints[index].x;
    const y = globalPoints[index].y;
    const z = globalPoints[index].z;
    pointPosVector.set(x, y, z);

    const distToRay = ray.distanceToPoint(pointPosVector);

    if (distToRay > threshold) {
      continue;
    }

    intersections.push({
      index: candidateIndexes[i],
      position: { x, y, z },
      distanceToCamera: pointPosVector.distanceTo(cameraPosition),
    });
  }

  if (intersections.length < 1) {
    return false;
  }

  intersections.sort((a, b) => a.distanceToCamera - b.distanceToCamera);

  // Нормаль
  const startPos = intersections[0].position;

  normal.copy(rayDirection);
  normal.negate();

  pointPosVector.set(startPos.x, startPos.y, startPos.z);
  plane.setFromNormalAndCoplanarPoint(normal, pointPosVector);
  ray.intersectPlane(plane, planePoint);

  // Далее, отбор точек по параметрам
  resultIndices.length = 0;
  for (i = 0; i < candidateIndexes.length; i++) {
    const index = candidateIndexes[i];
    const point = globalPoints[index];
    if (checkPointInCylinder(point, threshold, depth)) {
      resultIndices.push(index);
    }
  }

  return true;
}

const originToPoint = new Vector3();

const projectionOnNormal = new Vector3();
const perpendicularVector = new Vector3();
const axis = new Vector3();

// Функция отбора точек в цилиндре
function checkPointInCylinder(
  point: myVector3,
  threshold: number,
  depth: number
) {
  pointPosVector.set(point.x, point.y, point.z);
  originToPoint.subVectors(pointPosVector, planePoint);
  axis.copy(normal).negate();
  const length = originToPoint.dot(axis);

  if (length < -0.001 || length > depth) {
    return false;
  }

  projectionOnNormal.copy(axis).multiplyScalar(length);
  perpendicularVector.copy(originToPoint).sub(projectionOnNormal);
  const radius = perpendicularVector.length();

  if (radius > threshold) {
    return false;
  }
  return true;
}
