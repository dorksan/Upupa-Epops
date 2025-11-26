import { ArcballControls } from "three/examples/jsm/Addons";
import { MyFlyControls } from "./camera/MyFlyControls";
import { Camera, Vector3 } from "three";
import { MyRayCaster } from "./MyRayCaster";
import { MyCamera } from "./camera/MyCamera";
import { MyScene } from "./MyScene";
import { globalKeybindingsManager } from "./Main";

export class MyEvents {
  private static trashHold = 1;

  private flyControls: MyFlyControls | undefined;
  private arcballControls: ArcballControls | undefined;
  private myCamera: MyCamera | undefined;
  private myScene: MyScene | undefined;

  constructor(
    resizeHandler: () => void,
    flyControls?: MyFlyControls,
    arcballControls?: ArcballControls,
    myCamera?: MyCamera,
    myScene?: MyScene
  ) {
    this.bindResizeListeners(resizeHandler);
    this.flyControls = flyControls;
    this.arcballControls = arcballControls;
    this.myCamera = myCamera;
    this.myScene = myScene;
    this.disableContextMenu();
  }

  bindResizeListeners(resizeHandler: () => void) {
    window.addEventListener("resize", resizeHandler);
  }

  bindCameraChangeListener() {
    if (
      this.flyControls &&
      this.arcballControls &&
      this.myCamera &&
      this.myScene
    ) {
      window.addEventListener("keydown", (event) =>
        this.enableAcrBallControls(event)
      );
      window.addEventListener("keyup", (event) =>
        this.enableFlyControls(event)
      );
    }
  }

  private disableContextMenu() {
    window.addEventListener("contextmenu", (event) => {
      event.preventDefault();
    });
  }

  private enableFlyControls(event: KeyboardEvent) {
    if (
      globalKeybindingsManager.matchesAction(
        event,
        "alternativeCameraControl"
      ) &&
      !event.repeat &&
      this.flyControls &&
      this.arcballControls &&
      this.myCamera &&
      this.myScene
    ) {
      event.preventDefault();
      console.log("enable flyControl123");
      this.arcballControls.enabled = false;
      this.flyControls.enabled = true;
      this.arcballControls.setGizmosVisible(false);
    }
  }

  private enableAcrBallControls(event: KeyboardEvent) {
    if (
      globalKeybindingsManager.matchesAction(
        event,
        "alternativeCameraControl"
      ) &&
      !event.repeat &&
      this.flyControls &&
      this.arcballControls &&
      this.myCamera &&
      this.myScene
    ) {
      event.preventDefault();
      console.log("disable flyControl123");
      this.flyControls.stopMovement();
      const camera = this.arcballControls.object as Camera;

      camera.up = new Vector3(0, 1, 0);
      camera.up.applyQuaternion(this.flyControls._lastQuaternion);

      const intersections = MyRayCaster.beamRayCastGetPointsIndicesFromCamera(
        this.myCamera,
        this.myScene,
        MyEvents.trashHold
      );

      let scalar = 100;
      if (intersections) {
        scalar = intersections[0].distanceToCamera;
      } else {
        const interaction = MyRayCaster.beamRayCastChunksFromCamera(
          this.myCamera,
          this.myScene
        );
        if (interaction) {
          if (interaction.minDistance > 30) {
            scalar = interaction.minDistance;
          }
        }
      }

      const target = new Vector3();
      const direction = new Vector3();
      camera.getWorldDirection(direction);
      const cameraPos = camera.position.clone();
      target.copy(cameraPos.clone().add(direction.multiplyScalar(scalar)));

      this.arcballControls.target.copy(target);

      this.arcballControls.update();
      this.arcballControls.setGizmosVisible(true);

      this.arcballControls.scaleFactor = 1.05;
      this.flyControls.enabled = false;
      this.arcballControls.enabled = true;

      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
  }
}
