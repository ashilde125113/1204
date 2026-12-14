# 交通總管前端示範

依《交通總管_最終系統規格書》實作的 HTML、CSS、JavaScript 前端。班次、票價、座位及登入仍由本機模擬服務提供；可選擇透過 Google Maps Routes API 顯示大眾運輸時間估算，並與模擬班次分開標示。

## 啟動

需要 Node.js 20 或更新版本，無需安裝第三方套件。

```sh
node server.mjs
```

瀏覽 `http://127.0.0.1:4173`。伺服器只用於本機預覽；部署時可將靜態檔案放到 GitHub Pages。

### Google Maps 時間估算

1. 在 Google Cloud 專案啟用 Routes API，設定帳單，建立只允許 Routes API 的伺服器 API 金鑰。
2. 在啟動伺服器的終端機設定金鑰，再啟動：

   ```powershell
   $env:GOOGLE_MAPS_API_KEY = "你的伺服器金鑰"
   node server.mjs
   ```

金鑰只由本機 Node 伺服器讀取，不會送到瀏覽器。查詢會把起點、目的地和出發時間傳給 Google，呼叫 Routes API 的大眾運輸模式。沒有金鑰或 Google 暫時無回應時，原本的示範路線仍可使用。GitHub Pages 是純靜態代管，無法提供此安全代理；正式部署需把 `/api/google-route-estimate` 移至可執行伺服器的後端，並在該後端設定金鑰。

### Firebase Google 登入

1. 在 Firebase Console 建立或選取專案，新增 Web App，並在 Authentication 的登入方式啟用 Google。
2. 將 Firebase Console 提供的 `apiKey`、`authDomain`、`projectId`、`appId` 填入 `src/firebaseConfig.js`。
3. 在 Authentication > Settings > Authorized domains 加入本機與正式網站網域（例如 `localhost` 與 GitHub Pages 的主機名稱）。

Google 登入使用 Firebase Authentication；登入後可用 Firebase UID 隔離此瀏覽器內的收藏。電子郵件與密碼選項仍是原本的本機示範流程，尚未連 Firebase。Firebase Web 設定會隨前端提供，請勿在此檔放置服務帳戶私鑰或其他伺服器憑證。

## 功能

- 單程與來回行程；去程、回程可各自設定起訖地、日期、時間與時段。
- 人數、學生優惠、費用／時間／便利度排序、同等重要，以及四項硬性限制。
- 示範路線：台北－高雄、台北－台中、台中－台南及其反向路線。
- 綜合推薦、最低價、最快排序；限制不符與無示範路線提示。
- 路線時間軸、票價、接駁、座位、學生優惠狀態及業者官方資訊外連。
- Firebase Google 登入與本機示範電子郵件登入；收藏、重新命名、編輯條件及刪除示範帳號資料。
- 收藏使用瀏覽器 `localStorage`；登入示範狀態只存在 `sessionStorage`。密碼不會保存。

## 結構

- `index.html`：頁面結構與對話框。
- `styles.css`：元件樣式與 RWD。
- `src/main.js`：介面事件、狀態與畫面呈現。
- `src/domain/itinerary.js`：輸入資料、路線時間、費用、限制及排序邏輯。
- `src/services/mockTransitService.js`：交通資料服務介面與模擬實作。
- `src/services/mockAuthService.js`：登入服務介面與模擬實作。
- `src/services/favoritesRepository.js`：常用路線資料存取。
- `src/data/demoRoutes.js`：明確標記的示範路線資料。

後續串接 Firebase 時，可替換 `src/services/` 中的服務實作，並保留前端與路線領域邏輯的介面。

## 驗證

```sh
node --test
```

測試涵蓋路線查詢、來回加總、學生示範折扣、排序、限制條件、缺資料狀態、模擬登入與收藏資料隔離。

