import {IndexedDBHelper} from "../common/IndexedDBHelper";
import '../styles/Settings.css';

const dbHelper = new IndexedDBHelper();

// Получаем настройки из переменных окружения
const DEFAULT_API_URL = typeof WEBPACK_API_URL !== 'undefined' ? WEBPACK_API_URL : 'https://api.boarslair.ru';
let CHOOSING_BACK = typeof WEBPACK_CHOOSING_BACK !== 'undefined' ? WEBPACK_CHOOSING_BACK : false;

// Проверка Wails при инициализации
if (typeof window !== 'undefined' && window.go && window.go.main && window.go.main.App && window.go.main.App.GetChooseBackend) {
    window.go.main.App.GetChooseBackend().then(function(value) {
        CHOOSING_BACK = value;
        console.log('Config loaded from Wails, CHOOSING_BACK:', CHOOSING_BACK);
    }).catch(function(error) {
        console.warn('Failed to load config from Wails:', error);
    });
}


// Ключ для хранения пользовательских URL
const CUSTOM_URLS_KEY = 'customBackendUrls';

// Функция инициализации - вызывается после загрузки DOM
export function initSettings() {
    // Элементы модального окна настроек
    const settingsBtn = document.getElementById('settings');
    const settingsModal = document.getElementById('settingsModal');
    const settingsOverlay = document.getElementById('settingsOverlay');
    const closeSettingsBtn = document.getElementById('closeSettings');

    // Элементы для работы с бэкендом
    const backendSelect = document.getElementById('settingsBackendSelect');
    const editBackendBtn = document.getElementById('settingsEditBackendBtn');
    const backendEditContainer = document.getElementById('settingsBackendEditContainer');
    const backendUrlInput = document.getElementById('settingsBackendUrlInput');
    const saveBackendBtn = document.getElementById('settingsSaveBackendBtn');
    const cancelBackendBtn = document.getElementById('settingsCancelBackendBtn');

    // Проверяем наличие всех необходимых элементов
    if (!settingsBtn || !settingsModal || !settingsOverlay) {
        console.warn('Settings: не найдены элементы модального окна настроек');
        return;
    }

    // Загрузка сохраненных пользовательских URL
    function loadCustomUrls() {
        const saved = localStorage.getItem(CUSTOM_URLS_KEY);
        return saved ? JSON.parse(saved) : [];
    }

    // Сохранение пользовательских URL
    function saveCustomUrls(urls) {
        localStorage.setItem(CUSTOM_URLS_KEY, JSON.stringify(urls));
    }

    // Инициализация списка URL
    function initializeBackendSelect() {
        if (!backendSelect) return;
        
        // Очищаем текущие опции (кроме стандартных)
        const standardOptions = ['https://api.boarslair.ru', 'http://127.0.0.1:8000'];
        while (backendSelect.options.length > standardOptions.length + 1) {
            backendSelect.remove(standardOptions.length);
        }
        
        // Загружаем и добавляем пользовательские URL
        const customUrls = loadCustomUrls();
        customUrls.forEach(url => {
            const option = document.createElement('option');
            option.value = url;
            option.textContent = url;
            backendSelect.insertBefore(option, backendSelect.lastElementChild);
        });
        
        // Восстанавливаем последний выбранный URL
        const savedUrl = localStorage.getItem('selectedBackendUrl');
        if (savedUrl) {
            // Проверяем, есть ли такая опция
            const optionExists = Array.from(backendSelect.options).some(opt => opt.value === savedUrl);
            if (optionExists) {
                backendSelect.value = savedUrl;
            } else if (savedUrl !== 'custom') {
                // Если URL был пользовательским, но его нет в списке, используем custom
                backendSelect.value = 'custom';
                if (backendUrlInput) {
                    backendUrlInput.value = savedUrl;
                }
            }
        }
    }

    // Открытие окна настроек
    function openSettings() {
        if (!CHOOSING_BACK) {
            alert('Выбор бэкенда отключен в конфигурации');
            return;
        }
        
        initializeBackendSelect();
        settingsOverlay.classList.add('active');
        settingsModal.classList.add('active');
    }

    // Закрытие окна настроек
    function closeSettings() {
        settingsOverlay.classList.remove('active');
        settingsModal.classList.remove('active');
        if (backendEditContainer) {
            backendEditContainer.style.display = 'none';
        }
    }

    // Функция для показа уведомлений
    function showNotification(message) {
        const notification = document.createElement('div');
        notification.className = 'settings-notification';
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 3000);
    }

    // Обработчики событий
    settingsBtn.addEventListener('click', openSettings);

    if (closeSettingsBtn) {
        closeSettingsBtn.addEventListener('click', closeSettings);
    }

    settingsOverlay.addEventListener('click', (e) => {
        if (e.target === settingsOverlay) {
            closeSettings();
        }
    });

    // Открыть режим редактирования
    if (editBackendBtn && backendEditContainer && backendUrlInput) {
        editBackendBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const currentValue = backendSelect.value;
            
            if (currentValue === 'custom' && backendUrlInput.value) {
                backendUrlInput.value = backendUrlInput.value;
            } else if (currentValue !== 'custom') {
                backendUrlInput.value = currentValue;
            }
            
            backendEditContainer.style.display = 'block';
            backendUrlInput.focus();
        });
    }

    // Сохранить новое значение
    if (saveBackendBtn && backendSelect && backendUrlInput && backendEditContainer) {
        saveBackendBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const newValue = backendUrlInput.value.trim();
            
            if (!newValue) {
                alert('Введите адрес бэкенда');
                return;
            }
            
            // Проверяем, есть ли это значение в списке
            const existingOption = Array.from(backendSelect.options).find(
                opt => opt.value === newValue && opt.value !== 'custom'
            );
            
            if (existingOption) {
                // Если значение уже есть, просто выбираем его
                backendSelect.value = newValue;
            } else {
                // Добавляем новый URL в список пользовательских
                const customUrls = loadCustomUrls();
                if (!customUrls.includes(newValue)) {
                    customUrls.push(newValue);
                    saveCustomUrls(customUrls);
                    
                    // Добавляем новую опцию в select
                    const option = document.createElement('option');
                    option.value = newValue;
                    option.textContent = newValue;
                    backendSelect.insertBefore(option, backendSelect.lastElementChild);
                }
                
                // Выбираем новый URL
                backendSelect.value = newValue;
            }
            
            // Сохраняем выбранный URL
            localStorage.setItem('selectedBackendUrl', newValue);
            
            backendEditContainer.style.display = 'none';
            
            // Показываем уведомление
            showNotification('Адрес бэкенда сохранен: ' + newValue);
        });
    }

    // Отменить редактирование
    if (cancelBackendBtn && backendEditContainer) {
        cancelBackendBtn.addEventListener('click', (e) => {
            e.preventDefault();
            backendEditContainer.style.display = 'none';
        });
    }

    // Обработка выбора "Другой адрес..."
    if (backendSelect && backendEditContainer && backendUrlInput) {
        backendSelect.addEventListener('change', function() {
            if (this.value === 'custom') {
                backendEditContainer.style.display = 'block';
                backendUrlInput.focus();
            } else {
                // Сохраняем выбранный URL
                localStorage.setItem('selectedBackendUrl', this.value);
                showNotification('Бэкенд изменен на: ' + this.value);
            }
        });
    }

    // Закрытие по Enter в поле ввода
    if (backendUrlInput && saveBackendBtn) {
        backendUrlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveBackendBtn.click();
            }
        });
    }
}

// Получить выбранный URL бэкенда
export function getBackendUrl() {
    if (!CHOOSING_BACK) {
        return DEFAULT_API_URL;
    }
    
    const savedUrl = localStorage.getItem('selectedBackendUrl');
    return savedUrl || DEFAULT_API_URL;
}
