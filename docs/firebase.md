# 自架 FocusFlow 時設定 Firebase

這份指南供 fork 專案、自架網站或在本機測試帳號功能的開發者使用。正式 FocusFlow 已接上 Firebase，訪客模式可直接使用。

1. 登入 Firebase Console，點 **Create a project** 或 **Add project**，建立一個 FocusFlow 專案。建立後從專案首頁按 **Web** 圖示 `</>` 登記網頁應用程式並保留顯示的 `firebaseConfig`。網站使用 Cloudflare 提供的前端主機。 [Firebase Console](https://console.firebase.google.com/) · [註冊 Firebase 網頁應用程式](https://firebase.google.com/docs/web/setup)
2. 在 **Authentication → Sign-in method** 啟用 **Google**，選擇專案支援信箱並儲存。到 **Authentication → Settings → Authorized domains** 新增你自己的網站網域。要在本機實測 Google 登入時，也加入 `localhost`。 [Firebase Google 登入](https://firebase.google.com/docs/auth/web/google-signin) · [授權網域](https://firebase.google.com/docs/auth/faq-and-troubleshooting)
3. 在 **Firestore Database** 建立 **Standard edition** 的 `(default)` 資料庫，選好位置並使用 **Production mode**。到 **Firestore Database → Rules**，貼上本專案的 [firestore.rules](../firestore.rules) 並按 **Publish**。 [建立 Firestore 資料庫](https://firebase.google.com/docs/firestore/quickstart) · [發布安全規則](https://firebase.google.com/docs/firestore/security/get-started)
4. 打開 [config.js](../config.js)，將 `firebase` 裡的 `apiKey`、`authDomain`、`projectId`、`appId` 換成步驟 1 取得的公開網頁設定。直接使用 Firebase 提供的 `authDomain`，例如 `你的專案-id.firebaseapp.com`。這個檔案只放公開設定，服務帳戶金鑰及 OAuth client secret 留在各服務的管理介面。 [Firebase 網頁設定](https://firebase.google.com/docs/web/setup#config-object)
5. 將更新部署到自己的網站，開啟後確認「使用 Google 登入」。用兩個 Google 帳號各完成一輪專注，測試邀請前、接受邀請後，以及停止共享後能查看哪些紀錄。

若用 Firebase CLI 管理規則，可執行 `firebase deploy --only firestore:rules --project 你的專案-id`。Cloudflare 繼續負責發布前端。 [Firebase CLI 規則部署](https://firebase.google.com/docs/rules/manage-deploy#use_the_firebase_cli)

更新既有網站時，先發布新版規則，再發布新版靜態資產。新增的邀請由雙方信箱決定同一筆文件，每個帳號兩次發送至少間隔 30 秒。舊邀請仍可接受、拒絕、取消或停止共享，舊版前端需重新整理才能送出新邀請。
