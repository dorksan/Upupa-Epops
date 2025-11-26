import {
  Box3,
  BoxGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { IInstrument } from "../InstrumentInterface";
import { InstrumentsManager } from "../InstrumentsManager";
import { _maxPushIndicesSize, MyRayCaster } from "../../MyRayCaster";
import { MyTransformControls } from "../../transformControls/MyTransformControls";
import { MyScene } from "../../MyScene";
import "../../../styles/ClusterInfoPopup.css";
import { globalKeybindingsManager } from "../../Main";

type modeChanged = "fromUsualToSmart" | "fromSmartToUsual" | "doNotChange";
type TransformControlsMode = "translate" | "rotate" | "scale";

export class CubeAreas implements IInstrument {
  private unbindInstrumentsAfterSmartClick = false;
  private unbindInstrumentsAfterUsualClick = true;
  private static currentCube: Mesh | null = null;
  public static cubesArray: Mesh[] = [];

  public static transformControls: MyTransformControls;
  private static transformControlsModes: TransformControlsMode[] = [
    "translate",
    "rotate",
    "scale",
  ];

  private static currentTransformControlsModeIndex = 2;

  private static transformEvent: ((event: PointerEvent) => void) | null = null;
  private static transformChangeEvent: (() => void) | null = null;

  private static changeTransformMode(event: PointerEvent) {
    if (!CubeAreas.transformControls) {
      throw new Error("transformControl is not initialized!");
    }

    if (event.button === 1) {
      event.preventDefault();
      CubeAreas.currentTransformControlsModeIndex =
        (CubeAreas.currentTransformControlsModeIndex + 1) %
        CubeAreas.transformControlsModes.length;
      CubeAreas.transformControls.setMode(
        CubeAreas.transformControlsModes[
          CubeAreas.currentTransformControlsModeIndex
        ]
      );
      console.log(
        "TransformControl mode changed to:",
        CubeAreas.transformControlsModes[
          CubeAreas.currentTransformControlsModeIndex
        ]
      );
    }
  }

  public static removeTransformControl(manager: InstrumentsManager) {
    if (!CubeAreas.transformControls) {
      throw new Error("transformControl is not initialized!");
    }

    const helper = CubeAreas.transformControls.getHelper();
    if (manager.getScene().scene.children.includes(helper)) {
      manager.getScene().scene.remove(helper);

      CubeAreas.transformControls.detach();
      manager
        .getContainer()
        .removeEventListener(
          "pointerdown",
          CubeAreas.transformEvent as (event: PointerEvent) => void
        );
      CubeAreas.transformControls.removeEventListener(
        "objectChange",
        CubeAreas.transformChangeEvent as () => void
      );
    }
  }

  private static clusteringWorker: Worker | null = null;

  static loadPointsToWorker(myScene: MyScene) {
    const posArray = myScene.getPointsCoords() as Float32Array;
    console.log("Передача точек в воркер:", posArray.length / 3);
    CubeAreas.clusteringWorker?.postMessage({
      type: "init",
      posArray: posArray,
    });
  }

  private manager: InstrumentsManager;

  private lastCamPos: Vector3 | null = null;

  private activeClusterDistance = false;
  private activeSearchRadius = false;

  private tempClusteredPoints = new Set<number>();
  private clusteringInProgress: boolean = false;
  private clusteringActive: boolean = true;
  private lastMouseEvent: PointerEvent | null = null;
  private static readonly standardSearchRadius = 3.0;
  private static readonly standardClusterDistance = 0.6;
  private clusterDistance: number = CubeAreas.standardClusterDistance; // Параметр для кластеризации (можно изменять)
  private clusterSearchRadius: number = CubeAreas.standardSearchRadius; // Радиус поиска чанков вокруг точки наведения

  private pointerHandler: {
    down: (event: PointerEvent) => void;
    move: (event: PointerEvent) => void;
    wheel: (event: WheelEvent) => void;
    wheelDown: (event: PointerEvent) => void;
    keyDown: (event: KeyboardEvent) => void;
    keyUp: (event: KeyboardEvent) => void;
  } | null = null;

  // Время после которого окошко начинает исчезать, миллисекунды
  private maxClusterInfoTimeout: number = 2000;
  private clusterInfoTimeout: NodeJS.Timeout | null = null;
  private clusterInfoDiv = document.createElement("div");

  constructor(manager: InstrumentsManager) {
    this.manager = manager;

    // Инициализация всплывающего окна
    this.clusterInfoDiv.classList.add("cluster-info-popup");
    this.manager.getContainer().appendChild(this.clusterInfoDiv);

    CubeAreas.transformControls = new MyTransformControls(
      this.manager.getCamera().camera,
      this.manager.getRenderer().getDomElement()
    );

    CubeAreas.transformControls.space = "local";
    this.initClusteringWorker();
  }
  bind(): void {
    if (this.pointerHandler) return;

    const down = (event: PointerEvent) => this.click(event);
    const move = (event: PointerEvent) => this.move(event);
    const wheel = (event: WheelEvent) => this.setClusterDistanceOrRadius(event);
    const wheelDown = (event: PointerEvent) =>
      this.resetClusterDistanceOrRadius(event);
    const keyDown = (event: KeyboardEvent) => this.keyDown(event);
    const keyUp = (event: KeyboardEvent) => this.keyUp(event);

    this.pointerHandler = { down, move, wheel, wheelDown, keyDown, keyUp };

    const container = this.manager.getContainer();
    container.addEventListener("pointerdown", down);
    container.addEventListener("pointermove", move);
    container.addEventListener("wheel", wheel);
    container.addEventListener("pointerdown", wheelDown);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    document.body.style.cursor = "cell";
  }

  unbind(): void {
    if (this.pointerHandler) {
      if (CubeAreas.currentCube) {
        this.disposeMesh(CubeAreas.currentCube);
        CubeAreas.currentCube = null;
      }

      this.tempClusteredPoints.clear();
      this.lastMouseEvent = null;

      const container = this.manager.getContainer();
      container.removeEventListener("pointerdown", this.pointerHandler.down);
      container.removeEventListener("pointermove", this.pointerHandler.move);
      container.removeEventListener("wheel", this.pointerHandler.wheel);
      container.removeEventListener(
        "pointerdown",
        this.pointerHandler.wheelDown
      );
      window.removeEventListener("keydown", this.pointerHandler.keyDown);
      window.removeEventListener("keyup", this.pointerHandler.keyUp);
      this.pointerHandler = null;

      this.activeClusterDistance = false;
      this.activeSearchRadius = false;

      this.manager.updatePoints();
    }
    document.body.style.cursor = "default";
  }

  reset(doNotUpdate?: boolean): void {
    CubeAreas.removeTransformControl(this.manager);

    if (CubeAreas.cubesArray.length > 0) {
      CubeAreas.cubesArray.forEach((element) => {
        this.disposeMesh(element);
      });
      CubeAreas.cubesArray.length = 0;
    }

    if (doNotUpdate) return;

    this.manager.updatePoints();
  }

  getLabels(): Iterable<number> {
    const resultSet = new Set<number>();

    if (this.tempClusteredPoints.size > 0) {
      this.tempClusteredPoints.forEach((idx) => resultSet.add(idx));
    }

    if (CubeAreas.cubesArray.length > 0) {
      for (let i = 0; i < CubeAreas.cubesArray.length; i++) {
        const cube = CubeAreas.cubesArray[i];
        const intersections = MyRayCaster.getPointsInsideBox(
          cube,
          this.manager.getScene()
        );

        if (intersections) {
          intersections.forEach((el) => resultSet.add(el.index));
        }
      }
    }

    if (CubeAreas.currentCube) {
      const intersections = MyRayCaster.getPointsInsideBox(
        CubeAreas.currentCube,
        this.manager.getScene()
      );
      if (intersections) {
        intersections.forEach((el) => resultSet.add(el.index));
      }
    }

    return resultSet;
  }

  private initClusteringWorker() {
    CubeAreas.clusteringWorker = new Worker(
      new URL("./Worker_clustering.ts", import.meta.url),
      { type: "module" }
    );
    CubeAreas.clusteringWorker.onmessage = (e) => {
      if (e.data.success) {
        const result = e.data.result;
        this.tempClusteredPoints.clear();

        if (result.selectedCluster && result.selectedCluster.length > 0) {
          result.selectedCluster.forEach((idx: number) =>
            this.tempClusteredPoints.add(idx)
          );
          this.manager.updatePoints();
        }
      } else {
        console.error("Clustering error:", e.data.error);
      }
      const event = new CustomEvent("clusteringDone");
      window.dispatchEvent(event);
      this.clusteringInProgress = false;
    };
  }

  private checkCheckBox(): modeChanged {
    const smartSelectCheckbox = document.getElementById(
      "smart-select"
    ) as HTMLInputElement;

    if (smartSelectCheckbox?.checked) {
      return this.clusteringActive ? "doNotChange" : "fromUsualToSmart";
    }

    return this.clusteringActive ? "fromSmartToUsual" : "doNotChange";
  }

  private move(event: PointerEvent) {
    const mode = this.checkCheckBox();

    if (mode === "fromUsualToSmart") {
      this.clusteringActive = true;
      this.tempClusteredPoints.clear();
    }

    if (mode === "fromSmartToUsual") {
      this.clusteringActive = false;
      this.tempClusteredPoints.clear();
    }

    this.clusteringActive ? this.moveSmart(event) : this.moveUsual(event);
  }

  private moveUsual(event: PointerEvent) {
    const normal = new Vector3(0, 1, 0);
    const camPos = this.manager.getCamera().getCameraPosition();

    if (
      !this.lastCamPos ||
      camPos.distanceTo(this.lastCamPos) >
        this.manager.getFloatUpdateDistance() ||
      !this.manager.getYLevel()
    ) {
      this.manager.calculateYLevel();
      this.lastCamPos = camPos.clone();
    }

    const center = MyRayCaster.planeRaycastGetIntersectPoint(
      event,
      this.manager.getContainer(),
      this.manager.getCamera(),
      normal,
      this.manager.getYLevel() as number
    );

    if (!center) return;

    if (!CubeAreas.currentCube) {
      const geometry = new BoxGeometry(1, 1, 1);
      const material = new MeshBasicMaterial({
        color: 0xff0000,
        transparent: true,
        opacity: 0.5,
        side: DoubleSide,
      });
      CubeAreas.currentCube = new Mesh(geometry, material);
      this.manager.getScene().scene.add(CubeAreas.currentCube);
    }
    center.y += 0.7; // Для того, чтобы куб появлялся нижней гранью на полу
    CubeAreas.currentCube.position.copy(center);
    this.manager.updatePoints();
  }

  private moveSmart(event: PointerEvent) {
    this.lastMouseEvent = event;

    // Не запускаем новую кластеризацию, если предыдущая еще выполняется
    if (this.clusteringInProgress) return;

    this.performClustering(event);
  }

  private performClustering(event: PointerEvent) {
    if (!CubeAreas.clusteringWorker || !this.manager.getScene().chunks) return;

    // 1) Пытаемся найти пересечение с точками
    const threshold = 0.3;
    const intersections = MyRayCaster.beamRayCastGetPointsIndices(
      event,
      this.manager.getContainer(),
      this.manager.getCamera(),
      this.manager.getScene(),
      threshold
    );

    let clickPoint: Vector3 | null = null;

    if (intersections && intersections.length > 0) {
      clickPoint = intersections[0].position;
    } else {
      const yLevel = this.manager.calculateYLevel(3.0);
      if (yLevel !== undefined) {
        const normal = new Vector3(0, 1, 0);
        const planePoint = MyRayCaster.planeRaycastGetIntersectPoint(
          event,
          this.manager.getContainer(),
          this.manager.getCamera(),
          normal,
          yLevel
        );
        if (planePoint) clickPoint = planePoint;
      }
    }

    if (!clickPoint) {
      this.tempClusteredPoints.clear();
      this.manager.updatePoints();
      return;
    }

    // 2) Находим кандидатов из чанков (глобальные индексы)
    const candidateIndices = this.getNearbyChunkIndices(
      clickPoint,
      this.clusterSearchRadius
    );

    if (candidateIndices.length === 0) {
      this.tempClusteredPoints.clear();
      this.manager.updatePoints();
      return;
    }

    this.clusteringInProgress = true;

    // 3) Отправляем в воркер только индексы кандидатов
    // Воркер сам отфильтрует их по радиусу, используя глобальный массив точек
    CubeAreas.clusteringWorker.postMessage({
      type: "cluster",
      candidateIndices: candidateIndices,
      clickPoint: { x: clickPoint.x, y: clickPoint.y, z: clickPoint.z },
      clusterDistance: this.clusterDistance,
      searchRadius: this.clusterSearchRadius,
    });
  }

  private getNearbyChunkIndices(point: Vector3, radius: number): number[] {
    const chunks = this.manager.getScene().chunks;
    if (!chunks) return [];

    const candidateIndices: number[] = [];
    const searchBox = new Box3(
      new Vector3(point.x - radius, point.y - radius, point.z - radius),
      new Vector3(point.x + radius, point.y + radius, point.z + radius)
    );

    const posArray = this.manager.getScene().getPointsCoords();

    if (!posArray) return [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!searchBox.intersectsBox(chunk.box)) continue;
      const indicesCount = chunk.indices.length;

      if (indicesCount <= _maxPushIndicesSize) {
        candidateIndices.push(...chunk.indices);
      } else {
        for (
          let start = 0;
          start < indicesCount;
          start += _maxPushIndicesSize
        ) {
          const end = Math.min(start + _maxPushIndicesSize, indicesCount);
          candidateIndices.push(...chunk.indices.slice(start, end));
        }
      }
    }
    return candidateIndices;
  }

  private click(event: PointerEvent) {
    this.clusteringActive ? this.clickSmart(event) : this.clickUsual(event);
  }

  private clickUsual(event: PointerEvent) {
    if (event.button !== 0) return;
    if (!CubeAreas.currentCube) return;

    if (!CubeAreas.transformControls) {
      throw new Error("transformControl is not initialized!");
    }

    CubeAreas.transformControls.attach(CubeAreas.currentCube);

    const helper = CubeAreas.transformControls.getHelper();

    if (!this.manager.getScene().scene.children.includes(helper)) {
      CubeAreas.transformControls.setMode(
        CubeAreas.transformControlsModes[
          CubeAreas.currentTransformControlsModeIndex
        ]
      );
      this.manager.getScene().scene.add(helper);
      CubeAreas.transformEvent = (event) =>
        CubeAreas.changeTransformMode(event);

      CubeAreas.transformChangeEvent = () => this.manager.updatePoints();
      this.manager
        .getContainer()
        .addEventListener("pointerdown", CubeAreas.transformEvent);
      CubeAreas.transformControls.addEventListener(
        "objectChange",
        CubeAreas.transformChangeEvent
      );
    }

    CubeAreas.cubesArray.push(CubeAreas.currentCube);
    CubeAreas.currentCube = null;
    if (this.unbindInstrumentsAfterUsualClick) {
      this.manager.unbindInstruments();
    }
    this.manager.updatePoints();
  }

  private clickSmart(event: PointerEvent) {
    if (event.button !== 0) return;

    // Если нет выделенных точек кластеризацией — выходим
    if (this.tempClusteredPoints.size === 0) return;

    const posArray = this.manager.getScene().getPointsCoords();
    if (!posArray) return;

    // Вычисляем bbox выделенных точек
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    this.tempClusteredPoints.forEach((idx) => {
      const x = posArray[idx * 3];
      const y = posArray[idx * 3 + 1];
      const z = posArray[idx * 3 + 2];

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    });

    // Создаём куб по bbox
    const sizeX = Math.max(0.0001, maxX - minX);
    const sizeY = Math.max(0.0001, maxY - minY);
    const sizeZ = Math.max(0.0001, maxZ - minZ);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const centerZ = (minZ + maxZ) / 2;

    const geometry = new BoxGeometry(sizeX, sizeY, sizeZ);
    const material = new MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
    });

    const cube = new Mesh(geometry, material);
    cube.position.set(centerX, centerY, centerZ);

    // Добавляем куб на сцену
    this.manager.getScene().scene.add(cube);
    CubeAreas.cubesArray.push(cube);

    // Очистить временные точки и выключить SmartSelection
    this.tempClusteredPoints.clear();
    //this._updatePoints();
    this.clusteringActive = false;
    this.lastMouseEvent = null;

    // Отключаем слушатели smartSelection
    if (this.unbindInstrumentsAfterSmartClick) {
      this.manager.unbindInstruments();
    }

    if (!CubeAreas.transformControls) {
      throw new Error("transformControl is not initialized!");
    }

    // Прикрепляем transformControl к новому кубу (аналогично _addCube)
    CubeAreas.transformControls.attach(cube);
    const helper = CubeAreas.transformControls.getHelper();

    if (!this.manager.getScene().scene.children.includes(helper)) {
      CubeAreas.transformControls.setMode(
        CubeAreas.transformControlsModes[
          CubeAreas.currentTransformControlsModeIndex
        ]
      );
      this.manager.getScene().scene.add(helper);
      CubeAreas.transformEvent = (event) =>
        CubeAreas.changeTransformMode(event);
      CubeAreas.transformChangeEvent = () => this.manager.updatePoints();

      this.manager
        .getContainer()
        .addEventListener("pointerdown", CubeAreas.transformEvent);
      CubeAreas.transformControls.addEventListener(
        "objectChange",
        CubeAreas.transformChangeEvent
      );
    }
    //console.log(this.cubesArray.length)
    // Обновляем выделение (теперь точки внутри куба считаются выделенными)
    this.manager.updatePoints();
  }

  private setClusterDistanceOrRadius(event: WheelEvent) {
    if (!this.clusteringActive) return;

    if (
      (this.activeClusterDistance && this.activeSearchRadius) ||
      (!this.activeClusterDistance && !this.activeSearchRadius)
    )
      return;

    if (this.activeSearchRadius) {
      const deltaRadius = -event.deltaY * 0.01;
      const newRadius = Math.max(0, this.clusterSearchRadius + deltaRadius);
      this.clusterSearchRadius = newRadius;
      this.showClusterInfo(
        `Радиус поиска кластера: <strong>${this.clusterSearchRadius.toFixed(
          3
        )}</strong>`
      );
    }

    if (this.activeClusterDistance) {
      const deltaDistance = -event.deltaY * 0.0001;
      const newDistance = Math.max(0, this.clusterDistance + deltaDistance);
      this.clusterDistance = newDistance;
      this.showClusterInfo(
        `Максимальное расстояние между точками в кластере: <strong>${this.clusterDistance.toFixed(
          3
        )}</strong>`
      );
    }

    // Перезапускаем кластеризацию с новым параметром
    if (this.clusteringActive && this.lastMouseEvent) {
      this.performClustering(this.lastMouseEvent);
    }
  }

  private resetClusterDistanceOrRadius(event: PointerEvent) {
    if ((event.buttons & 4) !== 4) return;

    if (!this.clusteringActive) return;

    if (
      (this.activeClusterDistance && this.activeSearchRadius) ||
      (!this.activeClusterDistance && !this.activeSearchRadius)
    )
      return;

    if (this.activeSearchRadius) {
      this.clusterSearchRadius = CubeAreas.standardSearchRadius;
      this.showClusterInfo(
        `Сброс радиуса поиска кластера: <strong>${this.clusterSearchRadius.toFixed(
          3
        )}</strong>`
      );
    }

    if (this.activeClusterDistance) {
      this.clusterDistance = CubeAreas.standardClusterDistance;
      this.showClusterInfo(
        `Сброс максимального расстояния между точками в кластере: <strong>${this.clusterDistance.toFixed(
          3
        )}</strong>`
      );
    }

    if (this.clusteringActive && this.lastMouseEvent) {
      this.performClustering(this.lastMouseEvent);
    }
  }

  private keyUp(event: KeyboardEvent) {
    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyOne")) {
      this.activeClusterDistance = false;
    }

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyTwo")) {
      this.activeSearchRadius = false;
    }
  }

  private keyDown(event: KeyboardEvent) {
    if (event.repeat) return;

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyOne")) {
      this.activeClusterDistance = true;
    }

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyTwo")) {
      this.activeSearchRadius = true;
    }
  }

  private showClusterInfo(message: string) {
    // Обновляем число
    this.clusterInfoDiv.innerHTML = message;

    // Показываем окно
    this.clusterInfoDiv.classList.add("show");

    // Сбрасываем таймер скрытия
    if (this.clusterInfoTimeout) {
      clearTimeout(this.clusterInfoTimeout);
    }
    // Скрываем окно через 2 секунды, если не вызывается снова
    this.clusterInfoTimeout = setTimeout(() => {
      if (this.clusterInfoDiv) {
        this.clusterInfoDiv.classList.remove("show");
      }
    }, this.maxClusterInfoTimeout);
  }

  private disposeMesh(mesh: Mesh) {
    this.manager.getScene().scene.remove(mesh);
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }

    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((mat) => mat.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  }

  // Метод для добавления куба
  public async setCubeFromOutside(clickPoint: Vector3) {
    if (!CubeAreas.clusteringWorker || !this.manager.getScene().chunks) return;

    if (!clickPoint) {
      this.tempClusteredPoints.clear();
      this.manager.updatePoints();
      return;
    }

    // 2) Находим кандидатов из чанков (глобальные индексы)
    const candidateIndices = this.getNearbyChunkIndices(
      clickPoint,
      this.clusterSearchRadius
    );

    if (candidateIndices.length === 0) {
      this.tempClusteredPoints.clear();
      this.manager.updatePoints();
      return;
    }

    this.clusteringInProgress = true;

    // 3) Отправляем в воркер только индексы кандидатов
    // Воркер сам отфильтрует их по радиусу, используя глобальный массив точек
    CubeAreas.clusteringWorker.postMessage({
      type: "cluster",
      candidateIndices: candidateIndices,
      clickPoint: { x: clickPoint.x, y: clickPoint.y, z: clickPoint.z },
      clusterDistance: this.clusterDistance,
      searchRadius: this.clusterSearchRadius,
    });

    await new Promise<void>((resolve) => {
      function handler() {
        window.removeEventListener("clusteringDone", handler);
        resolve();
      }
      window.addEventListener("clusteringDone", handler);
    });

    // Здесь пишем код, который должен выполниться после события!
    console.log("Кластеризация завершена - продолжаем работу внутри функции");

    // Если нет выделенных точек кластеризацией — выходим
    if (this.tempClusteredPoints.size === 0) return;

    const posArray = this.manager.getScene().getPointsCoords();
    if (!posArray) return;

    // Вычисляем bbox выделенных точек
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    this.tempClusteredPoints.forEach((idx) => {
      const x = posArray[idx * 3];
      const y = posArray[idx * 3 + 1];
      const z = posArray[idx * 3 + 2];

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    });

    // Создаём куб по bbox
    const sizeX = Math.max(0.0001, maxX - minX);
    const sizeY = Math.max(0.0001, maxY - minY);
    const sizeZ = Math.max(0.0001, maxZ - minZ);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const centerZ = (minZ + maxZ) / 2;

    const geometry = new BoxGeometry(sizeX, sizeY, sizeZ);
    const material = new MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
    });

    const cube = new Mesh(geometry, material);
    cube.position.set(centerX, centerY, centerZ);

    // Добавляем куб на сцену
    this.manager.getScene().scene.add(cube);
    CubeAreas.cubesArray.push(cube);

    // Очистить временные точки и выключить SmartSelection
    this.tempClusteredPoints.clear();
    //this._updatePoints();
    this.clusteringActive = false;
    this.lastMouseEvent = null;

    // Отключаем слушатели smartSelection
    if (this.unbindInstrumentsAfterSmartClick) {
      this.manager.unbindInstruments();
    }

    if (!CubeAreas.transformControls) {
      throw new Error("transformControl is not initialized!");
    }

    // Прикрепляем transformControl к новому кубу (аналогично _addCube)
    CubeAreas.transformControls.attach(cube);
    const helper = CubeAreas.transformControls.getHelper();

    if (!this.manager.getScene().scene.children.includes(helper)) {
      CubeAreas.transformControls.setMode(
        CubeAreas.transformControlsModes[
          CubeAreas.currentTransformControlsModeIndex
        ]
      );
      this.manager.getScene().scene.add(helper);
      CubeAreas.transformEvent = (event) =>
        CubeAreas.changeTransformMode(event);
      CubeAreas.transformChangeEvent = () => this.manager.updatePoints();

      this.manager
        .getContainer()
        .addEventListener("pointerdown", CubeAreas.transformEvent);
      CubeAreas.transformControls.addEventListener(
        "objectChange",
        CubeAreas.transformChangeEvent
      );
    }
    //console.log(this.cubesArray.length)
    // Обновляем выделение (теперь точки внутри куба считаются выделенными)
    this.manager.updatePoints();
  }
}
