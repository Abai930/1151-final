# 中大立體地圖查詢系統（前端示範）

純 HTML、CSS 與 JavaScript 前端。介面、互動和模擬資料服務分開放置，不需安裝前端套件。

## 本機啟動

在此資料夾開啟 PowerShell，執行：

```powershell
py -m http.server 8000
```

瀏覽器開啟 `http://localhost:8000`。頁面使用一般 JavaScript 腳本載入，直接開啟 `index.html` 也能顯示；若瀏覽器限制本機儲存，資料會暫存在記憶體，透過 `http://localhost` 啟動可保留資料。

## 示範帳號

登入頁提供一般使用者及白名單管理員兩個示範角色。它們只用來驗證前端流程，沒有連接 Google 登入；權限及資料儲存也只由本機模擬服務處理。

## 前端結構

- `index.html`：應用入口。
- `styles.css`：桌面與手機版樣式。
- `js/app.js`：頁面呈現、互動與流程控制。
- `js/service.js`：模擬登入、權限、搜尋、資料回報、管理審核、發布、匯入及更新紀錄。
- `js/data.js`：明確標為示範的建築與地圖資料。

示範建築及回報保存在瀏覽器 `localStorage`，登入狀態只放在 `sessionStorage`。管理員樓層圖以瀏覽器本機模擬儲存，限 1 MB；使用「重設模擬資料」可還原種子資料。

## 資料與整合限制

目前沒有校方授權的校園 GeoJSON、正式建築清單或樓層圖，因此戶外圖面是互動式示意圖，建築名稱與位置均為示範值；它不是 MapLibre 3D 校園圖，也不能將真實 GPS 座標對位到圖面。室內頁面會顯示「室內資料尚未提供」，直到管理員輸入並核實可用資料。

尚未串接 Firebase Authentication、Firestore、Storage、App Check 或 GitHub Pages。上線前需以校方授權圖資替換示範內容，再將模擬服務接到 Firebase，並部署及驗證 Firestore／Storage Security Rules。前端角色控制只供本機流程測試，不能作為正式授權機制。
