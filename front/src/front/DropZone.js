import {showPopup} from "./Popup";
import {IndexedDBHelper} from "../common/IndexedDBHelper";

const dropZone = document.getElementById('drag-and-drop-zone');
export const inputFile = dropZone.querySelector('input[type="file"]');

export const draggedFileContainer = {draggedFile: null}

// Создаем экземпляр IndexedDB helper
const dbHelper = new IndexedDBHelper();

dropZone.addEventListener('click', () => inputFile.click());

inputFile.addEventListener('change', () => {
    handleFile(inputFile.files);
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = '#333';
});

dropZone.addEventListener('dragleave', () => {
    dropZone.style.borderColor = '#666';
});

async function handleFile(files) {
    if (files.length === 0) return;

    const file = files[0];
    if (file.name.toLowerCase().endsWith('.pcd')) {

        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                // Сохраняем содержимое файла в IndexedDB (base64 без префикса)
                const base64 = e.target.result.split(',')[1];
                await dbHelper.saveFile(base64, file.name);

                const header = `Выбран файл: ${file.name} (${Math.round(file.size / 1024)} КБ)`;
                const description = `Файл "${file.name}" успешно загружен. Выберите режим обработки.`;

                showPopup(header, description);

            } catch (error) {
                console.error('Ошибка сохранения файла:', error);
                alert('Ошибка сохранения файла. Попробуйте еще раз.');
            }
        };
        reader.readAsDataURL(file);
    } else {
        alert('Пожалуйста, загрузите файл с расширением .pcd');
    }
}

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');

    if (draggedFileContainer.draggedFile) {
        handleFile([draggedFileContainer.draggedFile]);
        draggedFileContainer.draggedFile = null;
    }
});

// Экспортируем dbHelper для использования в других модулях
export {dbHelper};