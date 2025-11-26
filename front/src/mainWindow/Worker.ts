import { TypedArray } from "three";

self.onmessage = function (e) {
  const {
    boxSize,
    boxMin,
    chunkSize,
    currentArray,
    cubeSize: pointSize,
  } = e.data;

  function calculateChunks(
    boxSize: { x: number; y: number; z: number },
    boxMin: { x: number; y: number; z: number },
    chunkSize: number,
    currentArray: TypedArray,
    cubeSize: number
  ): {
    box: {
      min: { x: number; y: number; z: number };
      max: { x: number; y: number; z: number };
    };
    indices: number[];
  }[] {
    // Определяем ось с наибольшим размером
    let axis: "x" | "y" | "z" = "x";
    if (boxSize.y > boxSize.x && boxSize.y >= boxSize.z) axis = "y";
    if (boxSize.z > boxSize.x && boxSize.z >= boxSize.y) axis = "z";

    const chunksCount = Math.floor(boxSize[axis] / chunkSize) + 1;

    // Инициализируем массив чанков
    const chunks: {
      box: {
        min: { x: number; y: number; z: number };
        max: { x: number; y: number; z: number };
      };
      indices: number[];
    }[] = new Array(chunksCount);
    for (let i = 0; i < chunksCount; i++) {
      chunks[i] = {
        box: {
          min: {
            x: Number.POSITIVE_INFINITY,
            y: Number.POSITIVE_INFINITY,
            z: Number.POSITIVE_INFINITY,
          },
          max: {
            x: Number.NEGATIVE_INFINITY,
            y: Number.NEGATIVE_INFINITY,
            z: Number.NEGATIVE_INFINITY,
          },
        },
        indices: [],
      };
    }

    const nPoints = currentArray.length / 3;

    // Один проход по всем точкам
    for (let j = 0; j < nPoints; j++) {
      const x = currentArray[3 * j];
      const y = currentArray[3 * j + 1];
      const z = currentArray[3 * j + 2];

      // Выбираем значение по основной оси
      let value;
      if (axis === "x") value = x;
      else if (axis === "y") value = y;
      else value = z;

      const chunkIndex = Math.floor((value - boxMin[axis]) / chunkSize);
      if (chunkIndex < 0 || chunkIndex >= chunksCount) continue;

      const chunk = chunks[chunkIndex];
      chunk.indices.push(j);

      // Обновляем bounding box
      if (x < chunk.box.min.x) chunk.box.min.x = x;
      if (y < chunk.box.min.y) chunk.box.min.y = y;
      if (z < chunk.box.min.z) chunk.box.min.z = z;

      if (x > chunk.box.max.x) chunk.box.max.x = x;
      if (y > chunk.box.max.y) chunk.box.max.y = y;
      if (z > chunk.box.max.z) chunk.box.max.z = z;
    }

    // Добавляем padding cubeSize/2
    for (let i = 0; i < chunksCount; i++) {
      const chunk = chunks[i];
      if (chunk.indices.length === 0) continue;

      chunk.box.min.x -= cubeSize / 2;
      chunk.box.min.y -= cubeSize / 2;
      chunk.box.min.z -= cubeSize / 2;

      chunk.box.max.x += cubeSize / 2;
      chunk.box.max.y += cubeSize / 2;
      chunk.box.max.z += cubeSize / 2;
    }

    // Фильтруем пустые чанки
    return chunks.filter((chunk) => chunk.indices.length > 0);
  }

  const result = calculateChunks(
    boxSize,
    boxMin,
    chunkSize,
    currentArray,
    pointSize
  );
  self.postMessage(result);
};
