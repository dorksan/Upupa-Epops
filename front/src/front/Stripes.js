export function updateHeaderStripes() {
    const header = document.querySelector('.header');
    const headerStripes = document.querySelector('.header-stripes svg');
    if (!header || !headerStripes) return;

    const headerHeight = header.getBoundingClientRect().height;

    const firstGroupLines = headerStripes.querySelectorAll('g:nth-of-type(1) line');
    firstGroupLines.forEach(line => {
        line.setAttribute('y1', headerHeight);
    });

    const secondGroupLines = headerStripes.querySelectorAll('g:nth-of-type(2) line');
    secondGroupLines.forEach(line => {
        line.setAttribute('y2', headerHeight);
    });
}


window.addEventListener('load', updateHeaderStripes);
window.addEventListener('resize', updateHeaderStripes);