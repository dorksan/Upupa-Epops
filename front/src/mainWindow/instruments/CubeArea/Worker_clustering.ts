// Worker_clustering_no_floor.ts — DBSCAN без точек пола (гистограммная фильтрация)
export {} // Чтобы не делился пространством имен

interface Point {
  x: number;
  y: number;
  z: number;
}

interface InitMessage {
  type: "init";
  posArray: Float32Array;
}

interface ClusterMessage {
  type: "cluster";
  candidateIndices: number[];
  clickPoint: Point;
  clusterDistance: number;
  searchRadius: number;
}

type MessageData = InitMessage | ClusterMessage;

interface ClusterResult {
  success: boolean;
  result?: {
    selectedCluster: number[];
    floorPlane?: { A: number; B: number; C: number; D: number; yLevel: number };
  };
  error?: string;
}

// === Константы ===
const FLOOR_THICKNESS = 0.40; // толщина над пиком пола (м)
const BIN_SIZE = 0.01;        // шаг гистограммы по высоте (м)
const MAX_BIN_COUNT = 1000;

// === Пространственная сетка (ускорение DBSCAN) ===
function buildGrid(points: Point[], eps: number) {
  const grid = new Map<string, number[]>();
  const invEps = 1 / eps;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const key = `${Math.floor(p.x * invEps)},${Math.floor(p.y * invEps)},${Math.floor(p.z * invEps)}`;
    let cell = grid.get(key);
    if (!cell) {
      cell = [];
      grid.set(key, cell);
    }
    cell.push(i);
  }
  return grid;
}

function regionQuery(grid: Map<string, number[]>, points: Point[], p: Point, eps: number): number[] {
  const neighbors: number[] = [];
  const invEps = 1 / eps;
  const gx = Math.floor(p.x * invEps);
  const gy = Math.floor(p.y * invEps);
  const gz = Math.floor(p.z * invEps);
  const eps2 = eps * eps;

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = grid.get(`${gx + dx},${gy + dy},${gz + dz}`);
        if (!cell) continue;
        for (const idx of cell) {
          const q = points[idx];
          const d2 =
            (q.x - p.x) * (q.x - p.x) +
            (q.y - p.y) * (q.y - p.y) +
            (q.z - p.z) * (q.z - p.z);
          if (d2 <= eps2) neighbors.push(idx);
        }
      }
    }
  }
  return neighbors;
}

function gridDBSCAN(points: Point[], eps: number, minPts = 5): number[][] {
  const grid = buildGrid(points, eps);
  const visited = new Uint8Array(points.length);
  const clusters: number[][] = [];

  for (let i = 0; i < points.length; i++) {
    if (visited[i]) continue;
    visited[i] = 1;

    const neighbors = regionQuery(grid, points, points[i], eps);
    if (neighbors.length < minPts) continue;

    const cluster: number[] = [];
    clusters.push(cluster);
    const stack = [...neighbors];
    while (stack.length) {
      const nIdx = stack.pop()!;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        const nNeighbors = regionQuery(grid, points, points[nIdx], eps);
        if (nNeighbors.length >= minPts) stack.push(...nNeighbors);
      }
      if (!cluster.includes(nIdx)) cluster.push(nIdx);
    }
  }

  return clusters;
}

// === Глобальные данные ===
let globalPoints: Point[] | null = null;

// === Главный обработчик сообщений ===
self.onmessage = (e: MessageEvent<MessageData>) => {
  if (e.data.type === "init") {
    const posArray = e.data.posArray;
    const n = posArray.length / 3;
    globalPoints = new Array(n);
    for (let i = 0; i < n; i++) {
      globalPoints[i] = {
        x: posArray[i * 3],
        y: posArray[i * 3 + 1],
        z: posArray[i * 3 + 2],
      };
    }
    console.log(`Загружено ${n} точек`);
    return;
  }

  if (e.data.type === "cluster") {
    try {
      if (!globalPoints) throw new Error("Точки не инициализированы");
      const { candidateIndices, clickPoint, clusterDistance, searchRadius } = e.data;
      const eps = clusterDistance;
      const r2 = searchRadius * searchRadius;

      // === 1. Фильтрация по радиусу (XZ) ===
      const localPoints: Point[] = [];
      const indexMap: number[] = [];
      for (const idx of candidateIndices) {
        const p = globalPoints[idx];
        const dx = p.x - clickPoint.x;
        const dz = p.z - clickPoint.z;
        if (dx * dx + dz * dz <= r2) {
          localPoints.push(p);
          indexMap.push(idx);
        }
      }

      if (localPoints.length < 5) {
        (self as any).postMessage({ success: true, result: { selectedCluster: [] } });
        return;
      }

      // === 2. Поиск уровня пола через усечённую сортировку ===
      const ys = localPoints.map(p => p.y).sort((a, b) => a - b);

      const discardCount = Math.min(20, Math.floor(localPoints.length * 0.05)); // отбрасываем нижние 5% или 20 точек
      const floorSampleCount = Math.min(30, ys.length - discardCount);

      if (floorSampleCount <= 0) {
        console.warn("Недостаточно точек для определения пола");
        (self as any).postMessage({ success: true, result: { selectedCluster: [] } });
        return;
      }

      // вычисляем уровень пола как среднее (или медиану) ближайших к нему точек
      const floorYs = ys.slice(discardCount, discardCount + floorSampleCount);
      const floorLevel = floorYs.reduce((a, b) => a + b, 0) / floorYs.length;

      // границы пола
      const y_min_floor = Math.min(...ys);
      const y_max_floor = floorLevel + FLOOR_THICKNESS;

      // === 3. Исключаем точки пола ===
      const filteredPoints: Point[] = [];
      const filteredIndexMap: number[] = [];
      for (let i = 0; i < localPoints.length; i++) {
        const p = localPoints[i];
        if (p.y > y_max_floor) { // оставляем только точки выше пола
          filteredPoints.push(p);
          filteredIndexMap.push(indexMap[i]);
        }
      }

      if (filteredPoints.length < 5) {
        console.log("После удаления пола точек почти не осталось");
        (self as any).postMessage({ success: true, result: { selectedCluster: [] } });
        return;
      }

      // === 4. Кластеризация оставшихся точек ===
      const clusters = gridDBSCAN(filteredPoints, eps, 5);

      if (clusters.length === 0) {
        (self as any).postMessage({ success: true, result: { selectedCluster: [] } });
        return;
      }

      // === 5. Выбираем ближайший кластер к клику ===
      let bestCluster: number[] = [];
      let bestDist = Infinity;

      for (const cluster of clusters) {
        let cx = 0, cy = 0, cz = 0;
        for (const idx of cluster) {
          const p = filteredPoints[idx];
          cx += p.x;
          cy += p.y;
          cz += p.z;
        }
        cx /= cluster.length;
        cy /= cluster.length;
        cz /= cluster.length;

        const dx = cx - clickPoint.x;
        const dy = cy - clickPoint.y;
        const dz = cz - clickPoint.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestDist) {
          bestDist = d2;
          bestCluster = cluster;
        }
      }

      const selectedCluster = bestCluster.map(i => filteredIndexMap[i]);
      const floorPlane = { A: 0, B: 1, C: 0, D: -y_max_floor, yLevel: y_max_floor };

      const result: ClusterResult = {
        success: true,
        result: { selectedCluster, floorPlane },
      };

      (self as any).postMessage(result);
    } catch (error: any) {
      (self as any).postMessage({ success: false, error: error?.message || String(error) });
    }
  }
};

