function openImage(img) {
    const modal = document.getElementById("imgModal");
    const modalImg = document.getElementById("imgModalContent");
    modal.style.display = "flex";
    modalImg.src = img.src;
}

document.addEventListener("DOMContentLoaded", function () {
    function closeImage(event) {
        const modal = document.getElementById("imgModal");
        if (
            !event ||
            event.target.id === "imgModal" ||
            (event.target.classList && event.target.classList.contains("img-modal-close"))
        ) {
            modal.style.display = "none";
        }
    }

    // Открытие изображений по клику
    document.querySelectorAll('.thumbnails img').forEach(img => {
        img.addEventListener('click', function() {
            openImage(this);
        });
    });

    // Закрытие через клик по фону или крестику
    document.getElementById('imgModal').addEventListener('click', closeImage);

    // Закрытие по ESC
    document.addEventListener("keydown", function(e) {
        if (e.key === "Escape") {
            closeImage();
        }
    });
});
