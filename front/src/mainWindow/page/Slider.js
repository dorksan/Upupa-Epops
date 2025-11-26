import { MyShaderMaterial } from "../MyShaderMaterial";

let slider = document.getElementById("slider");
let selector = document.getElementById("selector");
let progressBar = document.getElementById("progressBar");
let verticalBar = document.getElementById("verticalBar");

slider.oninput = function () {
  // Смещаем селектор в зависимости от значения (от 0% до 100%)
  selector.style.left = this.value + "%";
  // Ширина прогресса под ползунком обновляется
  progressBar.style.width = this.value + "%";
  verticalBar.style.left = this.value + "%";
  const stripPosX = this.value / 100;
  MyShaderMaterial.setStripPosX(stripPosX);
};
