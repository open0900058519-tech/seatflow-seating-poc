# 席序｜賓客與座位排位管理 POC

繁體中文的婚禮／活動賓客管理介面。賓客資料與桌次採分離的正規化資料模型，桌次透過動態陣列管理，新增桌次沒有總數上限；批次新增單次最多 1,000 桌，適合快速建立大型場地。桌次檢視提供可縮放平移的 Floorplan 畫布、格線吸附、桌位拖動、賓客拖放入座、超載提示與復原；也可切換列表檢視。賓客名單提供搜尋、分組／入座狀態篩選與分頁。

## 技術

- React、TypeScript、Vite
- Tailwind CSS 4（Vite plugin）與專案 CSS 元件樣式
- Zustand persist + localStorage
- 原生 Pointer Events 與 HTML Drag and Drop API（未額外安裝 `@dnd-kit/core`）
- CSV 匯入／匯出；JSON 備份／還原

## 啟動

需要 Node.js 20.19+ 或 22.12+。在專案目錄安裝依賴並啟動開發伺服器（本環境使用 pnpm）：

```bash
pnpm install
pnpm dev
```

Vite 會顯示本機網址（通常是 `http://localhost:5173`）。正式建置與預覽：

```bash
pnpm build
pnpm preview
```

## 目錄

```text
src/
  App.tsx       賓客／桌次介面、表單、匯入匯出
  Floorplan.tsx 平移縮放畫布、賓客拖放與桌次重編號
  main.tsx      React 入口
  store.ts      Zustand 狀態、範例資料與 localStorage 持久化
  style.css     Tailwind 入口與介面樣式
  types.ts      Table、Guest、Data 型別
index.html
vite.config.ts
```

## 資料模型

`Table` 欄位：`id, name, capacity, shape, position: {x, y}, note`。`Guest` 欄位：`id, name, partySize, tag, side, tableId, seatStatus, note`；`side` 為 `groom`（男方／藍色）、`bride`（女方／紅色）或 `unset`，`tableId: null` 表示尚未入座。新增、刪除或重編桌次名稱時會依 table id 更新關聯賓客。localStorage key 為 `seating-poc-v1`；舊資料會保留並將缺少的方別設為未設定。

## 擴充後端 API

目前 Zustand store 是 UI 與資料操作的邊界。接上 API 時，可在 `src/store.ts` 將 `addTable`、`saveGuest`、`assign`、`deleteTable` 等操作改為呼叫 REST/GraphQL，再用回傳資料更新 store；保留 optimistic update 時需在失敗時回滾並顯示錯誤。建議 API 提供：

- `GET/POST/PATCH/DELETE /tables` 與 `POST /tables/batch`
- `GET/POST/PATCH/DELETE /guests`，以及 `PATCH /guests/:id/seat` 指派座位
- `GET /events/:eventId/seating` 取得活動桌次與賓客，匯入時於伺服器驗證欄位與桌次關聯

多使用者情境可將 `eventId` 納入資料與 API 路徑，並加入登入權限、伺服器端容量檢查、版本衝突處理及即時更新。切換後端持久化時，移除或停用 Zustand `persist`，避免瀏覽器快取與伺服器資料互相覆蓋。

## CSV 格式

匯入 CSV 第一列使用 `姓名,同行人數,分組,男方／女方,桌次,備註`。方別填「男方」或「女方」；桌次欄以目前桌次名稱對應，空白或不存在的桌次會匯入為未入座。匯出使用 UTF-8 BOM，方便試算表軟體開啟繁體中文；舊格式 CSV 仍可匯入，方別會設為未設定。

