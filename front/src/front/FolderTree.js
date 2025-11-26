import { draggedFileContainer}  from "./DropZone";

const selectFolderBtn = document.getElementById('select-folder-btn');
const folderInput = document.getElementById('folder-input');
const folderStructure = document.getElementById('folder-structure');

// === Обработка выбора папки справа ===
selectFolderBtn.addEventListener('click', () => {
    folderInput.click();
});


folderInput.addEventListener('change', () => {
    const files = Array.from(folderInput.files);

    if (files.length === 0) {
        folderStructure.textContent = 'Папка не выбрана';
        return;
    }

    // Получаем имя корневой папки
    const firstPath = files[0].webkitRelativePath || files[0].name;
    const rootFolder = firstPath.split('/')[0];

    // Очищаем структуру
    folderStructure.innerHTML = '';

    // Добавляем название выбранной папки сверху
    const folderTitle = document.createElement('div');
    folderTitle.textContent = rootFolder;
    folderTitle.className = 'folder-root-title';
    folderStructure.appendChild(folderTitle);

    // Фильтруем файлы, чтобы не включать корневую папку в дерево
    const tree = buildDraggableTree(files, rootFolder);
    folderStructure.appendChild(tree);
});

// === Функция построения дерева с drag-and-drop ===
function buildDraggableTree(files, rootFolder) {
    const root = document.createElement('ul');
    root.style.listStyle = 'none';
    root.style.paddingLeft = '20px';

    const structure = {};

    // Строим древовидную структуру, начиная после корня
    files.forEach(file => {
        let path = file.webkitRelativePath.split('/');
        if (path[0] === rootFolder) path = path.slice(1); // убираем корень

        let currentLevel = structure;

        path.forEach((part, index) => {
            if (!currentLevel[part]) {
                currentLevel[part] = {
                    element: document.createElement('li'),
                    children: {},
                    isFile: index === path.length - 1
                };

                const li = currentLevel[part].element;
                li.textContent = '';

                if (index !== path.length - 1) {
                    li.classList.add('folder-item');
                    const img = document.createElement('img');
                    img.src = '/src/folder-closed.png';
                    img.alt = 'folder';
                    img.style.width = '16px';
                    img.style.height = '16px';
                    img.style.verticalAlign = 'middle';
                    img.style.marginRight = '6px';
                    li.appendChild(img);
                }

                li.appendChild(document.createTextNode(part));

                if (index === path.length - 1) {
                    li.draggable = true;
                    li.style.cursor = 'grab';
                    li.addEventListener('dragstart', () => {
                        draggedFileContainer.draggedFile = file;
                    });
                }
            }
            currentLevel = currentLevel[part].children;
        });
    });

    // Рекурсивно добавляем элементы в DOM
    function addToDOM(structure, parent) {
        Object.entries(structure).forEach(([, node]) => { //тут было name 1 арг
            const ul = document.createElement('ul');
            ul.style.paddingLeft = '20px';
            ul.style.listStyle = 'none';

            parent.appendChild(node.element);
            if (Object.keys(node.children).length > 0) {
                node.element.appendChild(ul);
                addToDOM(node.children, ul);
            }
        });
    }

    addToDOM(structure, root);
    return root;
}
