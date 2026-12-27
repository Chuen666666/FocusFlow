'use strict';

(() => {
    function setupPreview({id, method, options, start, stop, prompt, unavailable, denied}) {
        const button = document.querySelector(`#${id}-toggle`);
        const preview = document.querySelector(`#${id}-preview`);
        const video = preview.querySelector('video');
        const message = document.querySelector(`#${id}-message`);
        let stream;
        let requestId = 0;
        let opening = false;

        function setMessage(text) {
            message.textContent = text;
            message.hidden = !text;
        }

        function close() {
            requestId += 1;
            opening = false;
            stream?.getTracks().forEach((track) => track.stop());
            stream = null;
            video.srcObject = null;
            preview.hidden = true;
            button.textContent = start;
            setMessage('');
        }

        button.addEventListener('click', async () => {
            if (stream || opening) {
                close();
                return;
            }
            if (!navigator.mediaDevices?.[method]) {
                setMessage(unavailable);
                return;
            }

            const idAtStart = ++requestId;
            opening = true;
            button.textContent = '取消開啟';
            setMessage(prompt);
            try {
                const selected = await navigator.mediaDevices[method](options);
                if (idAtStart !== requestId) {
                    selected.getTracks().forEach((track) => track.stop());
                    return;
                }
                stream = selected;
                stream.getVideoTracks().forEach((track) => {
                    track.addEventListener(
                        'ended',
                        () => {
                            if (idAtStart === requestId) {
                                close();
                                setMessage('預覽已中斷，可重新開啟。');
                            }
                        },
                        {once: true}
                    );
                });
                video.srcObject = stream;
                preview.hidden = false;
                button.textContent = stop;
                setMessage('');
            } catch (error) {
                if (idAtStart === requestId) {
                    close();
                    setMessage(error.name === 'NotAllowedError' ? denied : '無法開啟預覽，請檢查裝置與瀏覽器權限。');
                }
            } finally {
                if (idAtStart === requestId) {
                    opening = false;
                }
            }
        });
        window.addEventListener('pagehide', close);
        window.addEventListener('focusflow:session-ended', close);
    }

    setupPreview({
        id: 'camera',
        method: 'getUserMedia',
        options: {video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 360}}, audio: false},
        start: '開啟鏡頭',
        stop: '關閉鏡頭',
        prompt: '請允許瀏覽器使用鏡頭。',
        unavailable: '請在 HTTPS 或 localhost 使用支援鏡頭的瀏覽器。',
        denied: '鏡頭權限未開啟，請確認瀏覽器設定。'
    });

    setupPreview({
        id: 'screen',
        method: 'getDisplayMedia',
        options: {video: true, audio: false, selfBrowserSurface: 'exclude'},
        start: '分享螢幕',
        stop: '停止分享',
        prompt: '請在瀏覽器選擇想預覽的分頁、視窗或螢幕。',
        unavailable: '目前瀏覽器不支援螢幕分享，請試用桌面版 Chrome、Edge 或 Firefox。',
        denied: '螢幕分享已取消，或瀏覽器未取得螢幕權限。'
    });
})();
