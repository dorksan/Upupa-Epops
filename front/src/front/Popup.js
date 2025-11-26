import {inputFile} from "./DropZone";
import {IndexedDBHelper} from "../common/IndexedDBHelper";
import { getBackendUrl } from "./Settings";

const modalPopup = document.getElementById('popupWindow');
const popupTitle = document.getElementById('popupTitle');
const popupDescription = document.getElementById('popupDescription');
const closeBtn = modalPopup.querySelector('.modal__close');
const modalOverlay = document.getElementById('popupOverlay');

// Создаем экземпляр IndexedDB helper
const dbHelper = new IndexedDBHelper();

// Получаем настройки из переменных окружения
const CHOOSING_BACK = typeof WEBPACK_CHOOSING_BACK !== 'undefined' ? WEBPACK_CHOOSING_BACK : false;

// Закрытие по клику на overlay
modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
        closePopup();
    }
});

if (closeBtn) {
    closeBtn.addEventListener('click', closePopup);
    modalOverlay.classList.remove('active');
    modalPopup.classList.remove('active');
}

// Открыть попап
export function showPopup(title, description) {
    popupTitle.textContent = title || 'Заголовок';
    popupDescription.textContent = description || '';
    
    modalOverlay.classList.add('active');
    modalPopup.classList.add('active');
}

// Закрыть попап
async function closePopup() {
    modalOverlay.classList.remove('active');
    modalPopup.classList.remove('active');
    inputFile.value = ''; // сбросит выбор файла
    
    // Удаляем файл из IndexedDB вместо sessionStorage
    try {
        await dbHelper.deleteFile();
    } catch (error) {
        console.error('Ошибка удаления файла из IndexedDB:', error);
    }
}

window.closePopup = closePopup;

const btnManual = document.getElementById('btnManual');
const btnAuto = document.getElementById('btnAuto');

// Переход по кнопке на другую страницу
function goToMainWindow(mode) {
    let url = `mainWindow.html?mode=${mode}`;
    
    if (CHOOSING_BACK) {
        const backendUrl = getBackendUrl();
        url += `&back_url=${encodeURIComponent(backendUrl)}`;
    }
    
    window.location.href = url;
}

if (btnAuto) {
    btnAuto.addEventListener('click', () => goToMainWindow("auto"));
}

if (btnManual) {
    btnManual.addEventListener('click', () => goToMainWindow("manual"));
}