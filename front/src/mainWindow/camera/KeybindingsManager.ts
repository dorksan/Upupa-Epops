// KeybindingsManager.ts - Управление пользовательскими биндингами клавиш

export interface KeyBinding {
  action: string;
  key: string;
  code: string;
  displayName: string;
}

export interface KeyBindings {
  forward: KeyBinding;
  back: KeyBinding;
  left: KeyBinding;
  right: KeyBinding;
  up: KeyBinding;
  down: KeyBinding;
  rollLeft: KeyBinding;
  rollRight: KeyBinding;
  speedBoost: KeyBinding;
  alternativeCameraControl: KeyBinding;
  instrumentModifyOne: KeyBinding;
  instrumentModifyTwo: KeyBinding;
}

export class KeybindingsManager {
  private static readonly STORAGE_KEY = "flyControlsKeybindings";
  private static readonly SENSITIVITY_KEY = "flyControlsMouseSensitivity";
  private static readonly DEFAULT_BINDINGS: KeyBindings = {
    forward: {
      action: "forward",
      key: "w",
      code: "KeyW",
      displayName: "Вперед",
    },
    back: { action: "back", key: "s", code: "KeyS", displayName: "Назад" },
    left: { action: "left", key: "a", code: "KeyA", displayName: "Влево" },
    right: { action: "right", key: "d", code: "KeyD", displayName: "Вправо" },
    up: { action: "up", key: " ", code: "Space", displayName: "Вверх" },
    down: {
      action: "down",
      key: "Control",
      code: "ControlLeft",
      displayName: "Вниз",
    },
    rollLeft: {
      action: "rollLeft",
      key: "q",
      code: "KeyQ",
      displayName: "Крен влево",
    },
    rollRight: {
      action: "rollRight",
      key: "e",
      code: "KeyE",
      displayName: "Крен вправо",
    },
    speedBoost: {
      action: "speedBoost",
      key: "Shift",
      code: "ShiftLeft",
      displayName: "Ускорение",
    },
    alternativeCameraControl: {
      action: "alternativeCameraControl",
      key: "v",
      code: "KeyV",
      displayName: "Альтернативная камера",
    },
    instrumentModifyOne: {
      action: "instrumentModifyOne",
      key: "z",
      code: "KeyZ",
      displayName: "Модификатор инструмента 1",
    },
    instrumentModifyTwo: {
      action: "instrumentModifyTwo",
      key: "x",
      code: "KeyX",
      displayName: "Модификатор инструмента 2",
    },
  };
  private static readonly DEFAULT_SENSITIVITY = 0.001; // Значение по умолчанию

  private bindings: KeyBindings;
  private mouseSensitivity: number;
  private modal: HTMLElement | null = null;
  private overlay: HTMLElement | null = null;
  private currentEditingAction: keyof KeyBindings | null = null;

  constructor(autoAttach = false) {
    this.bindings = this.loadBindings();
    this.mouseSensitivity = this.loadSensitivity();
    this.createModal();

    if (autoAttach) {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () =>
          this.attachSettingsButton()
        );
      } else {
        this.attachSettingsButton();
      }
    }
  }

  private loadBindings(): KeyBindings {
    try {
      const saved = localStorage.getItem(KeybindingsManager.STORAGE_KEY);
      if (saved) {
        const savedKeyBindings = JSON.parse(saved);
        return this.checkNewFields(savedKeyBindings)
          ? savedKeyBindings
          : { ...KeybindingsManager.DEFAULT_BINDINGS };
      }
    } catch (e) {
      console.error("Ошибка загрузки биндингов:", e);
    }
    return { ...KeybindingsManager.DEFAULT_BINDINGS };
  }

  private checkNewFields(savedKeyBindings: KeyBindings) {
    const defaultKeys = Object.keys(KeybindingsManager.DEFAULT_BINDINGS);
    const savedKeys = Object.keys(savedKeyBindings);
    if (defaultKeys.length !== savedKeys.length) return false;
    for (const key of defaultKeys) {
      if (!savedKeys.includes(key)) return false;
    }
    return true;
  }

  private loadSensitivity(): number {
    try {
      const saved = localStorage.getItem(KeybindingsManager.SENSITIVITY_KEY);
      if (saved) {
        return parseFloat(saved);
      }
    } catch (e) {
      console.error("Ошибка загрузки чувствительности:", e);
    }
    return KeybindingsManager.DEFAULT_SENSITIVITY;
  }

  private saveBindings(): void {
    try {
      localStorage.setItem(
        KeybindingsManager.STORAGE_KEY,
        JSON.stringify(this.bindings)
      );
      console.log("✅ Биндинги сохранены и применены!");
      console.log("Новые биндинги:", this.bindings);
    } catch (e) {
      console.error("Ошибка сохранения биндингов:", e);
    }
  }

  private saveSensitivity(): void {
    try {
      localStorage.setItem(
        KeybindingsManager.SENSITIVITY_KEY,
        this.mouseSensitivity.toString()
      );
      console.log("✅ Чувствительность сохранена:", this.mouseSensitivity);
    } catch (e) {
      console.error("Ошибка сохранения чувствительности:", e);
    }
  }

  // Публичный метод для получения чувствительности
  getMouseSensitivity(): number {
    return this.mouseSensitivity;
  }

  // Публичный метод для установки чувствительности
  setMouseSensitivity(value: number): void {
    this.mouseSensitivity = value;
  }

  getBinding(action: keyof KeyBindings): KeyBinding {
    return this.bindings[action];
  }

  getAllBindings(): KeyBindings {
    return { ...this.bindings };
  }

  matchesAction(event: KeyboardEvent, action: keyof KeyBindings): boolean {
    const binding = this.bindings[action];
    return event.code === binding.code;
  }

  private createModal(): void {
    // Overlay
    this.overlay = document.createElement("div");
    this.overlay.className = "keybindings-overlay";
    this.overlay.addEventListener("click", () => this.closeModal());

    // Modal
    this.modal = document.createElement("div");
    this.modal.className = "keybindings-modal";
    this.modal.innerHTML = `
      <button class="keybindings-close" title="Закрыть">×</button>
      <h2 class="keybindings-title">Настройка управления</h2>
      <p class="keybindings-description">Кликните на клавишу и нажмите новую для переназначения</p>
      
      <div class="keybindings-content">
        <div class="keybindings-section">
          <h3 class="keybindings-section-title">Чувствительность мыши</h3>
          <div class="sensitivity-container">
            <input type="range" id="mouseSensitivity" min="0.0001" max="0.005" step="0.0001" value="${
              this.mouseSensitivity
            }">
            <span id="sensitivityValue">${(
              this.mouseSensitivity * 1000
            ).toFixed(1)}</span>
          </div>
        </div>

        <div class="keybindings-section">
          <h3 class="keybindings-section-title">Движение</h3>
          <div class="keybindings-grid">
            ${this.createBindingRow("forward")}
            ${this.createBindingRow("back")}
            ${this.createBindingRow("left")}
            ${this.createBindingRow("right")}
            ${this.createBindingRow("up")}
            ${this.createBindingRow("down")}
          </div>
        </div>

        <div class="keybindings-section">
          <h3 class="keybindings-section-title">Вращение</h3>
          <div class="keybindings-grid">
            ${this.createBindingRow("rollLeft")}
            ${this.createBindingRow("rollRight")}
          </div>
        </div>

        <div class="keybindings-section">
          <h3 class="keybindings-section-title">Модификаторы</h3>
          <div class="keybindings-grid">
            ${this.createBindingRow("speedBoost")}
            ${this.createBindingRow("alternativeCameraControl")}
            ${this.createBindingRow("instrumentModifyOne")}
            ${this.createBindingRow("instrumentModifyTwo")}
          </div>
        </div>
      </div>

      <div class="keybindings-actions">
        <button class="keybindings-btn keybindings-btn-reset" id="resetKeybindings">Сброс</button>
        <button class="keybindings-btn keybindings-btn-primary" id="saveKeybindings">Сохранить</button>
      </div>
    `;

    // Предотвращаем закрытие при клике на само модальное окно
    this.modal.addEventListener("click", (e) => e.stopPropagation());

    document.body.appendChild(this.overlay);
    document.body.appendChild(this.modal);

    this.attachModalEvents();
  }

  private createBindingRow(action: keyof KeyBindings): string {
    const binding = this.bindings[action];
    const displayKey = this.formatKeyDisplay(binding.key);

    return `
      <div class="keybindings-row">
        <span class="keybindings-label">${binding.displayName}</span>
        <button class="keybindings-key" data-action="${action}" title="Нажмите, чтобы изменить">
          ${displayKey}
        </button>
      </div>
    `;
  }

  private formatKeyDisplay(key: string): string {
    const keyMap: Record<string, string> = {
      " ": "Space",
      Control: "Ctrl",
      Shift: "Shift",
      Alt: "Alt",
      Enter: "Enter",
      Escape: "Esc",
      ArrowUp: "↑",
      ArrowDown: "↓",
      ArrowLeft: "←",
      ArrowRight: "→",
    };

    return keyMap[key] || key.toUpperCase();
  }

  private attachModalEvents(): void {
    if (!this.modal) return;

    // Закрытие
    const closeBtn = this.modal.querySelector(".keybindings-close");
    closeBtn?.addEventListener("click", () => this.closeModal());

    // Слайдер чувствительности
    const sensitivitySlider = this.modal.querySelector(
      "#mouseSensitivity"
    ) as HTMLInputElement;
    const sensitivityValue = this.modal.querySelector("#sensitivityValue");

    if (sensitivitySlider && sensitivityValue) {
      sensitivitySlider.addEventListener("input", (e) => {
        const value = parseFloat((e.target as HTMLInputElement).value);
        this.mouseSensitivity = value;
        sensitivityValue.textContent = (value * 1000).toFixed(1);
      });
    }

    // Кнопки действий
    const saveBtn = this.modal.querySelector("#saveKeybindings");
    saveBtn?.addEventListener("click", () => {
      console.log("💾 Сохранение биндингов...");
      console.log("Текущие биндинги:", this.bindings);
      console.log("Чувствительность мыши:", this.mouseSensitivity);

      this.saveBindings();
      this.saveSensitivity();
      this.showNotification("Настройки применены!", "success");
      this.closeModal();

      console.log("✅ Биндинги сохранены и применены немедленно");
    });

    const resetBtn = this.modal.querySelector("#resetKeybindings");
    resetBtn?.addEventListener("click", () => this.resetToDefaults());

    // Кнопки изменения клавиш
    const keyButtons = this.modal.querySelectorAll(".keybindings-key");
    keyButtons.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const target = e.target as HTMLElement;
        const action = target.dataset.action as keyof KeyBindings;
        if (action) {
          this.startEditing(action, target);
        }
      });
    });
  }

  private startEditing(action: keyof KeyBindings, button: HTMLElement): void {
    // Отменить предыдущее редактирование
    if (this.currentEditingAction) {
      const prevBtn = this.modal?.querySelector(
        `[data-action="${this.currentEditingAction}"]`
      );
      prevBtn?.classList.remove("editing");
    }

    this.currentEditingAction = action;
    button.classList.add("editing");
    button.textContent = "...";

    // Слушатель нажатия клавиши
    const keydownHandler = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      // Игнорируем некоторые системные клавиши
      if (["F5", "F11", "F12", "Tab"].includes(event.code)) {
        this.showNotification("Эта клавиша недоступна", "error");
        return;
      }

      // Проверка на дубликаты
      const duplicate = Object.entries(this.bindings).find(
        ([key, binding]) => key !== action && binding.code === event.code
      );

      if (duplicate) {
        this.showNotification(
          `Клавиша уже назначена: ${duplicate[1].displayName}`,
          "error"
        );
        return;
      }

      // Обновляем биндинг
      this.bindings[action] = {
        ...this.bindings[action],
        key: event.key,
        code: event.code,
      };

      button.textContent = this.formatKeyDisplay(event.key);
      button.classList.remove("editing");
      this.currentEditingAction = null;

      document.removeEventListener("keydown", keydownHandler);
      document.removeEventListener("keydown", escapeHandler);
    };

    // Отмена по Escape
    const escapeHandler = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        button.classList.remove("editing");
        button.textContent = this.formatKeyDisplay(this.bindings[action].key);
        this.currentEditingAction = null;
        document.removeEventListener("keydown", keydownHandler);
        document.removeEventListener("keydown", escapeHandler);
      }
    };

    document.addEventListener("keydown", keydownHandler);
    document.addEventListener("keydown", escapeHandler);
  }

  private resetToDefaults(): void {
    if (confirm("Вы уверены, что хотите сбросить все настройки управления?")) {
      this.bindings = { ...KeybindingsManager.DEFAULT_BINDINGS };
      this.mouseSensitivity = KeybindingsManager.DEFAULT_SENSITIVITY;
      this.saveBindings();
      this.saveSensitivity();
      this.showNotification("Настройки сброшены по умолчанию", "success");
      this.closeModal();

      // Переоткрываем окно чтобы обновить UI
      setTimeout(() => this.openModal(), 100);
    }
  }

  openModal(): void {
    console.log("🔵 openModal вызван");
    console.log("overlay элемент:", this.overlay);
    console.log("modal элемент:", this.modal);

    if (this.overlay && this.modal) {
      console.log("✅ Оба элемента существуют");

      // Обновляем содержимое перед открытием
      const content = this.modal.querySelector(".keybindings-content");
      console.log("content найден:", content);

      if (content) {
        content.innerHTML = `
          <div class="keybindings-section">
            <h3 class="keybindings-section-title">Чувствительность мыши</h3>
            <div class="sensitivity-container">
              <input type="range" id="mouseSensitivity" min="0.0001" max="0.005" step="0.0001" value="${
                this.mouseSensitivity
              }">
              <span id="sensitivityValue">${(
                this.mouseSensitivity * 1000
              ).toFixed(1)}</span>
            </div>
          </div>

          <div class="keybindings-section">
            <h3 class="keybindings-section-title">Движение</h3>
            <div class="keybindings-grid">
              ${this.createBindingRow("forward")}
              ${this.createBindingRow("back")}
              ${this.createBindingRow("left")}
              ${this.createBindingRow("right")}
              ${this.createBindingRow("up")}
              ${this.createBindingRow("down")}
            </div>
          </div>

          <div class="keybindings-section">
            <h3 class="keybindings-section-title">Вращение</h3>
            <div class="keybindings-grid">
              ${this.createBindingRow("rollLeft")}
              ${this.createBindingRow("rollRight")}
            </div>
          </div>

          <div class="keybindings-section">
            <h3 class="keybindings-section-title">Модификаторы</h3>
            <div class="keybindings-grid">
              ${this.createBindingRow("speedBoost")}
              ${this.createBindingRow("alternativeCameraControl")}
              ${this.createBindingRow("instrumentModifyOne")}
              ${this.createBindingRow("instrumentModifyTwo")}
            </div>
          </div>
        `;

        // Перепривязываем события к слайдеру
        const sensitivitySlider = content.querySelector(
          "#mouseSensitivity"
        ) as HTMLInputElement;
        const sensitivityValue = content.querySelector("#sensitivityValue");

        if (sensitivitySlider && sensitivityValue) {
          sensitivitySlider.addEventListener("input", (e) => {
            const value = parseFloat((e.target as HTMLInputElement).value);
            this.mouseSensitivity = value;
            sensitivityValue.textContent = (value * 1000).toFixed(1);
          });
        }

        // Перепривязываем события к кнопкам
        const keyButtons = content.querySelectorAll(".keybindings-key");
        keyButtons.forEach((btn) => {
          btn.addEventListener("click", (e) => {
            const target = e.target as HTMLElement;
            const action = target.dataset.action as keyof KeyBindings;
            if (action) {
              this.startEditing(action, target);
            }
          });
        });
      }

      console.log("Добавляем класс 'active'");
      this.overlay.classList.add("active");
      this.modal.classList.add("active");

      console.log("overlay classes:", this.overlay.className);
      console.log("modal classes:", this.modal.className);
      console.log(
        "overlay стили:",
        window.getComputedStyle(this.overlay).display
      );
      console.log("modal стили:", window.getComputedStyle(this.modal).display);

      console.log("✅ Модальное окно должно быть видимым!");
    } else {
      console.error("❌ overlay или modal не найдены!");
      console.error("Нужно вызвать createModal() в конструкторе");
    }
  }

  closeModal(): void {
    if (this.currentEditingAction) {
      const btn = this.modal?.querySelector(
        `[data-action="${this.currentEditingAction}"]`
      );
      btn?.classList.remove("editing");
      this.currentEditingAction = null;
    }

    if (this.overlay && this.modal) {
      this.overlay.classList.remove("active");
      this.modal.classList.remove("active");
    }
  }

  attachSettingsButton(): void {
    const settingsBtn = document.getElementById("keys");
    console.log("Ищем кнопку #keys:", settingsBtn);

    if (settingsBtn) {
      settingsBtn.addEventListener("click", (e) => {
        console.log("Клик по кнопке настроек управления!");
        e.preventDefault();
        e.stopPropagation();
        this.openModal();
      });
      console.log("✅ Кнопка настроек управления привязана!");
    } else {
      console.warn("❌ Кнопка #keys не найдена");
      console.log(
        "Доступные ID на странице:",
        Array.from(document.querySelectorAll("[id]")).map((el) => el.id)
      );
    }
  }

  private showNotification(
    message: string,
    type: "success" | "error" = "success"
  ): void {
    const notification = document.createElement("div");
    notification.className = `keybindings-notification ${type}`;
    notification.textContent = message;

    document.body.appendChild(notification);

    setTimeout(() => notification.classList.add("show"), 10);

    setTimeout(() => {
      notification.classList.remove("show");
      setTimeout(() => notification.remove(), 300);
    }, 2000);
  }
}
