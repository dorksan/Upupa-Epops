import { myTreeWindow } from "../Main";
import { mySubWindow } from "../Main";

document.getElementById("toggleToolsBtn").addEventListener("click", () => {
    const tools = document.getElementById("tools");
    const toggleBtn = document.getElementById("toggleToolsBtn");
    const toggleImg = toggleBtn.querySelector("img");

    tools.classList.toggle("hidden");

    document.body.classList.toggle(
        "tools-hidden",
        tools.classList.contains("hidden")
    );

    if (toggleBtn.title === "Свернуть") {
        toggleBtn.title = "Развернуть";
        toggleImg.alt = "Развернуть";
        toggleImg.src = "images/slide-right.png";

        toggleBtn.style.padding = "1rem 1.5rem 1rem 2rem";
        toggleBtn.style.marginLeft = "-1vw";
    } else {
        toggleBtn.title = "Свернуть";
        toggleImg.alt = "Свернуть";
        toggleImg.src = "images/slide-left.png";

        toggleBtn.style.padding = "1rem 1.5rem 1rem 1rem";
        toggleBtn.style.marginLeft = "0";
    }

    mySubWindow.resizeWindow();
    myTreeWindow.resizeWindow();
});

