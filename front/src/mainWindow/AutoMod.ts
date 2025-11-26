import { MyTreeWindow } from "./MyTreeWindow";
import { myObjectType, ObjectsModal } from "./ObjectsModal";

export class AutoMode {
  myWindow: MyTreeWindow;
  objectsModal: ObjectsModal;
  constructor(myWindow: MyTreeWindow) {
    this.myWindow = myWindow;
    this.objectsModal = new ObjectsModal(myWindow);

    this.setupModalToggleButton();
  }

  setupModalToggleButton() {
    let toggleBtn = document.getElementById("objects");

    if (!toggleBtn) {
      toggleBtn = document.createElement("button");
      toggleBtn.id = "toggleObjectsModal";
      toggleBtn.className = "button-tools"; // стиль как у остальных кнопок инструментов
      toggleBtn.textContent = "Обнаруженные объекты";
      toggleBtn.title = "Показать список объектов";

      // Добавляем кнопку в блок "Классификация"
      const classificationGroup = document.querySelector(
        ".tools .tools-title + .button-group"
      );

      if (classificationGroup) {
        // Можно вставить перед пустой кнопкой, чтобы сохранить выравнивание
        const emptyBtn = classificationGroup.querySelector(
          'button[style*="visibility: hidden"]'
        );
        if (emptyBtn) {
          classificationGroup.insertBefore(toggleBtn, emptyBtn);
        } else {
          classificationGroup.appendChild(toggleBtn);
        }
      }
    }

    toggleBtn.addEventListener("click", () => this.toggleModal());

    // Скрываем старые кнопки навигации
    this.hideOldButtons();
  }

  hideOldButtons() {
    const previousBtn = document.getElementById("previous");
    const currentBtn = document.getElementById("current");
    const nextBtn = document.getElementById("next");

    if (previousBtn) previousBtn.style.display = "none";
    if (currentBtn) currentBtn.style.display = "none";
    if (nextBtn) nextBtn.style.display = "none";
  }

  toggleModal() {
    const modalElement = document.getElementById("objectsModal") as HTMLElement;
    if (
      modalElement.style.display === "none" ||
      modalElement.style.display === ""
    ) {
      this.objectsModal.show();
    } else {
      this.objectsModal.hide();
    }
  }

  addObjects(newObjects: myObjectType[]) {
    console.log(`Добавляем ${newObjects.length} новых объектов`);

    // Добавляем объекты с флагом "не обработан"
    const objectsWithStatus = newObjects.map((obj) => ({
      ...obj,
      processed: false,
    }));

    this.objectsModal.addObjects(objectsWithStatus);

    console.log(`Всего объектов: ${this.objectsModal.detectedObjects.length}`);
  }

  cleanup() {
    this.objectsModal.cleanup();
  }
}
