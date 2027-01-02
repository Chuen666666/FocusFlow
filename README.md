# FocusFlow

FocusFlow 是繁體中文的專注工具，提供待辦清單、可調整的番茄鐘、鏡頭與螢幕陪讀預覽，以及專注報表。可安裝成 PWA，訪客模式支援離線使用。 [開啟 FocusFlow](https://focusflow.chuen666666.com/)

## 訪客模式與帳號

- 訪客可以使用待辦、番茄鐘、陪讀預覽和專注報表。待辦與專注紀錄只存在目前的瀏覽器。登入會切換到帳號資料，原本的訪客資料仍保留在本機。
- 使用 Google 登入後，帳號內的待辦與專注紀錄可以跨裝置同步，也可以和接受邀請的好友互看專注紀錄。

## 課程成果

本專案是《AI 時代的程式開發與管理：AI × Git × GitHub》的課程驗收成果。 [課程教學儲存庫](https://github.com/stu1001234-netizen/AI-Git-GitHub-Workshop)

## 在本機開發

從專案根目錄啟動靜態網站，再開啟 <http://localhost:8000/>。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

在本機可以直接測試訪客模式。自架網站或需要測試帳號功能時，請使用自己的 Firebase 專案。 [Firebase 自架指南](./docs/firebase.md)

## 提交變更

使用 Node.js 24 與 Java 17。首次開發時安裝工具並啟用推送前檢查。

```sh
npm ci --ignore-scripts
npm run hooks:install
npm run check
```

使用 `npm run format` 整理格式。之後請透過 Pull Request 合併至 `main`，GitHub 會執行相同的 lint、格式及 W3C HTML/CSS 驗證。

## 授權

FocusFlow 採用 [MIT 授權](./LICENSE)。
