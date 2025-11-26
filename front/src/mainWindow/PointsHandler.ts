import { PCDLoader } from "three/examples/jsm/loaders/PCDLoader";
import { IndexedDBHelper } from "../common/IndexedDBHelper";
import { MyScene } from "./MyScene";

const params = new URLSearchParams(window.location.search);
const BASE_URL=params.get("back_url")

export class PointsHandler {
  static _loader = new PCDLoader();
  static _dbHelper = new IndexedDBHelper();

  // Загрузка PCD из IndexedDB или файла
  static async loadPoints(filePath: string, myScene: MyScene) {
    try {
      const fileRecord = await this._dbHelper.getFile();
      if (fileRecord && fileRecord.data) {
        console.log("Загружаем файл из IndexedDB:", fileRecord.name);
        return await this._loadFromBase64(fileRecord.data, myScene);
      }
    } catch (error) {
      console.warn("Не удалось загрузить файл из IndexedDB:", error);
    }

    console.log("Загружаем статический файл:", filePath);
    return await this._loadFromPath(filePath, myScene);
  }

  static _loadFromBase64(base64Data: string, myScene: MyScene) {
    return new Promise<void>((resolve, reject) => {
      try {
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "application/octet-stream" });
        const url = URL.createObjectURL(blob);

        this._loader.load(
          url,
          (pointCloud) => {
            pointCloud.geometry.rotateX(-Math.PI / 2);
            myScene.addPoints(pointCloud);
            URL.revokeObjectURL(url);
            resolve();
          },
          undefined,
          (error) => {
            URL.revokeObjectURL(url);
            console.error("Ошибка загрузки PCD файла из IndexedDB:", error);
            reject(error);
          }
        );
      } catch (error) {
        console.error("Ошибка преобразования base64:", error);
        reject(error);
      }
    });
  }

  static async loadFromIndexedDB(myScene: MyScene) {
    const fileRecord = await this._dbHelper.getFile();
    if (!fileRecord || !fileRecord.data) {
      throw new Error("Файл не найден в IndexedDB");
    }
    return await this._loadFromBase64(fileRecord.data, myScene);
  }

  static _loadFromPath(filePath: string, myScene: MyScene) {
    return new Promise<void>((resolve, reject) => {
      this._loader.load(
        filePath,
        (pointCloud) => {
          pointCloud.geometry.rotateX(-Math.PI / 2);
          myScene.addPoints(pointCloud);
          resolve();
        },
        undefined,
        (error) => {
          console.error("Ошибка загрузки PCD файла:", error);
          reject(error);
        }
      );
    });
  }

  static async hasUserFile() {
    return await this._dbHelper.hasFile();
  }

  /**
   * Функция для загрузки объектов через опрос бэкенда.
   * taskId - ID задачи на сервере
   * onNewObjects - колбэк для обработки каждой порции новых объектов
   * pollInterval - интервал опроса в миллисекундах
   */

  static async loadObjectsFromBackend(
    taskId: number,
    onNewObjects: (newObjects: any[]) => void,
    pollInterval = 1000
  ) {
    return new Promise((resolve, reject) => {
      let detectedObjects = [];
      let polling = true;

      const poll = async () => {
        if (!polling) return;

        try {
          const res = await fetch(`${BASE_URL}/poll/${taskId}`);
          if (!res.ok) {
            throw new Error(`Ошибка сервера: ${res.status}`);
          }
          const data = await res.json();

          // Добавляем новые объекты
          if (data.new_objects && data.new_objects.length > 0) {
            detectedObjects.push(...data.new_objects);
            if (onNewObjects) onNewObjects(data.new_objects);
          }

          // Обновляем прогресс (если есть элемент)
          const progressElement = document.getElementById("processingProgress");
          if (progressElement && data.total_chunks) {
            const progress = (data.processed_chunks / data.total_chunks) * 100;
            progressElement.textContent = `Обработано: ${
              data.processed_chunks
            }/${data.total_chunks} чанков (${progress.toFixed(1)}%)`;
          }

          // Проверяем статус
          if (data.status === "completed") {
            resolve(detectedObjects);
            polling = false;
          } else if (data.status === "error") {
            reject(new Error("Ошибка на сервере"));
            polling = false;
          } else {
            setTimeout(poll, pollInterval);
          }
        } catch (err) {
          console.error("Ошибка при опросе сервера:", err);
          reject(err);
        }
      };

      // Запускаем первый опрос
      poll();
    });
  }
}
