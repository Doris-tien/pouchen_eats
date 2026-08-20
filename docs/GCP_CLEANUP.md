# GCP 專案清理清單（2026-08-20 盤點）

> **前提：目前的部署完全正常，這份清理不是必要的。**
> 價值在於：① 帳號整潔 ② 釋出「可啟用計費的專案數」額度，之後要開新專案才不會卡住。

---

## 為什麼當初綁不了帳單

錯誤訊息是「您已達**可啟用計費功能**的專案數量上限」——這個額度是綁在**帳單帳戶**上的，
而你的「個人專案」帳單帳戶底下正好有 5 個專案（AruCount、ArupakakunWeb、DiscordDateBot、JLanguage、pouchen-eats-api）。
所以刪掉「沒綁帳單」的空專案（例如 My First Project）**不會**釋出這個額度，必須處理已綁帳單的那些。

---

## 盤點結果

### 保留

| 專案 | ID | 原因 |
|---|---|---|
| pouchen-eats | `pouchen-eats` | 前端 Hosting（未綁帳單，Hosting 免費方案不需要） |
| pouchen-eats-api | `pouchen-eats-api` | 後端 Cloud Run |
| ArupakakunWeb | `arupakakunweb` | **網站還活著**（HOME \| Arupakakun Console），刪掉會直接下線 |
| DiscordDateBot | `discorddatebot` | 你標記保留 |
| DiscordBot | `discordbot-59caf` | 你標記保留 |
| JLanguage | `jlanguage-21cfb` | 你標記保留 |
| Siangyue | `siangyue-26508` | 你標記保留 |

### 不要動

| 專案 | ID | 原因 |
|---|---|---|
| superb-edge-ns5px | `superb-edge-ns5px` | 帳單掛在公司的「Hardware → Language Applications → AIDA」帳戶，你沒有此專案權限，也刪不掉 |

### 可以刪除（已確認是空的）

| 專案 | ID | 檢查結果 | 有綁帳單？ |
|---|---|---|---|
| AruCount | `arucount-a6da9` | Firebase 專案但 Hosting 未部署（Site Not Found）、未建立 Firestore、API 零流量 | ✅ 有（刪掉可釋出額度） |
| Generative Language Client | `gen-lang-client-0637032882` | 僅啟用 Gemini API、零流量（AI Studio 取 API key 時自動建立） | ✅ 有（另一個帳單帳戶） |
| workshop | `gen-lang-client-0405294955` | 僅啟用 Gemini API、零流量 | ✗ 無 |
| My First Project | `analytical-yen-470501-u1` | 只有新專案的預設 API、零資源、零流量 | ✗ 無 |

---

## 刪除步驟

### 事前確認（AruCount 專用）
雖然雲端是空的，還是先確認你的手機／本機沒有 app 還在讀它的設定
（找一下有沒有 `google-services.json`、`GoogleService-Info.plist` 或前端 firebaseConfig 裡出現 `arucount`）。

### 方式一：Console 點選（推薦，有二次確認）
1. 前往 https://console.cloud.google.com/cloud-resource-manager
2. 勾選要刪的專案 → 上方「**刪除**」
3. 輸入專案 ID 確認

### 方式二：指令
```bash
gcloud projects delete arucount-a6da9
gcloud projects delete gen-lang-client-0637032882
gcloud projects delete gen-lang-client-0405294955
gcloud projects delete analytical-yen-470501-u1
```

### 若只想釋出帳單額度、暫時不刪專案
把 AruCount 的計費停用即可（保留專案內容，之後想用再連回來）：
Console → 選擇 AruCount 專案 → 帳單 → 「**變更帳單帳戶 / 停用計費功能**」

---

## 刪除後的注意事項

- **有 30 天緩衝期**：專案會進入「待刪除」狀態，30 天內可復原；**在完全清除前仍佔用專案數配額**。
  但「已啟用計費的專案數」額度通常在停用計費／刪除後就會釋出。
- **確認額度真的釋出**：到 https://console.cloud.google.com/billing/projects 看「個人專案」底下是否少了一個。
- 若之後想把架構改回**同網域**（比較乾淨、免 CORS）：
  1. 釋出額度後，把「個人專案」帳單帳戶連結到 `pouchen-eats`
  2. 在 `pouchen-eats` 專案重新部署一份 Cloud Run（服務名 `pouchen-eats-api`、區域 `asia-east1`）
  3. `firebase.json` 加回 `/api/**` → Cloud Run 的 rewrite、`environment.prod.ts` 的 `apiBase` 改回 `''`
  4. 刪掉舊的 `pouchen-eats-api` 專案

  **但這純屬美化，現行跨網域架構運作正常，不建議為此花時間。**
