import '../styles/Common.css'
import '../styles/StartPage.css'
import '../styles/DragDrop.css'
import '../styles/FolderTree.css'
import '../styles/Popup.css'
import '../styles/ThemeSwitch.css'
import '../styles/ObjectsModal.css'

import './FolderTree.js'
import './Popup.js'
import './DropZone.js'
import './Stripes.js'
import './ThemeSwitchStartPage.js'
import './Modal.js'
import './Settings.js'
import { initSettings } from './Settings.js'
// Инициализация после загрузки DOM
document.addEventListener('DOMContentLoaded', () => {
    // Инициализируем модуль настроек
    initSettings();
    
    // Здесь можно добавить другую инициализацию
    console.log('Приложение инициализировано');

});
