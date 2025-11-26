import { MyRayCaster } from "../../MyRayCaster";
import { IInstrument } from "../InstrumentInterface";
import { InstrumentsManager } from "../InstrumentsManager";
import { CubeAreas } from "./CubeAreas";

export class SelectCubeArea implements IInstrument {
  private pointerDownHandler: ((event: PointerEvent) => void) | null = null;
  private manager: InstrumentsManager;

  constructor(manager: InstrumentsManager) {
    this.manager = manager;
  }

  bind(): void {
    if (this.pointerDownHandler) return;

    this.pointerDownHandler = (event) => this.selectCube(event);
    this.manager
      .getContainer()
      .addEventListener("pointerdown", this.pointerDownHandler);
    document.body.style.cursor = "pointer";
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
  private selectCube(event: PointerEvent) {
    if (event.button !== 0) return;
    if (CubeAreas.cubesArray.length < 1) return;

    const cube = MyRayCaster.beamRayCastCubes(
      event,
      this.manager.getContainer(),
      this.manager.getCamera(),
      CubeAreas.cubesArray
    );
    if (!cube) return;

    CubeAreas.transformControls.attach(cube);
  }
}
