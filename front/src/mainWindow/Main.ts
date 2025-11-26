import { MyTreeWindow } from "./MyTreeWindow";
import { PointsHandler } from "./PointsHandler";
import "./page/ScriptsMainPage";
import { MySubWindow } from "./subWindow/MySubWindow";
import { KeybindingsManager } from "../mainWindow/camera/KeybindingsManager";

// Создаём глобальный экземпляр менеджера клавиш
export const globalKeybindingsManager = new KeybindingsManager();

const subContainer = document.getElementById(
  "mySubWindow"
) as HTMLCanvasElement;
export const mySubWindow = new MySubWindow(subContainer);
const container = document.getElementById(
  "myTreeWindowContainer"
) as HTMLCanvasElement;
export const myTreeWindow = new MyTreeWindow(container, mySubWindow);

import { exportFilteredPCD } from "./page/ExportPcd";
import { AutoMode } from "./AutoMod";
import { CubeAreas } from "./instruments/CubeArea/CubeAreas";
import { Brush } from "./instruments/Brush/Brush";

// После создания экземпляра MyScene
const downloadBtn = document.getElementById("download") as HTMLHtmlElement;
downloadBtn.addEventListener("click", () => {
  if (!myTreeWindow.myScene._points) {
    alert("Нет точек для экспорта. Загрузите облако точек.");
    return;
  }
  exportFilteredPCD(myTreeWindow.myScene);
});

const params = new URLSearchParams(window.location.search);
const mode = params.get("mode");
const BASE_URL = params.get("back_url");

const loadingOverlay = document.getElementById(
  "loadingOverlay"
) as HTMLHtmlElement;

loadingOverlay.style.display = "flex";

// Инициализация с новой логикой
initializeApplication().then(() => {
  console.log("Приложение успешно инициализировано");

  // Ждём полной загрузки DOM перед привязкой кнопки
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      console.log("DOM загружен, привязываем кнопку настроек");
      globalKeybindingsManager.attachSettingsButton();
    });
  } else {
    console.log("DOM уже готов, привязываем кнопку настроек");
    globalKeybindingsManager.attachSettingsButton();
  }
});

// Главная функция инициализации
async function initializeApplication() {
  try {
    // 1. Загружаем сцену (точки)
    await initializePointsLoading();

    // 2. Базовая настройка сцены
    myTreeWindow.instruments.initStartLabels();
    myTreeWindow.centerCamera();
    myTreeWindow.myScene.calculateChunks();
    CubeAreas.loadPointsToWorker(myTreeWindow.myScene);
    Brush.loadPointsToWorker(myTreeWindow.myScene);
    // 3. Скрываем индикатор загрузки СРАЗУ после загрузки сцены
    loadingOverlay.style.display = "none";

    // 4. Если режим auto - запускаем обработку в фоне
    if (mode === "auto") {
      console.log("Запуск автоматического режима обработки в фоне");
      startAutoModeBackground();
    }
  } catch (error) {
    console.error("Ошибка инициализации:", error);
    loadingOverlay.style.display = "none";
    alert("Ошибка загрузки приложения. Проверьте консоль.");
  }
}

// Функция инициализации загрузки точек
async function initializePointsLoading() {
  try {
    // Проверяем, есть ли пользовательский файл в IndexedDB
    const hasUserFile = await PointsHandler.hasUserFile();

    if (hasUserFile) {
      console.log("Найден пользовательский файл, загружаем из IndexedDB");
      await PointsHandler.loadFromIndexedDB(myTreeWindow.myScene);
    } else {
      console.log(
        "Пользовательский файл не найден, загружаем статический файл"
      );
      await PointsHandler.loadPoints(
        "pcdFiles/points.pcd",
        myTreeWindow.myScene
      );
    }

    myTreeWindow.centerCamera();
  } catch (error) {
    console.error("Ошибка загрузки точек:", error);

    // Fallback: пробуем загрузить статический файл
    try {
      console.log("Попытка загрузки статического файла как fallback");
      await PointsHandler.loadPoints(
        "pcdFiles/points.pcd",
        myTreeWindow.myScene
      );
      myTreeWindow.centerCamera();
    } catch (fallbackError) {
      console.error(
        "Критическая ошибка: не удалось загрузить ни один файл:",
        fallbackError
      );
      alert("Ошибка загрузки файла точек. Проверьте консоль для подробностей.");
    }
  }
}

// Фоновая обработка в автоматическом режиме
async function startAutoModeBackground() {
  let autoModeInstance: AutoMode | null = null;

  try {
    // Создаём экземпляр AutoMode
    autoModeInstance = new AutoMode(myTreeWindow);
    console.log("AutoMode инициализирован");

    // Показываем уведомление о начале обработки
    showNotification("Обработка файла нейросетью начата...", "info");

    // Запускаем обработку на сервере
    const taskId = await startAutoCalculation();
    console.log(`Получен task_id: ${taskId}`);

    // Загружаем объекты с бэкенда в фоновом режиме
    await PointsHandler.loadObjectsFromBackend(taskId, (newObjects) => {
      console.log(`Получено ${newObjects.length} новых объектов`);

      // Добавляем новые объекты в AutoMode
      if (autoModeInstance) {
        autoModeInstance.addObjects(newObjects);
      }

      // Показываем уведомление о новых объектах
      showNotification(
        `Найдено новых объектов: ${newObjects.length}`,
        "success"
      );
    });

    console.log("Обработка завершена успешно");

    // Показываем итоговое уведомление
    const totalObjects = autoModeInstance.objectsModal.detectedObjects.length;
    showNotification(
      `Обработка завершена! Всего найдено объектов: ${totalObjects}`,
      "success",
      5000
    );
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error("Ошибка в автоматическом режиме:", error);
      showNotification(`Ошибка обработки: ${error.message}`, "error", 5000);
    } else {
      console.error("Неизвестная ошибка:", error);
      showNotification("Произошла неизвестная ошибка", "error", 5000);
    }
  }
}

async function startAutoCalculation() {
  try {
    const fileRecord = await PointsHandler._dbHelper.getFile();

    if (!fileRecord || !fileRecord.data) {
      throw new Error("Файл не найден в IndexedDB");
    }

    console.log(`Подготовка файла: ${fileRecord.name}`);

    // Преобразуем base64 в blob
    const binaryString = atob(fileRecord.data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: "application/octet-stream" });

    // Формируем запрос
    const formData = new FormData();
    formData.append("file", blob, fileRecord.name);

    console.log("Отправка файла на сервер...");

    console.log(`Адрес сервера: ${BASE_URL}`);
    const response = await fetch(`${BASE_URL}/upload-pcd/`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ошибка сервера (${response.status}): ${errorText}`);
    }

    const result = await response.json();
    console.log("Файл успешно отправлен:", result);
    console.log(`Task ID: ${result.task_id}`);
    console.log(`Всего точек: ${result.total_points}`);

    return result.task_id;
  } catch (error) {
    console.error("Ошибка при отправке файла:", error);
    throw error;
  }
}

type NotificationType = "info" | "success" | "error";

// Функция показа уведомлений
function showNotification(
  message: string,
  type: NotificationType = "info",
  duration = 3000
) {
  // Удаляем старое уведомление если есть
  const oldNotification = document.getElementById("autoModeNotification");
  if (oldNotification) {
    oldNotification.remove();
  }

  const notification = document.createElement("div");
  notification.id = "autoModeNotification";
  notification.textContent = message;

  const colors = {
    info: { bg: "#2196F3", border: "#1976D2" },
    success: { bg: "#4c66afff", border: "#388E3C" },
    error: { bg: "#f44336", border: "#d32f2f" },
  };

  notification.style.cssText = `
    position: fixed;
    top: 80px;
    right: 20px;
    padding: 16px 24px;
    background: ${colors[type].bg};
    color: white;
    border-left: 4px solid ${colors[type].border};
    border-radius: 4px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 10000;
    font-size: 14px;
    font-weight: 500;
    max-width: 350px;
    animation: slideIn 0.3s ease-out;
  `;

  document.body.appendChild(notification);

  // Автоматически удаляем уведомление
  setTimeout(() => {
    notification.style.animation = "slideOut 0.3s ease-out";
    setTimeout(() => notification.remove(), 300);
  }, duration);
}
