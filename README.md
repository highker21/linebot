# LineBot — Claude Code AI 助理系統

基於 Claude Code 的 Line Bot AI 助理，可接收 Line 訊息並透過 Claude AI 自動回覆。

---

## 安裝需求

- [Claude Code](https://claude.ai/code) — AI 核心
- [Bun](https://bun.sh) — JavaScript 執行環境
- [ngrok](https://ngrok.com) 或其他 HTTPS tunnel 工具（Line Webhook 需要 HTTPS）
- Line Developers 帳號

---

## 安裝步驟

### 第一步：複製專案

```bash
cp -r linebot ~/linebot
```

或直接使用當前資料夾。

### 第二步：設定 Line API Token

1. 前往 [Line Developers Console](https://developers.line.biz/)
2. 建立一個 Messaging API Channel
3. 取得以下資訊：
   - **Channel access token**（長期）
   - **Channel secret**

4. 建立設定檔：

```bash
mkdir -p ~/.claude/channels/line
cp line-channel/.env.example ~/.claude/channels/line/.env
```

5. 編輯 `~/.claude/channels/line/.env`，填入實際 token

### 第三步：設定管理員 Line ID

1. 取得你的 Line User ID（可用 Line Developers 的 Webhook 測試取得，格式為 `U` 開頭）
2. 修改以下兩個檔案，將 `YOUR_ADMIN_LINE_ID` 替換為實際 ID：
   - `CLAUDE.md`（搜尋 `YOUR_ADMIN_LINE_ID`）
   - `soul.md`（搜尋 `YOUR_ADMIN_LINE_ID`）
3. 修改 `line-channel/config.json`，填入 token 和 Line ID

### 第四步：設定 access.json（允許自己傳訊）

```bash
mkdir -p ~/.claude/channels/line
cat > ~/.claude/channels/line/access.json << 'EOF'
{
  "allowFrom": ["YOUR_ADMIN_LINE_ID"]
}
EOF
```

### 第五步：啟動 ngrok（取得 HTTPS URL）

```bash
ngrok http 3000
```

記下 `https://xxxx.ngrok-free.app` 格式的網址。

### 第六步：設定 Line Webhook

1. 回到 Line Developers Console
2. Messaging API → Webhook URL 填入：
   `https://xxxx.ngrok-free.app/webhook`
3. 開啟 Use webhook

### 第七步：設定個人資訊

修改 `soul.md` 中的個人資訊（姓名、職稱、服務範圍等）

### 第八步：啟動 Claude Code

```bash
cd ~/linebot
claude
```

---

## 目錄說明

```
linebot/
├── CLAUDE.md          # AI 行為準則（必須設定管理員 ID）
├── MEMORY.md          # AI 記憶（自動更新）
├── soul.md            # 助理人格設定（請自訂）
├── README.md          # 本說明檔
├── knowledge/         # 知識庫（放入你的專業文件）
│   ├── INDEX.md       # 知識庫索引
│   └── medical/       # 範例：醫學知識分類
├── chat/              # 使用者對話記錄（自動產生）
├── daily/             # 每日工作日誌（自動產生）
├── line-channel/      # Line MCP 伺服器程式碼
│   ├── server.ts      # 主程式
│   ├── config.json    # 設定檔（需填入 token）
│   └── .env.example   # Token 設定範本
└── line-bot/          # 舊版 Bot（保留參考用）
```

---

## 知識庫設定

將你的專業文件放入 `knowledge/` 資料夾，並更新 `knowledge/INDEX.md`。

支援格式：`.md`、`.txt`、`.pdf`

---

## 常見問題

**Q：訊息沒有送到 Line？**
確認 ngrok 是否在跑、Webhook URL 是否正確設定。

**Q：Bot 沒有回應？**
確認 Claude Code 是否已啟動（`claude` 指令），以及 access.json 中有沒有加入你的 Line ID。

**Q：如何新增可以使用的 Line 用戶？**
在 `~/.claude/channels/line/access.json` 的 `allowFrom` 陣列中加入對方的 Line User ID。
