import { saveAs } from "file-saver";

export function exportFilteredPCD(myScene, fileName = "filtered_points.pcd") {
  try {
    const positions = myScene.getPointsCoords();
    const labels = myScene.getPointsLabel();

    if (!positions || !labels) {
      console.error("Нет данных для экспорта");
      alert("Нет данных для экспорта");
      return;
    }

    const filtered = [];
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === 0) {
        const x = positions[i * 3];
        const y = positions[i * 3 + 2];
        const z = positions[i * 3 + 1];
        const intensity = 0; // зануляем
        filtered.push(x, -y, z, intensity); // -y из-за того что я куда то не туда бля повернул координаты
      }
    }

    const numPoints = filtered.length / 4;

    // Заголовок PCD
    const header =
      [
        "# .PCD v0.7 - Point Cloud Data file format",
        "VERSION 0.7",
        "FIELDS x y z intensity",
        "SIZE 4 4 4 4",
        "TYPE F F F F",
        "COUNT 1 1 1 1",
        `WIDTH ${numPoints}`,
        "HEIGHT 1",
        "VIEWPOINT 0 0 0 1 0 0 0",
        `POINTS ${numPoints}`,
        "DATA binary",
      ].join("\n") + "\n";

    const buffer = new Float32Array(filtered);
    const encoder = new TextEncoder();
    const headerBuffer = encoder.encode(header);

    const combined = new Uint8Array(headerBuffer.length + buffer.byteLength);
    combined.set(headerBuffer, 0);
    combined.set(new Uint8Array(buffer.buffer), headerBuffer.length);

    const blob = new Blob([combined], { type: "application/octet-stream" });
    saveAs(blob, fileName);

    console.log(`Файл ${fileName} успешно экспортирован`);
  } catch (error) {
    console.error("Ошибка при экспорте PCD файла:", error);
    alert("Произошла ошибка при экспорте файла");
  }
}

