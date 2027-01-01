'use strict';

(() => {
    const pipMessage = document.querySelector('#preview-pip-message');

    function setStatus(message, text) {
        message.textContent = text;
        message.hidden = !text;
    }

    function stopTracks(stream) {
        stream?.getTracks().forEach((track) => track.stop());
    }

    function supportsVideoPip(video) {
        return document.pictureInPictureEnabled && typeof video.requestPictureInPicture === 'function';
    }

    function isInPictureInPicture(video) {
        return document.pictureInPictureElement === video || video.webkitPresentationMode === 'picture-in-picture';
    }

    async function exitPictureInPicture(video) {
        if (document.pictureInPictureElement === video) {
            await document.exitPictureInPicture();
        } else if (video.webkitPresentationMode === 'picture-in-picture') {
            video.webkitSetPresentationMode('inline');
        }
    }

    async function enterPictureInPicture(video) {
        const source = video.srcObject;
        if (supportsVideoPip(video)) {
            await video.requestPictureInPicture();
        } else {
            video.webkitSetPresentationMode('picture-in-picture');
        }
        if (!source || !video.srcObject) {
            await exitPictureInPicture(video);
        }
    }

    function setupPictureInPicture(preview, video) {
        const button = preview.querySelector('.preview-pip');
        const label = preview.querySelector('figcaption span').textContent;

        function render() {
            const active = isInPictureInPicture(video);
            const supported =
                supportsVideoPip(video) ||
                (typeof video.webkitSetPresentationMode === 'function' &&
                    video.webkitSupportsPresentationMode?.('picture-in-picture'));
            button.hidden = !video.srcObject || !video.readyState || !supported;
            button.textContent = active ? '結束子母畫面' : '子母畫面';
            button.setAttribute('aria-label', `${label}：${button.textContent}`);
        }

        for (const event of [
            'loadedmetadata',
            'emptied',
            'enterpictureinpicture',
            'leavepictureinpicture',
            'webkitpresentationmodechanged'
        ]) {
            video.addEventListener(event, render);
        }
        button.addEventListener('click', async () => {
            setStatus(pipMessage, '');
            try {
                if (isInPictureInPicture(video)) {
                    await exitPictureInPicture(video);
                } else {
                    await enterPictureInPicture(video);
                }
            } catch {
                setStatus(pipMessage, '無法切換子母畫面，請確認瀏覽器允許此功能。');
            }
        });
    }

    function setupPreview({
        id,
        messageId = `${id}-message`,
        method,
        options,
        start,
        stop,
        prompt,
        unavailable,
        errorMessage,
        endedMessage = () => '預覽已中斷，可重新開啟。',
        validate,
        onChange
    }) {
        const button = document.querySelector(`#${id}-toggle`);
        const preview = document.querySelector(`#${id}-preview`);
        const video = preview.querySelector('video');
        setupPictureInPicture(preview, video);
        const message = document.getElementById(messageId);
        let stream;
        let requestId = 0;
        let opening = false;

        function close(note = '') {
            requestId += 1;
            opening = false;
            void exitPictureInPicture(video).catch(() => {});
            stopTracks(stream);
            stream = null;
            video.srcObject = null;
            preview.hidden = true;
            button.textContent = start;
            setStatus(message, note);
            onChange?.();
        }

        async function open() {
            if (stream) {
                return true;
            }
            if (!navigator.mediaDevices?.[method]) {
                setStatus(message, unavailable);
                return false;
            }

            const idAtStart = ++requestId;
            opening = true;
            button.textContent = '取消開啟';
            setStatus(message, prompt);
            onChange?.();
            let selected;
            try {
                selected = await navigator.mediaDevices[method](options);
                if (idAtStart !== requestId) {
                    stopTracks(selected);
                    return false;
                }
                const [track] = selected.getVideoTracks();
                if (track?.readyState !== 'live') {
                    throw new DOMException('No live video track', 'NotReadableError');
                }
                validate?.(track);
                stream = selected;
                track.addEventListener(
                    'ended',
                    () => {
                        if (idAtStart === requestId) {
                            close(endedMessage());
                        }
                    },
                    {once: true}
                );
                if (onChange) {
                    track.addEventListener('mute', onChange);
                    track.addEventListener('unmute', onChange);
                }
                video.srcObject = stream;
                preview.hidden = false;
                button.textContent = stop;
                setStatus(message, '');
                return true;
            } catch (error) {
                if (selected && stream !== selected) {
                    stopTracks(selected);
                }
                if (idAtStart === requestId) {
                    close(errorMessage(error));
                }
                return false;
            } finally {
                if (idAtStart === requestId) {
                    opening = false;
                    onChange?.();
                }
            }
        }

        return {
            button,
            video,
            get track() {
                return stream?.getVideoTracks()[0];
            },
            get opening() {
                return opening;
            },
            open,
            close
        };
    }

    const openBothButton = document.querySelector('#camera-open-both');
    const closeAllButton = document.querySelector('#camera-close-all');
    const cameraMessage = document.querySelector('#camera-message');
    const autoPipHint = document.querySelector('#camera-auto-pip');
    const singleCameraMessage = '目前只能顯示一個鏡頭。若要換鏡頭，請先關閉目前的畫面。';
    let cameraRequest = null;
    let mutedCameraTimeout;
    let autoPipSupported = typeof navigator.mediaSession?.setActionHandler === 'function';
    let autoPipRegistered = false;

    function openAutomaticPictureInPicture() {
        if (document.pictureInPictureElement) {
            return;
        }
        const camera = cameras.find(
            ({track, video}) =>
                track?.readyState === 'live' && !track.muted && video.readyState && supportsVideoPip(video)
        );
        if (camera) {
            void enterPictureInPicture(camera.video).catch(() => {});
        }
    }

    function updateAutomaticPictureInPicture() {
        const shouldRegister =
            autoPipSupported &&
            cameras.some(({track, video}) => track?.readyState === 'live' && supportsVideoPip(video));
        if (shouldRegister === autoPipRegistered) {
            return;
        }
        try {
            navigator.mediaSession.setActionHandler(
                'enterpictureinpicture',
                shouldRegister ? openAutomaticPictureInPicture : null
            );
            autoPipRegistered = shouldRegister;
        } catch {
            autoPipSupported = false;
            autoPipRegistered = false;
        }
        autoPipHint.hidden = !autoPipRegistered;
    }

    function renderCameraControls() {
        for (const camera of cameras) {
            camera.button.disabled = Boolean(cameraRequest && !camera.track && !camera.opening);
        }
        const [front, rear] = cameras;
        openBothButton.disabled = Boolean(cameraRequest || (front.track && rear.track));
        closeAllButton.hidden = !cameras.some((camera) => camera.track || camera.opening);
        updateAutomaticPictureInPicture();

        window.clearTimeout(mutedCameraTimeout);
        if (!document.hidden && front.track && rear.track && front.track.muted !== rear.track.muted) {
            const muted = front.track.muted ? front : rear;
            // Some browsers mute a stream when the other camera starts. Wait out brief interruptions.
            mutedCameraTimeout = window.setTimeout(() => {
                if (!document.hidden && muted.track?.muted) {
                    muted.close(singleCameraMessage);
                }
            }, 900);
        }
    }

    function setupCamera(id, label, facingMode) {
        const front = facingMode === 'user';
        const facing = front ? {ideal: facingMode} : {exact: facingMode};
        const otherCamera = () => cameras[front ? 1 : 0];
        return setupPreview({
            id,
            messageId: 'camera-message',
            method: 'getUserMedia',
            options: {video: {facingMode: facing, width: {ideal: 640}, height: {ideal: 360}}, audio: false},
            start: `開啟${label}`,
            stop: `關閉${label}`,
            prompt: `請允許瀏覽器使用${label}。`,
            unavailable: '請在 HTTPS 或 localhost 使用支援鏡頭的瀏覽器。',
            validate(track) {
                const settings = track.getSettings();
                const otherId = otherCamera().track?.getSettings().deviceId;
                if (
                    (settings.facingMode && settings.facingMode !== facingMode) ||
                    (!front &&
                        !settings.facingMode &&
                        !navigator.mediaDevices.getSupportedConstraints?.().facingMode) ||
                    (otherId && settings.deviceId === otherId)
                ) {
                    throw new DOMException('No distinct camera with the requested facing mode', 'NotFoundError');
                }
            },
            errorMessage(error) {
                if (error.name === 'NotAllowedError') {
                    return '鏡頭權限未開啟，請確認瀏覽器設定。';
                }
                if (otherCamera().track) {
                    return `無法同時開啟${label}。如要切換，請先關閉目前的鏡頭再試。`;
                }
                if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
                    return `目前找不到可用的${label}。`;
                }
                return `無法開啟${label}，請確認鏡頭未被其他應用程式占用。`;
            },
            endedMessage: () =>
                otherCamera().track ? `${label}已中斷，目前只顯示另一個鏡頭。` : `${label}預覽已中斷，可重新開啟。`,
            onChange: renderCameraControls
        });
    }

    const cameras = [setupCamera('camera', '前鏡頭', 'user'), setupCamera('rear-camera', '後鏡頭', 'environment')];

    async function openCameras(requested) {
        if (cameraRequest) {
            return;
        }
        const request = {cancelled: false};
        cameraRequest = request;
        try {
            for (const camera of requested) {
                const other = cameras.find((preview) => preview !== camera && preview.track);
                if (request.cancelled || !(await camera.open())) {
                    break;
                }
                if (!request.cancelled && other && !other.track) {
                    setStatus(cameraMessage, singleCameraMessage);
                }
            }
        } finally {
            cameraRequest = null;
            renderCameraControls();
        }
    }

    function closeCameras() {
        if (cameraRequest) {
            cameraRequest.cancelled = true;
        }
        for (const camera of cameras) {
            camera.close();
        }
    }

    for (const camera of cameras) {
        camera.button.addEventListener('click', () => {
            if (camera.track || camera.opening) {
                if (cameraRequest) {
                    cameraRequest.cancelled = true;
                }
                camera.close();
            } else {
                void openCameras([camera]);
            }
        });
    }
    openBothButton.addEventListener('click', () => void openCameras(cameras));
    closeAllButton.addEventListener('click', closeCameras);
    document.addEventListener('visibilitychange', renderCameraControls);

    const screen = setupPreview({
        id: 'screen',
        method: 'getDisplayMedia',
        options: {video: true, audio: false, selfBrowserSurface: 'exclude'},
        start: '分享螢幕',
        stop: '停止分享',
        prompt: '請在瀏覽器選擇想預覽的分頁、視窗或螢幕。',
        unavailable: '目前瀏覽器不支援螢幕分享，請試用桌面版 Chrome、Edge 或 Firefox。',
        errorMessage: (error) =>
            error.name === 'NotAllowedError'
                ? '螢幕分享已取消，或瀏覽器未取得螢幕權限。'
                : '無法開啟螢幕預覽，請檢查裝置與瀏覽器權限。'
    });
    screen.button.addEventListener('click', () => {
        if (screen.track || screen.opening) {
            screen.close();
        } else {
            void screen.open();
        }
    });
    window.addEventListener('pagehide', () => {
        closeCameras();
        screen.close();
    });
})();
