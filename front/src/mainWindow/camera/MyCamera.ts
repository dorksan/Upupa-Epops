import { PerspectiveCamera, Vector3 } from "three";

export class MyCamera {
  fov = 75;
  near = 0.01;
  far = 10000;
  camera: PerspectiveCamera;

  constructor(container: HTMLElement) {
    this.camera = new PerspectiveCamera(
      this.fov,
      container.clientWidth / container.clientHeight,
      this.near,
      this.far
    );
  }

  updateAspect(container: HTMLElement) {
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
  }

  setCameraPosition(vector: Vector3) {
    this.camera.position.copy(vector);
  }

  setCameraLookAt(vector: Vector3) {
    this.camera.lookAt(vector);
  }

  getCameraPosition() {
    return this.camera.position;
  }
}
