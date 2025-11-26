import { MyCamera } from "../camera/MyCamera";
import { MyRenderer } from "../MyRenderer";
import { MyRenderCycle } from "../MyRenderCycle";
import { MyEvents } from "../MyEvents";
import { MySubShaderMaterial } from "./MySubShaderMaterial";
import { MySubScene } from "./MySubScene";
import { ArcballControls } from "three/examples/jsm/Addons";
import { Vector3, Box3 } from "three";

export class MySubWindow {
  autoRotate = true;
  container: HTMLCanvasElement;
  myScene: MySubScene;
  myRenderer: MyRenderer;
  myCamera: MyCamera;
  arcballControls: ArcballControls;
  myEvents: MyEvents;
  myRenderCycle: MyRenderCycle;

  constructor(container: HTMLCanvasElement) {
    this.container = container;
    this.myScene = new MySubScene(MySubShaderMaterial);
    this.myRenderer = new MyRenderer(container);
    this.myCamera = new MyCamera(container);
    this.arcballControls = new ArcballControls(
      this.myCamera.camera,
      this.myRenderer.getDomElement(),
      this.myScene.scene
    );
    this.myEvents = new MyEvents(() => this.resizeWindow());

    container.appendChild(this.myRenderer.getDomElement());

    this.myRenderCycle = new MyRenderCycle(
      this.myCamera,
      this.myRenderer,
      this.myScene,
      this.arcballControls
    );

    // чекбокс
    const toggle = document.getElementById(
      "toggle-rotation"
    ) as HTMLInputElement;
    if (toggle) {
      toggle.addEventListener("change", () => {
        this.autoRotate = toggle.checked;
      });
    }

    // регистрируем апдейт
    this.myRenderCycle.addUpdateCallback((deltaTime) => this.update(deltaTime));
  }

  update(deltaTime: number | undefined) {
    if (!this.autoRotate) return;
    if (!this.myScene._points) return;
    //if (this.myScene._points.geometry.attributes.position.count<1)return;
    const cam = this.myCamera.camera;
    const target = this.arcballControls.target;

    // радиус и текущее положение
    const radiusVec = new Vector3().subVectors(cam.position, target);

    const scale = deltaTime ? deltaTime : 1;

    const angle = 0.5 * scale; // скорость вращения

    // вращаем в плоскости XZ
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = radiusVec.x * cos - radiusVec.z * sin;
    const z = radiusVec.x * sin + radiusVec.z * cos;

    radiusVec.x = x;
    radiusVec.z = z;

    cam.position.copy(target).add(radiusVec);
    cam.lookAt(target);
  }

  centerCamera() {
    this.myScene.centerCamera(this.myCamera);
  }

  resizeWindow() {
    this.myCamera.updateAspect(this.container);
    this.myRenderer.setSize(this.container);
  }
}
