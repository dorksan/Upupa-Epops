import { MyRayCaster } from "../../MyRayCaster";
import { IInstrument } from "../InstrumentInterface";
import { InstrumentsManager } from "../InstrumentsManager";
import { CubeAreas } from "./CubeAreas";

export class DeleteCubeArea implements IInstrument {
  private pointerDownHandler: ((event: PointerEvent) => void) | null = null;
  private manager: InstrumentsManager;

  constructor(manager: InstrumentsManager) {
    this.manager = manager;
  }

  bind(): void {
    if (this.pointerDownHandler) return;

    this.pointerDownHandler = (event) => this.delateCubeArea(event);
    this.manager
      .getContainer()
      .addEventListener("pointerdown", this.pointerDownHandler);
    document.body.style.cursor = "not-allowed";
  }
  unbind(): void {
    if (this.pointerDownHandler) {
      this.manager
        .getContainer()
        .removeEventListener("pointerdown", this.pointerDownHandler);
      this.pointerDownHandler = null;
    }
    document.body.style.cursor = "default";
  }
  reset(doNotUpdate?: boolean): void {
    if (doNotUpdate) return;

    this.manager.updatePoints();
  }
  getLabels(): Iterable<number> {
    return [];
  }

  private delateCubeArea(event: PointerEvent) {
    if (event.button !== 0) return;
    if (CubeAreas.cubesArray.length < 1) return;

    const cube = MyRayCaster.beamRayCastCubes(
      event,
      this.manager.getContainer(),
      this.manager.getCamera(),
      CubeAreas.cubesArray
    );
    if (!cube) return;

    const index = CubeAreas.cubesArray.indexOf(cube);
    if (index !== -1) CubeAreas.cubesArray.splice(index, 1);

    if (CubeAreas.cubesArray.length < 1) {
      CubeAreas.removeTransformControl(this.manager);
      this.manager.getScene().scene.remove(cube);
      this.manager.updatePoints();
      return;
    }

    if (cube === CubeAreas.transformControls.object) {
      CubeAreas.transformControls.detach();
      const lastCube = CubeAreas.cubesArray[CubeAreas.cubesArray.length - 1];
      CubeAreas.transformControls.attach(lastCube);
    }
    this.manager.getScene().scene.remove(cube);
    this.manager.updatePoints();
  }
}
