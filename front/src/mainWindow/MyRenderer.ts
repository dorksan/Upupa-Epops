import * as THREE from "three";
import { MyScene } from "./MyScene";
import { MyCamera } from "./camera/MyCamera";

export class MyRenderer {
  renderer = new THREE.WebGLRenderer();

  constructor(container: HTMLCanvasElement) {
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.setSize(container);
  }

  setSize(container: HTMLCanvasElement) {
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }

  render(myScene: MyScene, myCamera: MyCamera) {
    this.renderer.render(myScene.scene, myCamera.camera);
  }

  getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }
}
