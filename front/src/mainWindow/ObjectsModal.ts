import { Vector3 } from "three";
import { MyTreeWindow } from "./MyTreeWindow";
import { AutoPoints } from "./instruments/AutoPoints";

import "../styles/ObjectsModal.css";
export type myObjectType = { processed: boolean; indices: number[] };

export class ObjectsModal {
  myWindow: MyTreeWindow;
  detectedObjects: myObjectType[];
  isLocked: boolean;
  isDragging: boolean;
  dragOffset: { x: number; y: number };
  modal: HTMLDivElement | undefined;
  header: HTMLDivElement | undefined;
  private autoPointsInstance: AutoPoints | null = null;

  constructor(myWindow: MyTreeWindow) {
    this.myWindow = myWindow;
    this.detectedObjects = [];
    this.isLocked = false;
    this.isDragging = false;
    this.dragOffset = { x: 0, y: 0 };

    // Получаем экземпляр AutoPoints из InstrumentsManager
    const instruments = this.myWindow.instruments;
    if (instruments && instruments.getAutoPoints) {
      this.autoPointsInstance = instruments.getAutoPoints();
    } else if (instruments && (instruments as any).getInstruments) {
      // Альтернативный способ если getAutoPoints не реализован
      const allInstruments = (instruments as any).getInstruments();
      this.autoPointsInstance = allInstruments?.find(
        (inst: any) => inst instanceof AutoPoints
      );
    }

    this.createModal();
    this.setupEventListeners();
  }

  createModal() {
    const modal = document.createElement("div");
    modal.id = "objectsModal";
    modal.className = "objects-modal";
    modal.style.cssText = `
      position: fixed;
      right: 20px;
      top: 50%;
      width: 400px;
      max-height: 600px;
      background: var(--modal-bg, #ffffff);
      border: 2px solid var(--modal-border, #ccc);
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      display: none;
      flex-direction: column;
      z-index: 1000;
      cursor: move;
      transform: translateY(-50%);
    `;

    const header = document.createElement("div");
    header.className = "modal-header";
    header.style.cssText = `
      padding: 12px 16px;
      background: var(--header-bg, #f5f5f5);
      border-bottom: 1px solid var(--modal-border, #ccc);
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-radius: 6px 6px 0 0;
      cursor: move;
    `;

    const title = document.createElement("h3");
    title.textContent = "Обнаруженные объекты";
    title.style.cssText = `
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--text-color, #333);
    `;

    const headerButtons = document.createElement("div");
    headerButtons.style.cssText = "display: flex; gap: 8px;";

    const lockBtn = document.createElement("button");
    lockBtn.id = "lockModalBtn";
    lockBtn.innerHTML = "📌";
    lockBtn.title = "Закрепить окно";
    lockBtn.style.cssText = `
      background: none;
      border: none;
      font-size: 18px;
      cursor: pointer;
      padding: 4px 8px;
      opacity: 0.6;
      transition: opacity 0.2s;
    `;
    lockBtn.onmouseover = () => (lockBtn.style.opacity = "1");
    lockBtn.onmouseout = () => (lockBtn.style.opacity = "0.6");

    const closeBtn = document.createElement("button");
    closeBtn.id = "closeModalBtn";
    closeBtn.innerHTML = "✕";
    closeBtn.title = "Закрыть";
    closeBtn.style.cssText = `
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      padding: 4px 8px;
      color: var(--text-color, #333);
      opacity: 0.6;
      transition: opacity 0.2s;
    `;
    closeBtn.onmouseover = () => (closeBtn.style.opacity = "1");
    closeBtn.onmouseout = () => (closeBtn.style.opacity = "0.6");

    headerButtons.appendChild(lockBtn);
    headerButtons.appendChild(closeBtn);
    header.appendChild(title);
    header.appendChild(headerButtons);

    const stats = document.createElement("div");
    stats.id = "objectsStats";
    stats.style.cssText = `
      padding: 12px 16px;
      background: var(--stats-bg, #fafafa);
      border-bottom: 1px solid var(--modal-border, #eee);
      font-size: 14px;
      color: var(--text-secondary, #666);
    `;
    stats.innerHTML = `
      <div>Всего объектов: <strong id="totalObjects">0</strong></div>
      <div>Обработано: <strong id="processedObjects">0</strong></div>
    `;

    const actionButtons = document.createElement("div");
    actionButtons.style.cssText = `
      padding: 12px 16px;
      display: flex;
      gap: 12px;
      border-bottom: 1px solid var(--modal-border, #eee);
    `;

    const confirmAllBtn = document.createElement("button");
    confirmAllBtn.id = "confirmAllBtn";
    confirmAllBtn.innerHTML = "✓ Подтвердить всё";
    confirmAllBtn.style.cssText = `
      flex: 1;
      padding: 8px 16px;
      background: #4CAF50;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: background 0.2s;
    `;
    confirmAllBtn.onmouseover = () =>
      (confirmAllBtn.style.background = "#45a049");
    confirmAllBtn.onmouseout = () =>
      (confirmAllBtn.style.background = "#4CAF50");

    const deleteAllBtn = document.createElement("button");
    deleteAllBtn.id = "deleteAllBtn";
    deleteAllBtn.innerHTML = "✕ Пропустить всё";
    deleteAllBtn.style.cssText = `
      flex: 1;
      padding: 8px 16px;
      background: #f44336;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: background 0.2s;
    `;
    deleteAllBtn.onmouseover = () =>
      (deleteAllBtn.style.background = "#da190b");
    deleteAllBtn.onmouseout = () => (deleteAllBtn.style.background = "#f44336");

    actionButtons.appendChild(confirmAllBtn);
    actionButtons.appendChild(deleteAllBtn);

    const tableContainer = document.createElement("div");
    tableContainer.style.cssText = `
      flex: 1;
      overflow-y: auto;
      max-height: 400px;
    `;

    const table = document.createElement("table");
    table.id = "objectsTable";
    table.style.cssText = `
      width: 100%;
      border-collapse: collapse;
    `;
    table.innerHTML = `
      <thead>
        <tr style="background: var(--table-header, #f0f0f0); position: sticky; top: 0; z-index: 1; color: var(--text-header, black);">
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid var(--modal-border, #ddd); font-size: 13px;">#</th>
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid var(--modal-border, #ddd); font-size: 13px;">Точек</th>
          <th style="padding: 10px; text-align: center; border-bottom: 2px solid var(--modal-border, #ddd); font-size: 13px;">Действия</th>
        </tr>
      </thead>
      <tbody id="objectsTableBody"></tbody>
    `;
    tableContainer.appendChild(table);

    modal.appendChild(header);
    modal.appendChild(stats);
    modal.appendChild(actionButtons);
    modal.appendChild(tableContainer);
    document.body.appendChild(modal);

    this.modal = modal;
    this.header = header;
  }

  setupEventListeners() {
    document
      .getElementById("closeModalBtn")
      ?.addEventListener("click", () => this.hide());
    document
      .getElementById("lockModalBtn")
      ?.addEventListener("click", () => this.toggleLock());
    document
      .getElementById("confirmAllBtn")
      ?.addEventListener("click", () => this.confirmAll());
    document
      .getElementById("deleteAllBtn")
      ?.addEventListener("click", () => this.deleteAll());

    if (!this.header) {
      return;
    }
    this.header.addEventListener("mousedown", (e) => {
      if (this.isLocked || !this.modal) return;
      this.isDragging = true;
      this.dragOffset.x = e.clientX - this.modal.offsetLeft;
      this.dragOffset.y = e.clientY - this.modal.offsetTop;
      this.modal.style.cursor = "grabbing";
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.isDragging || this.isLocked || !this.modal) return;
      const newLeft = e.clientX - this.dragOffset.x;
      const newTop = e.clientY - this.dragOffset.y;
      const maxLeft = window.innerWidth - this.modal.offsetWidth;
      const maxTop = window.innerHeight - this.modal.offsetHeight;
      this.modal.style.left = Math.max(0, Math.min(newLeft, maxLeft)) + "px";
      this.modal.style.top = Math.max(0, Math.min(newTop, maxTop)) + "px";
      this.modal.style.right = "auto";
    });

    document.addEventListener("mouseup", () => {
      if (this.isDragging && this.modal) {
        this.isDragging = false;
        this.modal.style.cursor = "move";
      }
    });
  }

  toggleLock() {
    this.isLocked = !this.isLocked;
    const lockBtn = document.getElementById("lockModalBtn");
    if (!lockBtn || !this.header || !this.modal) return;

    if (this.isLocked) {
      lockBtn.innerHTML = "🔓";
      lockBtn.title = "Открепить окно";
      this.modal.style.cursor = "default";
      this.header.style.cursor = "default";
    } else {
      lockBtn.innerHTML = "📌";
      lockBtn.title = "Закрепить окно";
      this.modal.style.cursor = "move";
      this.header.style.cursor = "move";
    }
  }

  show() {
    if (!this.modal) return;
    this.modal.style.display = "flex";
  }
  hide() {
    if (!this.modal) return;
    this.modal.style.display = "none";
    this.clearSelection();
  }

  addObjects(newObjects: myObjectType[]) {
    this.detectedObjects.push(...newObjects);
    this.updateTable();
    this.updateStats();
  }

  updateTable() {
    const tbody = document.getElementById("objectsTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    this.detectedObjects.forEach((obj, index) => {
      const row = document.createElement("tr");
      row.style.cssText = `
        border-bottom: 1px solid var(--modal-border, #eee);
        transition: background 0.2s;
        color: var(--text-color, #333);
        background: ${obj.processed ? "var(--row-processed, #e8f5e9)" : "transparent"};
      `;
      row.onmouseover = () =>
        (row.style.background = "var(--row-hover, #f9f9f9)");
      row.onmouseout = () =>
        (row.style.background = obj.processed
          ? "var(--row-processed, #e8f5e9)"
          : "transparent");

      const numberCell = document.createElement("td");
      numberCell.textContent = (index + 1).toString();
      numberCell.style.cssText = "padding: 10px; font-size: 13px;";

      const pointsCell = document.createElement("td");
      pointsCell.textContent = obj.indices.length.toString();
      pointsCell.style.cssText = "padding: 10px; font-size: 13px;";

      const actionsCell = document.createElement("td");
      actionsCell.style.cssText = "padding: 10px; text-align: center;";

      const viewBtn = document.createElement("button");
      viewBtn.innerHTML = "🔎";
      viewBtn.title = "Просмотреть объект";
      viewBtn.style.cssText = `
        background: none;
        border: none;
        font-size: 18px;
        cursor: pointer;
        padding: 4px 8px;
        opacity: 0.7;
        transition: opacity 0.2s;
      `;
      viewBtn.onmouseover = () => (viewBtn.style.opacity = "1");
      viewBtn.onmouseout = () => (viewBtn.style.opacity = "0.7");
      viewBtn.onclick = () => this.viewObject(index);

      const confirmBtn = document.createElement("button");
      confirmBtn.innerHTML = "✓";
      confirmBtn.title = "Динамический объект";
      confirmBtn.style.cssText = `
        background: #4CAF50;
        border: none;
        color: white;
        font-size: 16px;
        cursor: pointer;
        padding: 4px 10px;
        border-radius: 3px;
        margin: 0 4px;
        opacity: ${obj.processed ? "0.5" : "1"};
        transition: opacity 0.2s;
      `;
      confirmBtn.disabled = obj.processed;
      confirmBtn.onmouseover = () =>
        !obj.processed && (confirmBtn.style.opacity = "0.8");
      confirmBtn.onmouseout = () =>
        !obj.processed && (confirmBtn.style.opacity = "1");
      confirmBtn.onclick = () => this.confirmObject(index);

      const deleteBtn = document.createElement("button");
      deleteBtn.innerHTML = "✕";
      deleteBtn.title = "Статический объект";
      deleteBtn.style.cssText = `
        background: #f44336;
        border: none;
        color: white;
        font-size: 16px;
        cursor: pointer;
        padding: 4px 10px;
        border-radius: 3px;
        margin: 0 4px;
        opacity: ${obj.processed ? "0.5" : "1"};
        transition: opacity 0.2s;
      `;
      deleteBtn.disabled = obj.processed;
      deleteBtn.onmouseover = () =>
        !obj.processed && (deleteBtn.style.opacity = "0.8");
      deleteBtn.onmouseout = () =>
        !obj.processed && (deleteBtn.style.opacity = "1");
      deleteBtn.onclick = () => this.deleteObject(index);

      actionsCell.appendChild(viewBtn);
      actionsCell.appendChild(confirmBtn);
      actionsCell.appendChild(deleteBtn);

      row.appendChild(numberCell);
      row.appendChild(pointsCell);
      row.appendChild(actionsCell);

      tbody.appendChild(row);
    });
  }

  updateStats() {
    const totalObjects = document.getElementById("totalObjects");
    const processedObjects = document.getElementById("processedObjects");

    if (!totalObjects || !processedObjects) return;

    totalObjects.textContent = this.detectedObjects.length.toString();
    const processed = this.detectedObjects.filter(
      (obj) => obj.processed
    ).length;
    processedObjects.textContent = processed.toString();
  }

  viewObject(index: number) {
    const obj = this.detectedObjects[index];
    if (!obj || !obj.indices || obj.indices.length === 0) {
      console.warn("Объект не имеет индексов точек");
      return;
    }

    const indices = obj.indices;
    const myScene = this.myWindow.myScene;
    const pointsPos = myScene.getPointsCoords();
    if (!pointsPos || pointsPos.length === 0) return;

    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    indices.forEach((i: number) => {
      if (3 * i + 2 >= pointsPos.length) return;
      const x = pointsPos[3 * i];
      const y = pointsPos[3 * i + 1];
      const z = pointsPos[3 * i + 2];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    });

    const center = new Vector3(
      (minX + maxX) / 2,
      (minY + maxY) / 2,
      (minZ + maxZ) / 2
    );
    const myCamera = this.myWindow.myCamera;
    const cameraPos = center.clone();
    let maxSize = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
    if (maxSize < 2) maxSize = 2;
    cameraPos.z += maxSize * 1.5;
    cameraPos.y += maxSize * 1.5;
    cameraPos.x += maxSize * 0.1;
    myCamera.setCameraPosition(cameraPos);
    myCamera.setCameraLookAt(center);

    const instruments = this.myWindow.instruments;
    instruments.unbindInstruments();
    instruments.resetInstruments();

    instruments.cubeAreas.setCubeFromOutside(center);
  }

  async confirmObject(index: number) {
    const obj = this.detectedObjects[index];
    if (!obj || !obj.indices || obj.indices.length === 0) {
      console.warn("Объект не имеет индексов точек");
      return;
    }

    const indices = obj.indices;
    const myScene = this.myWindow.myScene;
    const pointsPos = myScene.getPointsCoords();
    if (!pointsPos || pointsPos.length === 0) return;

    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    let middleX = 0;
    let middleY = 0;
    let middleZ = 0;

    indices.forEach((i: number) => {
      if (3 * i + 2 >= pointsPos.length) return;
      const x = pointsPos[3 * i];
      const y = pointsPos[3 * i + 1];
      const z = pointsPos[3 * i + 2];
      middleX += x;
      middleY += y;
      middleZ += z;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    });

    const n = indices.length;
    middleX /= n;
    middleY /= n;
    middleZ /= n;
    const middleVector = new Vector3(middleX, middleY, middleZ);

    const center = new Vector3(
      (minX + maxX) / 2,
      (minY + maxY) / 2,
      (minZ + maxZ) / 2
    );

    const instruments = this.myWindow.instruments;
    instruments.unbindInstruments();
    instruments.resetInstruments();

    await instruments.cubeAreas.setCubeFromOutside(middleVector);

    instruments.accept(1); // label = 1 (динамический)

    obj.processed = true;
    this.detectedObjects.splice(index, 1);
    this.updateTable();
    this.updateStats();
    this.clearSelection();
  }

  deleteObject(index: number) {
    const obj = this.detectedObjects[index];
    if (obj.processed) return;

    const instruments = this.myWindow.instruments;
    instruments.unbindInstruments();
    instruments.resetInstruments();

    const newPointsSet = new Set<number>();
    obj.indices.forEach((i: number) => newPointsSet.add(i));

    if (this.autoPointsInstance) {
      this.autoPointsInstance.updatePointsWithCube(newPointsSet);
    } else {
      AutoPoints.getPointsSet().clear();
      obj.indices.forEach((i: number) => AutoPoints.getPointsSet().add(i));
      instruments.updatePoints();
    }

    instruments.accept(0); // label = 0 (статический)

    obj.processed = true;
    this.detectedObjects.splice(index, 1);
    this.updateTable();
    this.updateStats();
    this.clearSelection();
  }

  async confirmAll() {
    while (this.detectedObjects.length > 0) {
      await this.confirmObject(0);
    }
  }

  deleteAll() {
    const instruments = this.myWindow.instruments;
    instruments.unbindInstruments();
    instruments.resetInstruments();

    // Собираем все индексы статических объектов
    const allIndices = new Set<number>();
    this.detectedObjects.forEach((obj) => {
      obj.indices.forEach((i: number) => allIndices.add(i));
    });

    if (this.autoPointsInstance) {
      this.autoPointsInstance.updatePointsWithCube(allIndices);
    } else {
      AutoPoints.getPointsSet().clear();
      allIndices.forEach((i: number) => AutoPoints.getPointsSet().add(i));
      instruments.updatePoints();
    }

    instruments.accept(0);

    this.detectedObjects = [];
    this.updateTable();
    this.updateStats();
    this.clearSelection();
  }

  clearSelection() {
    const instruments = this.myWindow.instruments;
    if (this.autoPointsInstance) {
      this.autoPointsInstance.reset();
    } else {
      AutoPoints.getPointsSet().clear();
      instruments.updatePoints();
    }
  }

  cleanup() {
    this.clearSelection();
    this.detectedObjects = [];
    this.updateTable();
    this.updateStats();
  }
}