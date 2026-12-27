'use strict';

(() => {
    const install = document.querySelector('#install-app');
    let installPrompt;
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        installPrompt = event;
        install.hidden = false;
    });
    install.addEventListener('click', async () => {
        const prompt = installPrompt;
        installPrompt = null;
        install.hidden = true;
        try {
            await prompt?.prompt();
        } catch (error) {
            console.warn('FocusFlow could not start installation.', error);
        }
    });
    window.addEventListener('appinstalled', () => {
        installPrompt = null;
        install.hidden = true;
    });
    if (window.isSecureContext && 'serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('./sw.js').catch((error) => {
            console.warn('FocusFlow could not prepare offline access.', error);
        });
    }
})();
