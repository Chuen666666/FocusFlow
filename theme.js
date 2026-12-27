'use strict';

(() => {
    const key = 'focusflow.theme.v1';
    const system = matchMedia('(prefers-color-scheme: dark)');
    let preference;
    try {
        preference = localStorage.getItem(key);
    } catch {
        preference = null;
    }

    function applyTheme() {
        const theme = preference === 'light' || preference === 'dark' ? preference : system.matches ? 'dark' : 'light';
        const dark = theme === 'dark';
        document.documentElement.dataset.theme = theme;
        document.querySelector('meta[name="theme-color"]').content = dark ? '#101915' : '#f5f7f4';
        const label = document.querySelector('#theme-label');
        if (label) {
            label.textContent = dark ? '淺色模式' : '深色模式';
        }
    }

    applyTheme();
    system.addEventListener('change', applyTheme);
    document.addEventListener('DOMContentLoaded', () => {
        applyTheme();
        document.querySelector('#theme-toggle').addEventListener('click', () => {
            preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            applyTheme();
            try {
                localStorage.setItem(key, preference);
            } catch {
                // The theme can still be changed for this page.
            }
        });
    });
})();
