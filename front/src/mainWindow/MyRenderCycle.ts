import { ArcballControls, OrbitControls } from "three/examples/jsm/Addons";
import { MyFlyControls } from "./camera/MyFlyControls";
import { MyCamera } from "./camera/MyCamera";
import { MyRenderer } from "./MyRenderer";
import { MyScene } from "./MyScene";

export class MyRenderCycle {
  _requestId: number | undefined;
  updateCallbacks: ((deltaTime?: number) => void)[] = []; // новые колбеки

  constructor(
    myCamera: MyCamera,
    myRenderer: MyRenderer,
    myScene: MyScene,
    control: OrbitControls | ArcballControls | MyFlyControls
  ) {
    this.startCycle(myCamera, myRenderer, myScene, control);
  }

  addUpdateCallback(cb: (deltaTime?: number) => void) {
    this.updateCallbacks.push(cb);
  }

  startCycle(
    myCamera: MyCamera,
    myRenderer: MyRenderer,
    myScene: MyScene,
    control: OrbitControls | ArcballControls | MyFlyControls
  ) {
    this.stopCycle();
    const previousTimeHolder = { value: 0 };
    this._draw(myCamera, myRenderer, myScene, control, previousTimeHolder);
  }

  stopCycle() {
    if (this._requestId !== undefined) {
      cancelAnimationFrame(this._requestId);
      this._requestId = undefined;
    }
  }

  _draw = (
    myCamera: MyCamera,
    myRenderer: MyRenderer,
    myScene: MyScene,
    control: OrbitControls | ArcballControls | MyFlyControls,
    previousTimeHolder: { value: number },
    currentTime = 0
  ) => {
    this._requestId = requestAnimationFrame((time) =>
      this._draw(
        myCamera,
        myRenderer,
        myScene,
        control,
        previousTimeHolder,
        time
      )
    );

    const deltaTime = (currentTime - previousTimeHolder.value) / 1000;
    previousTimeHolder.value = currentTime;

    // --- кастомные апдейты ---
    this.updateCallbacks.forEach((cb) => cb(deltaTime));

    const useFirstControl = true;

    if (
      control instanceof OrbitControls ||
      control instanceof ArcballControls
    ) {
      control.update();
    }

    if (control instanceof MyFlyControls) {
      control.update(deltaTime);
    }

    myRenderer.render(myScene, myCamera);
  };
}
