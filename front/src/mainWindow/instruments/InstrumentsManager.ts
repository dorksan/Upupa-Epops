import { TypedArray } from "three";
import { HistoryHolder } from "../HistoryHolder";
import { MyCamera } from "../camera/MyCamera";
import { MyScene } from "../MyScene";
import { MySubWindow as MySubWindow } from "../subWindow/MySubWindow";
import { IInstrument } from "./InstrumentInterface";
import { AutoPoints } from "./AutoPoints";
import { Brush } from "./Brush/Brush";
import { CubeAreas } from "./CubeArea/CubeAreas";
import { MyRenderer } from "../MyRenderer";
import { DeleteCubeArea } from "./CubeArea/DeleteCubeArea";
import { SelectCubeArea } from "./CubeArea/SelectCubeArea";

export class InstrumentsManager {
  private container: HTMLCanvasElement;
  private myCamera: MyCamera;
  private myScene: MyScene;
  private mySubWindow: MySubWindow;
  private historyHolder: HistoryHolder;
  private myRenderer: MyRenderer;

  private oldLabels: number[] | null = null;
  private pointsIndices = new Set<number>();
  private instruments: IInstrument[] = [];
  private yLevel: number | undefined;
  private floorUpdateDistance = 10.0;

  public cubeAreas: CubeAreas;

  constructor(
    container: HTMLCanvasElement,
    myCamera: MyCamera,
    myScene: MyScene,
    mySubWindow: MySubWindow,
    myRenderer: MyRenderer
  ) {
    this.container = container;
    this.myCamera = myCamera;
    this.myScene = myScene;
    this.mySubWindow = mySubWindow;
    this.myRenderer = myRenderer;
    this.historyHolder = new HistoryHolder(this.myScene, this);

    // Добавляем кисть
    const brash = new Brush(this);
    const brushButton = document.getElementById("brush") as HTMLElement;
    brushButton.addEventListener("click", () => {
      this.unbindInstruments();
      brash.bind();
    });
    this.addInstrument(brash);

    // Добавляем точки с бека
    const autoPoints = new AutoPoints(this);
    this.addInstrument(autoPoints);

    // Добавляем кубические области для выделения
    const cubeAreas = new CubeAreas(this);
    this.cubeAreas = cubeAreas;
    const addButton = document.getElementById("add") as HTMLElement;
    addButton.addEventListener("click", () => {
      this.unbindInstruments();
      cubeAreas.bind();
    });
    this.addInstrument(cubeAreas);

    const selectCubeArea = new SelectCubeArea(this);
    const selectButton = document.getElementById("select") as HTMLElement;
    selectButton.addEventListener("click", () => {
      this.unbindInstruments();
      selectCubeArea.bind();
    });
    this.addInstrument(selectCubeArea);

    const deleteCubeAreas = new DeleteCubeArea(this);
    const deleteButton = document.getElementById("delete") as HTMLElement;
    deleteButton.addEventListener("click", () => {
      this.unbindInstruments();
      deleteCubeAreas.bind();
    });
    this.addInstrument(deleteCubeAreas);

    const cancelButton = document.getElementById("cancel") as HTMLElement;
    cancelButton.addEventListener("click", () => {
      this.unbindInstruments();
      this.resetInstruments();
    });

    const dynamicButton = document.getElementById("dynamic") as HTMLElement;
    dynamicButton.addEventListener("click", () => this.accept(1));

    const staticButton = document.getElementById("static") as HTMLElement;
    staticButton.addEventListener("click", () => this.accept(0));
  }

  getRenderer() {
    return this.myRenderer;
  }

  getYLevel() {
    return this.yLevel;
  }

  getFloatUpdateDistance() {
    return this.floorUpdateDistance;
  }

  getScene() {
    return this.myScene;
  }

  getCamera() {
    return this.myCamera;
  }

  getContainer() {
    return this.container;
  }

  getOldLabels() {
    return this.oldLabels;
  }
  getInstruments(): IInstrument[] {
    return this.instruments;
  }

  getAutoPoints(): AutoPoints | null {
    return this.instruments.find(
      (inst) => inst instanceof AutoPoints
    ) as AutoPoints | null;
  }
  addInstrument(instrument: IInstrument) {
    this.instruments.push(instrument);
  }

  initStartLabels() {
    this.oldLabels = [...(this.myScene.getPointsLabel() as TypedArray)];
  }

  calculateYLevel(radius = 1.0) {
    if (!this.myScene) return 0;

    const camPos = this.myCamera.getCameraPosition();
    const posArray = this.myScene.getPointsCoords();
    if (!posArray || posArray.length < 3) return 0;

    const points = [];

    for (let i = 0; i < posArray.length; i += 3) {
      const dx = posArray[i] - camPos.x;
      const dz = posArray[i + 2] - camPos.z;
      if (dx * dx + dz * dz <= radius * radius) {
        points.push(posArray[i + 1]);
      }
    }

    if (points.length === 0) return 0;

    points.sort((a, b) => a - b);
    const mid = Math.floor(points.length / 2);
    const yLevel =
      points.length % 2 !== 0
        ? points[mid]
        : (points[mid - 1] + points[mid]) / 2;

    this.yLevel = yLevel;
    return yLevel;
  }

  unbindInstruments() {
    this.instruments.forEach((instrument) => {
      instrument.unbind();
    });
  }

  resetInstruments() {
    this.instruments.forEach((instrument) => {
      instrument.reset(true);
    });
    this.updatePoints();
  }

  accept(label: number) {
    if (this.pointsIndices.size > 0) {
      const indices: number[] = [];
      const oldLabels: number[] = [];
      const newLabels: number[] = [];

      this.myScene.updatePointsLabels(this.pointsIndices, label);
      this.pointsIndices.forEach((index) => {
        if (!this.oldLabels) {
          throw new Error("oldLabels are not initialized");
        }
        indices.push(index);
        oldLabels.push(this.oldLabels[index]);
        newLabels.push(label);
        this.oldLabels[index] = label;
      });

      this.historyHolder.addRecord(indices, oldLabels, newLabels);
    }

    this.unbindInstruments();
    this.resetInstruments();
  }

  private setOldLabels(pointsIndices: Iterable<number>) {
    if (!this.oldLabels) throw new Error("oldLabels are not initialized");

    for (const index of pointsIndices) {
      const label = this.oldLabels[index];
      this.myScene.updatePointsLabels([index], label);
    }
  }

  updatePoints() {
    if (this.pointsIndices.size > 0) {
      this.setOldLabels(this.pointsIndices);
    }

    this.pointsIndices.clear();

    // Получение точек из инструментов
    this.instruments.forEach((instrument) => {
      for (const label of instrument.getLabels()) {
        this.pointsIndices.add(label);
      }
    });

    // Если нечего отображать
    if (this.pointsIndices.size < 1) {
      this.mySubWindow.myScene.setPoints(
        null,
        this.mySubWindow.arcballControls
      );
      return;
    }

    this.myScene.updatePointsLabels(this.pointsIndices, 2);
    const posArray = this.myScene.getPointsCoords() as TypedArray;
    const tempArray: number[] = [];

    this.pointsIndices.forEach((index) => {
      const x = posArray[index * 3];
      const y = posArray[index * 3 + 1];
      const z = posArray[index * 3 + 2];
      tempArray.push(x, y, z);
    });

    const newArray = new Float32Array(tempArray);

    this.mySubWindow.myScene.setPoints(
      newArray,
      this.mySubWindow.arcballControls
    );
  }
}
