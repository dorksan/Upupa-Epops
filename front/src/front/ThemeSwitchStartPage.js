const toggleSwitch = document.querySelector('.theme-switch input[type="checkbox"]');
const currentTheme = localStorage.getItem('theme');

if (currentTheme) {
    document.documentElement.setAttribute('data-theme', currentTheme);
    if (currentTheme === 'dark') {
        toggleSwitch.checked = true;
    }
    switchTheme({ target: { checked: toggleSwitch.checked } });
}

function switchTheme(e) {
    const isDark = e.target.checked;
    const theme = isDark ? 'dark' : 'light';

    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);

    const imagesMap = {
        settings: "settings"
    };

    const suffix = isDark ? "-dark-theme" : "";

    // Смена иконок
    for (const [id, baseName] of Object.entries(imagesMap)) {
        const img = document.querySelector(`#${id} img`);
        if (img) {
            img.src = `images/${baseName}${suffix}.png`;
        }
    }

    // Смена фото-инструкций
    const thumbnails = document.querySelectorAll('.thumbnails img');
    thumbnails.forEach(img => {
        const id = img.id;
        if (!id || id === 'curtain' || id === 'smart-selection') return;
        img.src = `images/${id}${suffix}.png`;
    });
}

toggleSwitch.addEventListener('change', switchTheme, false);
