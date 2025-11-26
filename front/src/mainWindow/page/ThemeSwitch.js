const toggleSwitch = document.querySelector(
  '.theme-switch input[type="checkbox"]'
);
const currentTheme = localStorage.getItem("theme");

if (currentTheme) {
  document.documentElement.setAttribute("data-theme", currentTheme);

  if (currentTheme === "dark") {
    toggleSwitch.checked = true;
  }
}

function switchTheme(e) {
  const isDark = e.target.checked;
  document.documentElement.setAttribute(
    "data-theme",
    isDark ? "dark" : "light"
  );
  localStorage.setItem("theme", isDark ? "dark" : "light");

  const imagesMap = {
    undo: "undo-arrow",
    redo: "redo-arrow",
    dynamic: "dynamic",
    select: "select",
    cancel: "cancel",
    add: "add",
    delete: "delete",
    objects: "objects",
    keys: "keys",
    download: "download"
  };

  const suffix = isDark ? "-dark-theme" : "";

  for (const [id, baseName] of Object.entries(imagesMap)) {
    const img = document.querySelector(`#${id} img`);
    if (img) {
      img.src = `images/${baseName}${suffix}.png`;
    }
  }
}

toggleSwitch.addEventListener("change", switchTheme, false);
