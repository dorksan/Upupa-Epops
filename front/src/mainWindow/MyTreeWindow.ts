import { MyCamera } from "./camera/MyCamera";
import { MyScene } from "./MyScene";
import { MyRenderer } from "./MyRenderer";
import { MyRenderCycle } from "./MyRenderCycle";
import { MyEvents } from "./MyEvents";
import { MyFlyControls } from "./camera/MyFlyControls";
import { MyShaderMaterial } from "./MyShaderMaterial";
import { InstrumentsManager } from "./instruments/InstrumentsManager";
import { MySubWindow } from "./subWindow/MySubWindow";
import { globalKeybindingsManager } from "./Main";
import { ArcballControls } from "three/examples/jsm/Addons";

export class MyTreeWindow {
  private static readonly maxZoomDistance = 5000;
  container;
  myScene: MyScene;
  myRenderer: MyRenderer;
  myCamera: MyCamera;
  myFlyControls: MyFlyControls;
  arcballControls: ArcballControls;
  myEvents: MyEvents;
  myRenderCycle: MyRenderCycle;
  instruments: InstrumentsManager;

  constructor(container: HTMLCanvasElement, mySubWindow: MySubWindow) {
    this.container = container;
    MyShaderMaterial.setScreenWidthToUniform(container);
    this.myScene = new MyScene(MyShaderMaterial);
    this.myRenderer = new MyRenderer(container);
    this.myCamera = new MyCamera(container);

    this.instruments = new InstrumentsManager(
      container,
      this.myCamera,
      this.myScene,
      mySubWindow,
      this.myRenderer
    );

    // ИСПРАВЛЕНО: передаём globalKeybindingsManager
    this.myFlyControls = new MyFlyControls(
      this.myCamera.camera,
      this.myRenderer.getDomElement(),
      globalKeybindingsManager // ← Добавили третий параметр!
    );

    this.arcballControls = new ArcballControls(
      this.myCamera.camera,
      this.myRenderer.getDomElement(),
      this.myScene.scene
    );
    this.arcballControls.enabled = false;
    this.arcballControls.maxDistance = MyTreeWindow.maxZoomDistance;

    this.myEvents = new MyEvents(
      () => this.resizeWindow(),
      this.myFlyControls,
      this.arcballControls,
      this.myCamera,
      this.myScene
    );
    this.myEvents.bindCameraChangeListener();

    container.appendChild(this.myRenderer.getDomElement());

    this.myRenderCycle = new MyRenderCycle(
      this.myCamera,
      this.myRenderer,
      this.myScene,
      this.myFlyControls
    );
  }

  centerCamera() {
    this.myScene.centerCamera(this.myCamera);
  }

  resizeWindow() {
    this.myCamera.updateAspect(this.container);
    this.myRenderer.setSize(this.container);
    MyShaderMaterial.setScreenWidthToUniform(this.container);
  }
}
