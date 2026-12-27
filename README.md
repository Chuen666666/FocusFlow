# FocusFlow

FocusFlow 是繁體中文的專注工具，提供待辦清單、可調整的番茄鐘、鏡頭與螢幕陪讀預覽，以及專注報表。可安裝成 PWA，訪客模式支援離線使用。 [開啟 FocusFlow](https://focusflow.chuen666666.com/)

## 課程成果

本專案是《AI 時代的程式開發與管理：AI × Git × GitHub》的課程驗收成果。 [課程教學儲存庫](https://github.com/stu1001234-netizen/AI-Git-GitHub-Workshop)

## 在本機開發

從專案根目錄啟動靜態網站，再開啟 <http://localhost:8000/>。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

網站可直接使用訪客模式。Google 登入、跨裝置同步與好友紀錄共享需完成 [Firebase 設定](./docs/firebase.md)。

## 提交變更

使用 Node.js 24 與 Java 17。首次開發時安裝工具並啟用推送前檢查。

```sh
npm ci --ignore-scripts
npm run hooks:install
npm run check
```

使用 `npm run format` 整理格式。之後請透過 Pull Request 合併至 `main`，GitHub 會執行相同的 lint、格式及 W3C HTML/CSS 驗證。
