# 中大校園圖譜

中央大學校園地圖查詢 Web App，以 HTML、CSS、JavaScript、MapLibre GL JS 與 Firebase Web SDK 建置，沒有本機打包步驟。

## 本機啟動

在專案資料夾執行：

```powershell
py -m http.server 8000
```

瀏覽器開啟 `http://localhost:8000`。網站需使用 HTTPS 或 localhost，並以 Google 帳號登入後使用受保護的 Firebase 資料。

## 3D 校園圖

- `data/campus-buildings.geojson` 含校園範圍 126 個 OpenStreetMap 建物輪廓及 OSM way ID，供選取、標示及連結 Firestore 建築文件；`data/campus-building-models.geojson` 是專供立體渲染的衍生幾何，已合併互相重疊的輪廓以避免重複擠出產生破面。`data/campus-boundary.geojson` 保存 OSM 國立中央大學校園關係邊界，用於限制可移動範圍及將校區外遮成白底。
- GeoJSON 由 OpenStreetMap API 校園範圍資料整理；資料與衍生資料依 Open Database License (ODbL) 提供。請保留畫面上的 `© OpenStreetMap contributors` 來源標示。資料來源：[OpenStreetMap Copyright](https://www.openstreetmap.org/copyright)。
- MapLibre GL JS 載入 OpenFreeMap Liberty 向量圖層，顯示道路與地圖標籤。OpenFreeMap 服務及圖磚來源需遵循其[使用條款](https://openfreemap.org/)。
- 地圖相機可移動至校園周邊，前門方向多留一些範圍；周邊底圖以白色淡化，校外建物輪廓改用 `data/outside-buildings.geojson` 的 OpenStreetMap 全解析度 footprint，以淡灰白色做淺立體擠出，並以固定光向、柔焦邊緣和淡化陰影呈現若隱若現的效果；校內建物保持清晰，校外不加標籤。
- 驗證發現 OpenFreeMap 向量圖磚最高縮放層級為 z14，而校園地圖常用 z17；校外足跡因此被放大使用，輪廓有明顯簡化。新版改用 OpenStreetMap API 邊界擷取，範圍比相機略寬，包含 282 個 building ways 及 2 個 multipolygon relations。大多數 OSM 建物沒有實測高度：標有 `height`／`building:levels` 時採用標籤，否則只做 3.2 公尺淺擠出，不將推估高度當成實測值。校園 3D 建物依圖資高度以冷白光和藍青色漸層呈現。
- GeoJSON 與衍生資料依 Open Database License (ODbL) 提供。請保留畫面上的 `© OpenStreetMap contributors` 來源標示。資料來源：[OpenStreetMap Copyright](https://www.openstreetmap.org/copyright)。OSM 名稱與輪廓是地圖參考資料，未與已發布的 Firebase 建築文件連結前，介面會標示「尚未校方核實」。
- OSM 建物與校方正式資料以 `buildings/{buildingId}.geoJsonFeatureId` 對應（例如 `way/202806573`）。
- Google Maps 僅作視覺參考，未複製或嵌入 Google Maps 圖磚、截圖或資料。

## Firebase

Firebase Project ID：`ncu-map-b4c9d`。Web SDK 設定位於 `js/firebase.js`；Web API key 是公開前端識別設定，不是伺服器金鑰。Google 登入與 Cloud Firestore 需在 Firebase Console 啟用，並將本機與實際 GitHub Pages 網域加入 Authentication 授權網域。

資料集合依規格命名為 `buildings`、`floors`、`places`、`submissions`、`adminUsers` 與 `changeLogs`。一般使用者的文字回報不記錄登入者 UID，只有管理員可讀取回報佇列。戶外定位只在頁面記憶體顯示，不寫入 Firestore。

本次更新後的 `firestore.rules` 尚未部署；部署前請先在 Firebase Console 確認新專案資料庫使用狀態。規則部署命令：

```powershell
npx -y firebase-tools@latest deploy --only firestore:rules
```

設定管理員時，在 `adminUsers/{UID}` 設定 `role: "admin"`、`enabled: true`。此白名單只能由可信任管理者在 Firebase Console 維護。部署新規則以前，既有已部署規則仍可能使用舊的 `admins`／`logs` 集合名稱。

### 仍需 Firebase Console 設定的項目

- **Firebase Storage**：目前樓層圖仍存為受限大小的 Firestore Data URL，尚未符合規格要求的 Storage 圖檔路徑。專案 Storage bucket 是否已啟用尚未確認。
- **App Check**：目前未設定網站的 reCAPTCHA Enterprise／v3 站台金鑰與 Firebase App Check 強制執行。完成 Console 設定後，還需在 `js/firebase.js` 加入 App Check 初始化。
- **部署規則**：本機規則已改為規格中的 `adminUsers`、`changeLogs`，並移除回報 UID；這些規則尚未發布到 Firebase。

## GitHub Pages

`.github/workflows/pages.yml` 會在 `main` 分支更新時自動部署靜態網站。請確認 GitHub Pages 網域已加入 Firebase Authentication 授權網域。

## 規格檢核摘要

- 已完成：Google 登入流程、MapLibre 3D 校園圖、校園 GeoJSON、建築名稱搜尋、建物選取、戶外 GPS 標記與記憶體限定、未核實圖資標示、規格要求的管理員／更新紀錄集合路徑、匿名文字回報欄位。
- 受資料就緒限制：室內樓層圖與房間只能在取得並核實授權圖資後發布。目前 Firestore 沒有已發布建築資料，因此回報表單仍會要求先建立並發布資料。
- 待完成：Storage 樓層圖上傳、App Check Console 設定、部署更新後的 Firestore Rules。未提供校方核實的建築簡介不會自動編造。

## 專案檔案

- `index.html`：App 入口與 MapLibre GL JS 載入。
- `styles.css`：校園圖譜桌面與手機介面。
- `js/firebase.js`：Firebase 初始化。
- `js/service.js`：Google 登入、Firestore 查詢及資料寫入。
- `js/app.js`：MapLibre 地圖、搜尋、定位、詳情與管理介面。
- `data/campus-buildings.geojson`：可追溯來源的校園建物圖徵。
- `data/campus-boundary.geojson`：OpenStreetMap 國立中央大學校園邊界（relation/18727079），依 ODbL-1.0 標示來源。
- `firebase.json`、`.firebaserc`、`firestore.rules`：Firebase 專案與規則設定。
