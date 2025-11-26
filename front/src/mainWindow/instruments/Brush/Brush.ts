import {
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Ray,
  Vector3,
} from "three";
import { MyRayCaster } from "../../MyRayCaster";
import { IInstrument } from "../InstrumentInterface";
import { InstrumentsManager } from "../InstrumentsManager";
import { MyScene } from "../../MyScene";
import { globalKeybindingsManager } from "../../Main";

interface InputChunk {
  Box: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
  };
  indices: number[];
}

interface myVector3 {
  x: number;
  y: number;
  z: number;
}

export class Brush implements IInstrument {
  private static brushWorker: Worker = new Worker(
    new URL("./WorkerBrush.ts", import.meta.url),
    {
      type: "module",
    }
  );

  private static brushWorkerBusy = false;

  static loadPointsToWorker(myScene: MyScene) {
    const posArray = myScene.getPointsCoords() as Float32Array;
    console.log("Передача точек в воркер:", posArray.length / 3);
    Brush.brushWorker.postMessage({
      type: "initPoints",
      posArray: posArray,
    });
  }

  static loadChunksToWorker(chunks: InputChunk[]) {
    Brush.brushWorker.postMessage({ type: "initChunks", chunks: chunks });
  }

  static readonly standardBrushRadius = 0.5;
  static readonly standardBrushDepth = 2;

  private lastMouseEvent: PointerEvent | null = null;
  private manager: InstrumentsManager;
  // Время после которого окошко начинает исчезать, миллисекунды
  private maxClusterInfoTimeout: number = 2000;
  private clusterInfoTimeout: NodeJS.Timeout | null = null;
  private clusterInfoDiv = document.createElement("div");
  private leftMousePressed = false;
  private firstModify = false;
  private secondModify = false;

  private pointerDownHandler: ((event: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((event: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((event: PointerEvent) => void) | null = null;
  private wheelHandler: ((event: WheelEvent) => void) | null = null;
  private keyUpHandler: ((event: KeyboardEvent) => void) | null = null;
  private keyDownHandler: ((event: KeyboardEvent) => void) | null = null;

  private brushMesh: Mesh | null = null;
  private brushRadius = Brush.standardBrushRadius;
  private brushDepth = Brush.standardBrushDepth;
  private chosenPointsFromMouse = new Set<number>();
  private currentPoints: number[] = [];

  private normal = new Vector3();
  private planePoint = new Vector3();

  constructor(manager: InstrumentsManager) {
    this.manager = manager;

    // Инициализация всплывающего окна
    this.clusterInfoDiv.classList.add("cluster-info-popup");
    this.manager.getContainer().appendChild(this.clusterInfoDiv);

    Brush.brushWorker.onmessage = (e) => {
      if (e.data.success) {
        const inputNormal: myVector3 = e.data.normal;
        const inputPlanePoint: myVector3 = e.data.planePoint;
        this.normal.set(inputNormal.x, inputNormal.y, inputNormal.z);
        this.planePoint.set(
          inputPlanePoint.x,
          inputPlanePoint.y,
          inputPlanePoint.z
        );

        this.currentPoints = e.data.resultIndices;
        if (this.leftMousePressed) {
          if (this.firstModify) {
            this.currentPoints.forEach((index) => {
              this.chosenPointsFromMouse.delete(index);
            });
          } else {
            this.currentPoints.forEach((index) => {
              this.chosenPointsFromMouse.add(index);
            });
          }
        }

        if (!this.brushMesh) {
          this.brushMesh = this.createBrushCylinder();
          this.manager.getScene().scene.add(this.brushMesh);
        }

        // Ось цилиндра (обычно Y)
        const axis = new Vector3(0, 1, 0);

        // Кватернион для ориентации цилиндра вдоль this.normal
        const quaternion = new Quaternion().setFromUnitVectors(
          axis,
          this.normal.clone().normalize()
        );
        this.brushMesh.quaternion.copy(quaternion);

        // Позиция цилиндра с учётом смещения по нормали
        this.brushMesh.position
          .copy(this.planePoint)
          .add(this.normal.clone().multiplyScalar(-this.brushDepth / 2));

        // Масштабирование: по X и Z — радиус, по Y — высота (глубина)
        this.brushMesh.scale.set(
          this.brushRadius,
          this.brushDepth,
          this.brushRadius
        );
      } else {
        if (this.brushMesh) {
          this.disposeMesh(this.brushMesh);
          this.brushMesh = null;
        }
        this.currentPoints.length = 0;
      }
      this.manager.updatePoints();
      Brush.brushWorkerBusy = false;
    };
  }

  bind(): void {
    if (!this.pointerDownHandler) {
      this.pointerDownHandler = (event: PointerEvent) => this.mouseDown(event);
      this.manager
        .getContainer()
        .addEventListener("pointerdown", this.pointerDownHandler);
    }

    if (!this.pointerMoveHandler) {
      this.pointerMoveHandler = (event: PointerEvent) => this.moveBrush(event);
      this.manager
        .getContainer()
        .addEventListener("pointermove", this.pointerMoveHandler);
    }

    if (!this.pointerUpHandler) {
      this.pointerUpHandler = (event: PointerEvent) => this.mouseUp(event);
      this.manager
        .getContainer()
        .addEventListener("pointerup", this.pointerUpHandler);
    }

    if (!this.wheelHandler) {
      this.wheelHandler = (event: WheelEvent) => this.wheelProceed(event);
      this.manager.getContainer().addEventListener("wheel", this.wheelHandler);
    }

    if (!this.keyUpHandler) {
      this.keyUpHandler = (event: KeyboardEvent) => this.keyUp(event);
      window.addEventListener("keyup", this.keyUpHandler);
    }

    if (!this.keyDownHandler) {
      this.keyDownHandler = (event: KeyboardEvent) => this.keyDown(event);
      window.addEventListener("keydown", this.keyDownHandler);
    }

    document.body.style.cursor = "crosshair";
  }

  unbind(): void {
    if (this.pointerDownHandler) {
      this.manager
        .getContainer()
        .removeEventListener("pointerdown", this.pointerDownHandler);
      this.pointerDownHandler = null;
    }

    if (this.pointerMoveHandler) {
      this.manager
        .getContainer()
        .removeEventListener("pointermove", this.pointerMoveHandler);
      this.pointerMoveHandler = null;
    }

    if (this.pointerUpHandler) {
      this.manager
        .getContainer()
        .removeEventListener("pointerup", this.pointerUpHandler);
      this.pointerUpHandler = null;
    }

    if (this.wheelHandler) {
      this.manager
        .getContainer()
        .removeEventListener("wheel", this.wheelHandler);
      this.wheelHandler = null;
    }

    if (this.keyUpHandler) {
      window.removeEventListener("keyup", this.keyUpHandler);
      this.keyUpHandler = null;
    }

    if (this.keyDownHandler) {
      window.removeEventListener("keydown", this.keyDownHandler);
      this.keyDownHandler = null;
    }

    if (this.brushMesh) {
      this.disposeMesh(this.brushMesh);
      this.brushMesh = null;
    }

    this.currentPoints.length = 0;
    document.body.style.cursor = "default";
    this.manager.updatePoints();
  }

  reset(doNotUpdate?: boolean): void {
    if (this.brushMesh) {
      this.disposeMesh(this.brushMesh);
      this.brushMesh = null;
    }
    this.currentPoints.length = 0;

    this.chosenPointsFromMouse.clear();

    if (doNotUpdate) return;

    this.manager.updatePoints();
  }

  getLabels(): Iterable<number> {
    return [...this.chosenPointsFromMouse, ...this.currentPoints];
  }

  private keyDown(event: KeyboardEvent) {
    if (event.repeat) return;

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyOne")) {
      this.firstModify = true;
    }

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyTwo")) {
      this.secondModify = true;
    }
  }

  private keyUp(event: KeyboardEvent) {
    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyOne")) {
      this.firstModify = false;
    }

    if (globalKeybindingsManager.matchesAction(event, "instrumentModifyTwo")) {
      this.secondModify = false;
    }
  }

  private wheelProceed(event: WheelEvent) {
    if (Brush.brushWorkerBusy) return;

    if (
      (this.firstModify && this.secondModify) ||
      (!this.firstModify && !this.secondModify)
    )
      return;

    if (this.firstModify) {
      const deltaRadius = -event.deltaY * 0.001;
      const newRadius = Math.max(0.1, this.brushRadius + deltaRadius);
      this.brushRadius = newRadius;
      this.showClusterInfo(
        `Радиус кисточки: <strong>${this.brushRadius.toFixed(3)}</strong>`
      );
    }

    if (this.secondModify) {
      const deltaDepth = -event.deltaY * 0.001;
      const newDepth = Math.max(0.1, this.brushDepth + deltaDepth);
      this.brushDepth = newDepth;
      this.showClusterInfo(
        `Глубина кисточки: <strong>${this.brushDepth.toFixed(3)}</strong>`
      );
    }

    if (this.lastMouseEvent) {
      this.startWorker(this.lastMouseEvent);
    }
  }

  private mouseDown(event: PointerEvent) {
    if (event.button === 0) {
      this.leftMousePressed = true;
      this.startWorker(event);
    }

    if (event.button === 1) {
      if (Brush.brushWorkerBusy) return;

      if (
        (this.firstModify && this.secondModify) ||
        (!this.firstModify && !this.secondModify)
      )
        return;

      if (this.firstModify) {
        this.brushRadius = Brush.standardBrushRadius;
        this.showClusterInfo(
          `Сброс радиуса кисточки: <strong>${this.brushRadius.toFixed(
            3
          )}</strong>`
        );
      }

      if (this.secondModify) {
        this.brushDepth = Brush.standardBrushDepth;
        this.showClusterInfo(
          `Стандартная глубина кисточки: <strong>${this.brushDepth.toFixed(
            3
          )}</strong>`
        );
      }

      if (this.lastMouseEvent) {
        this.startWorker(this.lastMouseEvent);
      }
    }
  }

  private mouseUp(event: PointerEvent) {
    if (event.button === 0) {
      this.leftMousePressed = false;
    }
  }

  private moveBrush(event: PointerEvent) {
    this.startWorker(event);
  }

  private startWorker(event: PointerEvent) {
    if (Brush.brushWorkerBusy) return;
    this.lastMouseEvent = event;
    const ray = MyRayCaster._getRay(
      event,
      this.manager.getContainer(),
      this.manager.getCamera()
    );

    if (!ray) return;

    if (Brush.brushWorkerBusy) return;
    Brush.brushWorkerBusy = true;

    const rayOrigin: myVector3 = {
      x: ray.origin.x,
      y: ray.origin.y,
      z: ray.origin.z,
    };

    const rayDirection: myVector3 = {
      x: ray.direction.x,
      y: ray.direction.y,
      z: ray.direction.z,
    };

    const cameraPosition = this.manager.getCamera().getCameraPosition();

    const myCameraPosition: myVector3 = {
      x: cameraPosition.x,
      y: cameraPosition.y,
      z: cameraPosition.z,
    };

    Brush.brushWorker.postMessage({
      type: "input",
      rayOriginInput: rayOrigin,
      rayDirectionInput: rayDirection,
      cameraPositionInput: myCameraPosition,
      brushRadius: this.brushRadius,
      brushDepth: this.brushDepth,
    });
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

  private createBrushCylinder(): Mesh {
    const geometry = new CylinderGeometry(1, 1, 1, 32);
    const material = new MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
    });

    const cylinder = new Mesh(geometry, material);

    return cylinder;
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
}
