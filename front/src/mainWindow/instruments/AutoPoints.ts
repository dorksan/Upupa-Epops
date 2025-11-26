import { IInstrument } from "./InstrumentInterface";
import { InstrumentsManager } from "./InstrumentsManager";
import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Matrix4, Vector3 } from "three";
import { CubeAreas } from "./CubeArea/CubeAreas";

export class AutoPoints implements IInstrument {
  private static points = new Set<number>();
  private manager: InstrumentsManager;
  private static currentAutoCube: Mesh | null = null;

  constructor(manager: InstrumentsManager) {
    this.manager = manager;
  }

  static getPointsSet() {
    return AutoPoints.points;
  }

  static getCurrentAutoCube() {
    return AutoPoints.currentAutoCube;
  }

  bind(): void {
    throw new Error("Method not implemented.");
  }

  unbind(): void {}

  reset(doNotUpdate?: boolean): void {
    AutoPoints.points.clear();
    this.removeAutoCube();

    if (doNotUpdate) return;

    this.manager.updatePoints();
  }

  getLabels(): Iterable<number> {
    return AutoPoints.points;
  }

  // Новый метод для обновления точек и создания куба
  updatePointsWithCube(newPoints: Set<number>): void {
    // Удаляем старый куб если он был
    this.removeAutoCube();
    
    // Обновляем точки
    AutoPoints.points.clear();
    newPoints.forEach(idx => AutoPoints.points.add(idx));

    // Создаём новый куб если есть точки
    if (AutoPoints.points.size > 0) {
      this.createOrientedBoundingBox();
    }

    this.manager.updatePoints();
  }

  private removeAutoCube(): void {
    if (AutoPoints.currentAutoCube) {
      // Удаляем куб из сцены
      this.manager.getScene().scene.remove(AutoPoints.currentAutoCube);
      
      // Удаляем из массива кубов если он там есть
      const index = CubeAreas.cubesArray.indexOf(AutoPoints.currentAutoCube);
      if (index !== -1) {
        CubeAreas.cubesArray.splice(index, 1);
      }
      
      // Отключаем transform controls если они привязаны к этому кубу
      if (CubeAreas.transformControls.object === AutoPoints.currentAutoCube) {
        CubeAreas.removeTransformControl(this.manager);
      }
      
      AutoPoints.currentAutoCube = null;
    }
  }

  private createOrientedBoundingBox(): void {
    const posArray = this.manager.getScene().getPointsCoords();
    if (!posArray || AutoPoints.points.size === 0) return;

    // Собираем координаты выбранных точек
    const pointsCoords: Vector3[] = [];
    AutoPoints.points.forEach(idx => {
      const x = posArray[idx * 3];
      const y = posArray[idx * 3 + 1];
      const z = posArray[idx * 3 + 2];
      pointsCoords.push(new Vector3(x, y, z));
    });

    // Вычисляем центр масс
    const centroid = new Vector3();
    pointsCoords.forEach(p => centroid.add(p));
    centroid.divideScalar(pointsCoords.length);

    // Вычисляем ковариационную матрицу
    const covariance = this.computeCovarianceMatrix(pointsCoords, centroid);
    
    // Получаем собственные векторы (главные оси)
    const { eigenvectors, eigenvalues } = this.computeEigenvectors(covariance);

    // Проецируем точки на главные оси
    const projections = pointsCoords.map(p => {
      const relative = p.clone().sub(centroid);
      return {
        x: relative.dot(eigenvectors[0]),
        y: relative.dot(eigenvectors[1]),
        z: relative.dot(eigenvectors[2])
      };
    });

    // Находим минимум и максимум по каждой оси
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    projections.forEach(proj => {
      if (proj.x < minX) minX = proj.x;
      if (proj.x > maxX) maxX = proj.x;
      if (proj.y < minY) minY = proj.y;
      if (proj.y > maxY) maxY = proj.y;
      if (proj.z < minZ) minZ = proj.z;
      if (proj.z > maxZ) maxZ = proj.z;
    });

    // Размеры куба
    const sizeX = Math.max(0.0001, maxX - minX);
    const sizeY = Math.max(0.0001, maxY - minY);
    const sizeZ = Math.max(0.0001, maxZ - minZ);

    // Центр куба в локальных координатах
    const localCenter = new Vector3(
      (minX + maxX) / 2,
      (minY + maxY) / 2,
      (minZ + maxZ) / 2
    );

    // Переводим обратно в мировые координаты
    const worldCenter = centroid.clone().add(
      eigenvectors[0].clone().multiplyScalar(localCenter.x)
    ).add(
      eigenvectors[1].clone().multiplyScalar(localCenter.y)
    ).add(
      eigenvectors[2].clone().multiplyScalar(localCenter.z)
    );

    // Создаём куб
    const geometry = new BoxGeometry(sizeX, sizeY, sizeZ);
    const material = new MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
    });

    AutoPoints.currentAutoCube = new Mesh(geometry, material);
    AutoPoints.currentAutoCube.position.copy(worldCenter);

    // Создаём матрицу поворота из собственных векторов
    const rotationMatrix = new Matrix4();
    rotationMatrix.makeBasis(eigenvectors[0], eigenvectors[1], eigenvectors[2]);
    AutoPoints.currentAutoCube.setRotationFromMatrix(rotationMatrix);

    // Добавляем куб на сцену
    this.manager.getScene().scene.add(AutoPoints.currentAutoCube);
    
    // Добавляем в массив кубов
    CubeAreas.cubesArray.push(AutoPoints.currentAutoCube);

    // Привязываем transform controls
    this.attachTransformControls();
  }

  private attachTransformControls(): void {
    if (!AutoPoints.currentAutoCube || !CubeAreas.transformControls) return;

    CubeAreas.transformControls.attach(AutoPoints.currentAutoCube);
    const helper = CubeAreas.transformControls.getHelper();

    if (!this.manager.getScene().scene.children.includes(helper)) {
      CubeAreas.transformControls.setMode("scale");
      this.manager.getScene().scene.add(helper);
      
      const transformEvent = (event: PointerEvent) => {
        if (event.button === 1) {
          event.preventDefault();
          const modes: ("translate" | "rotate" | "scale")[] = ["translate", "rotate", "scale"];
          const currentMode = CubeAreas.transformControls.getMode();
          const currentIndex = modes.indexOf(currentMode as any);
          const nextIndex = (currentIndex + 1) % modes.length;
          CubeAreas.transformControls.setMode(modes[nextIndex]);
        }
      };

      const transformChangeEvent = () => this.manager.updatePoints();

      this.manager.getContainer().addEventListener("pointerdown", transformEvent);
      CubeAreas.transformControls.addEventListener("objectChange", transformChangeEvent);
    }
  }

  private computeCovarianceMatrix(points: Vector3[], centroid: Vector3): number[][] {
    const matrix = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ];

    points.forEach(p => {
      const dx = p.x - centroid.x;
      const dy = p.y - centroid.y;
      const dz = p.z - centroid.z;

      matrix[0][0] += dx * dx;
      matrix[0][1] += dx * dy;
      matrix[0][2] += dx * dz;
      matrix[1][1] += dy * dy;
      matrix[1][2] += dy * dz;
      matrix[2][2] += dz * dz;
    });

    // Симметричная матрица
    matrix[1][0] = matrix[0][1];
    matrix[2][0] = matrix[0][2];
    matrix[2][1] = matrix[1][2];

    // Нормализация
    const n = points.length;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        matrix[i][j] /= n;
      }
    }

    return matrix;
  }

  private computeEigenvectors(matrix: number[][]): { 
    eigenvectors: Vector3[], 
    eigenvalues: number[] 
  } {
    // Упрощённый метод степенной итерации для нахождения главных компонент
    // Для продакшна лучше использовать библиотеку линейной алгебры
    
    const eigenvectors: Vector3[] = [];
    const eigenvalues: number[] = [];
    const usedMatrix = matrix.map(row => [...row]);

    for (let i = 0; i < 3; i++) {
      let v = new Vector3(Math.random(), Math.random(), Math.random()).normalize();
      
      // Степенная итерация
      for (let iter = 0; iter < 100; iter++) {
        const newV = new Vector3(
          usedMatrix[0][0] * v.x + usedMatrix[0][1] * v.y + usedMatrix[0][2] * v.z,
          usedMatrix[1][0] * v.x + usedMatrix[1][1] * v.y + usedMatrix[1][2] * v.z,
          usedMatrix[2][0] * v.x + usedMatrix[2][1] * v.y + usedMatrix[2][2] * v.z
        );
        v = newV.normalize();
      }

      const eigenvalue = 
        usedMatrix[0][0] * v.x * v.x +
        usedMatrix[1][1] * v.y * v.y +
        usedMatrix[2][2] * v.z * v.z +
        2 * usedMatrix[0][1] * v.x * v.y +
        2 * usedMatrix[0][2] * v.x * v.z +
        2 * usedMatrix[1][2] * v.y * v.z;

      eigenvectors.push(v);
      eigenvalues.push(eigenvalue);

      // Дефлация матрицы
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          usedMatrix[r][c] -= eigenvalue * 
            (r === 0 ? v.x : r === 1 ? v.y : v.z) *
            (c === 0 ? v.x : c === 1 ? v.y : v.z);
        }
      }
    }

    // Ортогонализация Грама-Шмидта для уверенности
    eigenvectors[1].sub(eigenvectors[0].clone().multiplyScalar(
      eigenvectors[1].dot(eigenvectors[0])
    )).normalize();
    
    eigenvectors[2].crossVectors(eigenvectors[0], eigenvectors[1]).normalize();

    return { eigenvectors, eigenvalues };
  }
}
