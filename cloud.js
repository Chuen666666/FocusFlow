'use strict';

(() => {
    const accountMessage = document.querySelector('#account-message');
    const login = document.querySelector('#google-login');
    const logout = document.querySelector('#logout');
    const settings = document.querySelector('#account-settings');
    const accountEmail = document.querySelector('#account-email');
    const inviteForm = document.querySelector('#invite-form');
    const inviteEmail = document.querySelector('#invite-email');
    const inviteMessage = document.querySelector('#invite-message');
    const inviteList = document.querySelector('#invite-list');
    const scope = document.querySelector('#record-scope');
    const owner = document.querySelector('#record-owner');
    const recordsMessage = document.querySelector('#records-message');
    const guestMessage = accountMessage.textContent;
    const inviteHelp = inviteMessage.textContent;
    const config = window.focusFlowConfig?.firebase;
    if (!config?.apiKey || !config.authDomain || !config.projectId || !config.appId) {
        return;
    }

    let activeWorkspace;

    async function invitationId(sender, recipient) {
        const encoder = new TextEncoder();
        const emails = await Promise.all(
            [sender, recipient].map(async (address) => {
                const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(address)));
                return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
            })
        );
        return emails.sort().join('-');
    }

    function showRecordsMessage(text) {
        recordsMessage.textContent = text;
        recordsMessage.hidden = !text;
    }

    async function initializeCloud() {
        const sdk = 'https://www.gstatic.com/firebasejs/13.5.1/';
        const [{initializeApp}, authApi, dbApi] = await Promise.all([
            import(`${sdk}firebase-app.js`),
            import(`${sdk}firebase-auth.js`),
            import(`${sdk}firebase-firestore.js`)
        ]);
        const {getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut} = authApi;
        const {
            collection,
            deleteDoc,
            doc,
            getFirestore,
            limit,
            onSnapshot,
            orderBy,
            query,
            serverTimestamp,
            setDoc,
            Timestamp,
            updateDoc,
            where,
            writeBatch
        } = dbApi;
        const app = initializeApp(config);
        const auth = getAuth(app);
        const db = getFirestore(app);
        const invitations = collection(db, 'focusflowInvitations');

        function showWorkspace(user) {
            activeWorkspace?.close();
            activeWorkspace = null;
            settings.hidden = !user;
            login.hidden = Boolean(user);
            logout.hidden = !user;
            accountEmail.textContent = user?.email || '';
            inviteEmail.value = '';
            inviteMessage.textContent = inviteHelp;
            inviteList.replaceChildren();
            scope.hidden = true;
            owner.replaceChildren(new Option('我的紀錄', ''));
            showRecordsMessage('');

            if (!user) {
                accountMessage.textContent = guestMessage;
                if (accountWorkspace) {
                    openWorkspace(null);
                }
                return;
            }

            accountMessage.textContent = '正在載入帳號資料…';
            const workspace = connectWorkspace(user);
            activeWorkspace = workspace;
            openWorkspace(workspace);
            workspace.start();
        }

        function connectWorkspace(user) {
            const userId = user.uid;
            const email = user.email.toLowerCase();
            const taskCollection = collection(db, 'focusflowUsers', userId, 'tasks');
            const subscriptions = [];
            let recordSubscriptions = [];
            let invitationSets = new Map();
            let visibleInvites = [];
            let friends = new Map();
            let recordSnapshots = {};
            const pending = new Map();
            const writing = new Set();
            const pendingPrefix = `focusflow.pending-record.${userId}.`;

            const isActive = () => activeWorkspace === workspace && auth.currentUser?.uid === userId;
            const shareDoc = (first, second) => {
                const [lower, higher] = [first, second].sort();
                return doc(db, 'focusflowShares', lower, 'partners', higher);
            };

            function reportWriteFailure(error) {
                if (isActive()) {
                    setStorageIssue('cloud-write', '無法同步這次變更，請檢查連線或 Firebase 設定。');
                }
                console.error('FocusFlow Firestore write failed.', error);
            }

            function showRecords() {
                const records = new Map();
                for (const snapshot of Object.values(recordSnapshots)) {
                    for (const entry of snapshot.docs) {
                        const fields = entry.data();
                        records.set(entry.id, {
                            ...fields,
                            id: entry.id,
                            startedAt: fields.startedAt.toDate().toISOString(),
                            endedAt: fields.endedAt.toDate().toISOString()
                        });
                    }
                }
                if (!owner.value) {
                    for (const record of pending.values()) {
                        records.set(record.id, record);
                    }
                }
                setWorkspaceRecords([...records.values()]);
            }

            function refreshRecords() {
                recordSubscriptions.forEach((unsubscribe) => unsubscribe());
                recordSubscriptions = [];
                recordSnapshots = {};
                if (owner.value && !friends.has(owner.value)) {
                    owner.value = '';
                }
                const selectedOwner = owner.value;
                showRecords();
                showRecordsMessage('正在載入紀錄…');
                const source = collection(db, 'focusflowUsers', selectedOwner || userId, 'records');
                const recent = query(source, orderBy('endedAt', 'desc'), limit(5));
                watchRecords('recent', recent);

                const date = reportDateInput.value;
                if (date) {
                    const start = new Date(`${date}T00:00:00`);
                    const end = new Date(start);
                    end.setDate(end.getDate() + 1);
                    watchRecords(
                        'day',
                        query(
                            source,
                            where('endedAt', '>=', Timestamp.fromDate(start)),
                            where('endedAt', '<', Timestamp.fromDate(end))
                        )
                    );
                }

                function watchRecords(key, recordQuery) {
                    const current = recordSnapshots;
                    recordSubscriptions.push(
                        onSnapshot(
                            recordQuery,
                            {includeMetadataChanges: true},
                            (snapshot) => {
                                if (!isActive() || current !== recordSnapshots) {
                                    return;
                                }
                                if (selectedOwner && snapshot.metadata.fromCache) {
                                    delete current[key];
                                    showRecords();
                                    showRecordsMessage('連線後即可查看好友紀錄。');
                                    return;
                                }
                                current[key] = snapshot;
                                showRecords();
                                if (current.recent && (!date || current.day)) {
                                    showRecordsMessage('');
                                }
                            },
                            (error) => {
                                if (isActive() && current === recordSnapshots) {
                                    delete current[key];
                                    showRecords();
                                    showRecordsMessage('暫時無法載入紀錄，請確認帳號權限與連線。');
                                }
                                console.error('FocusFlow record subscription failed.', error);
                            }
                        )
                    );
                }
            }

            function flushRecords() {
                if (!isActive()) {
                    return;
                }
                for (const [id, record] of pending) {
                    if (writing.has(id)) {
                        continue;
                    }
                    const {id: recordId, startedAt, endedAt, ...fields} = record;
                    writing.add(id);
                    setDoc(doc(db, 'focusflowUsers', userId, 'records', recordId), {
                        ...fields,
                        startedAt: Timestamp.fromDate(new Date(startedAt)),
                        endedAt: Timestamp.fromDate(new Date(endedAt))
                    })
                        .then(() => {
                            pending.delete(id);
                            try {
                                localStorage.removeItem(pendingPrefix + id);
                            } catch (error) {
                                console.warn('FocusFlow could not clear an uploaded record.', error);
                            }
                            if (isActive() && pending.size === 0) {
                                clearStorageIssue('cloud-record');
                            }
                        })
                        .catch(reportWriteFailure)
                        .finally(() => writing.delete(id));
                }
            }

            function renderInvitations() {
                const all = new Map();
                for (const snapshot of invitationSets.values()) {
                    for (const entry of snapshot.docs) {
                        all.set(entry.id, {...entry.data(), id: entry.id});
                    }
                }
                visibleInvites = [...all.values()];
                const selected = owner.value;
                friends = new Map();
                inviteList.replaceChildren();
                for (const invite of visibleInvites) {
                    const outgoing = invite.senderUid === userId;
                    const contactEmail = outgoing ? invite.recipientEmail : invite.senderEmail;
                    const item = document.createElement('li');
                    const label = document.createElement('span');
                    label.textContent = contactEmail;
                    item.append(label);
                    if (invite.recipientUid) {
                        const friendId = outgoing ? invite.recipientUid : invite.senderUid;
                        friends.set(friendId, contactEmail);
                        appendAction(item, '停止共享', () => changeInvitation(invite, false));
                    } else if (outgoing) {
                        label.textContent += '（等待接受）';
                        appendAction(item, '取消邀請', () => changeInvitation(invite, false));
                    } else {
                        label.textContent += '（邀請你共享）';
                        appendAction(item, '接受', () => changeInvitation(invite, true));
                        appendAction(item, '拒絕', () => changeInvitation(invite, false));
                    }
                    inviteList.append(item);
                }

                owner.replaceChildren(new Option('我的紀錄', ''));
                for (const [id, address] of friends) {
                    owner.add(new Option(address, id));
                }
                owner.value = friends.has(selected) ? selected : '';
                scope.hidden = friends.size === 0;
                if (owner.value !== selected) {
                    refreshRecords();
                }
            }

            function appendAction(item, label, action) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'timer-button timer-secondary';
                button.textContent = label;
                button.addEventListener('click', async () => {
                    button.disabled = true;
                    try {
                        await action();
                    } finally {
                        button.disabled = false;
                    }
                });
                item.append(button);
            }

            async function changeInvitation(invite, accept) {
                if (!isActive()) {
                    return;
                }
                if (!navigator.onLine) {
                    inviteMessage.textContent = '連線後即可管理邀請。';
                    return;
                }
                const reference = doc(invitations, invite.id);
                const batch = writeBatch(db);
                if (accept) {
                    batch.update(reference, {recipientUid: userId});
                    batch.set(shareDoc(invite.senderUid, userId), {inviteId: invite.id});
                } else {
                    batch.delete(reference);
                    if (invite.recipientUid) {
                        batch.delete(shareDoc(invite.senderUid, invite.recipientUid));
                    }
                }

                try {
                    await batch.commit();
                    if (isActive()) {
                        inviteMessage.textContent = accept
                            ? '已接受邀請。可在每日專注報表的「查看對象」切換帳號。'
                            : '已更新邀請與共享狀態。';
                    }
                } catch (error) {
                    if (isActive()) {
                        inviteMessage.textContent = '無法更新邀請，請確認邀請仍有效且雙方尚未共享。';
                    }
                    console.error('FocusFlow invitation update failed.', error);
                }
            }

            const workspace = {
                ready: false,
                start() {
                    try {
                        for (const key of Object.keys(localStorage)) {
                            if (key.startsWith(pendingPrefix)) {
                                const record = JSON.parse(localStorage.getItem(key));
                                if (isStoredFocusRecord(record) && key === pendingPrefix + record.id) {
                                    pending.set(record.id, record);
                                }
                            }
                        }
                    } catch (error) {
                        console.warn('FocusFlow could not read pending records.', error);
                    }
                    flushRecords();
                    refreshRecords();

                    subscriptions.push(
                        onSnapshot(
                            query(taskCollection, orderBy('createdAt')),
                            {
                                includeMetadataChanges: true
                            },
                            (snapshot) => {
                                if (isActive()) {
                                    workspace.ready ||= !snapshot.metadata.fromCache;
                                    accountMessage.textContent = workspace.ready ? '' : '連線後即可載入帳號資料。';
                                    setWorkspaceTasks(
                                        snapshot.docs.map((entry) => ({
                                            id: entry.id,
                                            text: entry.data().text,
                                            completed: entry.data().completed
                                        }))
                                    );
                                }
                            },
                            (error) => {
                                if (isActive()) {
                                    workspace.ready = false;
                                    renderTasks();
                                    accountMessage.textContent = '無法載入待辦事項，請確認 Firestore 規則已發布。';
                                }
                                console.error('FocusFlow task subscription failed.', error);
                            }
                        )
                    );

                    const inbox = query(
                        invitations,
                        where('recipientEmail', '==', email),
                        where('recipientUid', '==', '')
                    );
                    const outgoing = query(invitations, where('senderUid', '==', userId));
                    const accepted = query(invitations, where('recipientUid', '==', userId));
                    for (const invitationQuery of [inbox, outgoing, accepted]) {
                        subscriptions.push(
                            onSnapshot(
                                invitationQuery,
                                {includeMetadataChanges: true},
                                (snapshot) => {
                                    if (isActive()) {
                                        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
                                            return;
                                        }
                                        invitationSets.set(invitationQuery, snapshot);
                                        renderInvitations();
                                    }
                                },
                                (error) => {
                                    if (isActive()) {
                                        invitationSets.delete(invitationQuery);
                                        renderInvitations();
                                        inviteMessage.textContent = '無法載入好友邀請，請確認 Firestore 規則已發布。';
                                    }
                                    console.error('FocusFlow invitation subscription failed.', error);
                                }
                            )
                        );
                    }
                },
                close() {
                    [...subscriptions, ...recordSubscriptions].forEach((unsubscribe) => unsubscribe());
                    invitationSets.clear();
                },
                createTask(task) {
                    setDoc(doc(taskCollection, task.id), {
                        text: task.text,
                        completed: false,
                        createdAt: serverTimestamp()
                    }).catch((error) => {
                        if (isActive() && !input.value) {
                            input.value = task.text;
                        }
                        reportWriteFailure(error);
                    });
                },
                toggleTask(task, completed) {
                    updateDoc(doc(taskCollection, task.id), {completed}).catch(reportWriteFailure);
                },
                deleteTask(taskId) {
                    deleteDoc(doc(taskCollection, taskId)).catch(reportWriteFailure);
                },
                saveRecord(record) {
                    pending.set(record.id, record);
                    try {
                        localStorage.setItem(pendingPrefix + record.id, JSON.stringify(record));
                    } catch (error) {
                        setStorageIssue('cloud-record', '紀錄等待同步。請保持頁面開啟，讓紀錄上傳。');
                        console.warn('FocusFlow could not store an unsynced record.', error);
                    }
                    showRecords();
                    flushRecords();
                },
                refreshRecords,
                flushRecords,
                async sendInvitation(address) {
                    if (!isActive()) {
                        return;
                    }
                    if (address === email) {
                        inviteMessage.textContent = '請輸入好友的 Google 帳號。';
                        return;
                    }
                    if (!navigator.onLine) {
                        inviteMessage.textContent = '連線後即可寄出站內邀請。';
                        return;
                    }
                    if (
                        visibleInvites.some(
                            (invite) => invite.senderEmail === address || invite.recipientEmail === address
                        )
                    ) {
                        inviteMessage.textContent = '這個帳號已有邀請或共享紀錄。';
                        return;
                    }
                    try {
                        const id = await invitationId(email, address);
                        if (!isActive()) return;
                        const batch = writeBatch(db);
                        batch.set(doc(invitations, id), {
                            senderUid: userId,
                            senderEmail: email,
                            recipientEmail: address,
                            recipientUid: '',
                            createdAt: serverTimestamp()
                        });
                        batch.set(doc(db, 'focusflowInvitationLimits', userId), {
                            inviteId: id,
                            sentAt: serverTimestamp()
                        });
                        await batch.commit();
                        if (isActive()) {
                            inviteEmail.value = '';
                            inviteMessage.textContent = '已發出站內邀請。';
                        }
                    } catch (error) {
                        if (isActive()) {
                            inviteMessage.textContent = '邀請發送失敗。若剛送過邀請，請等 30 秒再試。';
                        }
                        console.error('FocusFlow invitation could not be sent.', error);
                    }
                }
            };
            return workspace;
        }

        login.addEventListener('click', async () => {
            if (isTimerLocked()) {
                accountMessage.textContent = '請先完成或重設計時，再登入 Google。';
                return;
            }
            login.disabled = true;
            try {
                await signInWithPopup(auth, new GoogleAuthProvider());
            } catch (error) {
                accountMessage.textContent =
                    error.code === 'auth/unauthorized-domain'
                        ? 'Firebase 尚未授權這個網域。'
                        : 'Google 登入未完成，請允許彈出視窗後再試。';
                console.error('FocusFlow Google login failed.', error);
            } finally {
                login.disabled = false;
            }
        });
        logout.addEventListener('click', async () => {
            if (isTimerLocked()) {
                accountMessage.textContent = '請先完成或重設計時，再登出。';
                return;
            }
            try {
                await signOut(auth);
            } catch (error) {
                accountMessage.textContent = '暫時無法登出，請再試一次。';
                console.error('FocusFlow logout failed.', error);
            }
        });
        inviteForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const button = inviteForm.querySelector('button');
            button.disabled = true;
            try {
                await activeWorkspace?.sendInvitation(inviteEmail.value.trim().toLowerCase());
            } finally {
                button.disabled = false;
            }
        });
        owner.addEventListener('change', () => activeWorkspace?.refreshRecords());
        window.addEventListener('online', () => activeWorkspace?.flushRecords());
        window.addEventListener('offline', () => {
            if (owner.value) {
                activeWorkspace?.refreshRecords();
            }
        });
        onAuthStateChanged(auth, (user) => {
            if (user && (!user.emailVerified || !user.email)) {
                signOut(auth).catch(console.error);
                return;
            }
            showWorkspace(user);
        });
    }

    accountMessage.textContent = '正在連線 Firebase…';
    initializeCloud().catch((error) => {
        accountMessage.textContent = '目前無法連線 Firebase，可繼續使用這台裝置上的訪客資料。';
        console.error('FocusFlow Firebase setup failed.', error);
    });
})();
