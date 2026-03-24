# Line Channel for Claude Code

## 設定步驟

### 1. 申請 Line Messaging API

1. 前往 [Line Developers Console](https://developers.line.biz/console/)
2. 建立新的 Provider → 新增 Messaging API channel
3. 取得：
   - **Channel Secret**（Basic Settings 頁籤）
   - **Channel Access Token**（Messaging API 頁籤 → Issue）

### 2. 填入憑證

```bash
mkdir -p ~/.claude/channels/line
chmod 700 ~/.claude/channels/line
cat > ~/.claude/channels/line/.env << 'EOF'
LINE_CHANNEL_ACCESS_TOKEN=你的Channel Access Token
LINE_CHANNEL_SECRET=你的Channel Secret
EOF
chmod 600 ~/.claude/channels/line/.env
```

### 3. 設定 Webhook URL（需要 HTTPS）

本機開發用 ngrok：

```bash
brew install ngrok
ngrok http 3000
```

複製 ngrok 給的 HTTPS URL，在 Line Developers Console → Messaging API → Webhook URL 填入：

```
https://<你的ngrok-id>.ngrok-free.app/webhook
```

勾選 **Use webhook** 並按 **Verify** 測試。

### 4. 加入授權名單

取得你的 Line User ID（可透過 [Line API playground](https://developers.line.biz/console/) 或 webhook 收到的事件查看），然後：

```bash
# 編輯 access.json
cat > ~/.claude/channels/line/access.json << 'EOF'
{
  "allowFrom": ["U你的LineUserID"]
}
EOF
```

### 5. 啟動 Claude Code

```bash
cd ~/claudecode
claude --channels
```

## 工具說明

| 工具 | 說明 |
|------|------|
| `reply` | 傳送訊息給 Line 使用者 |
| `download_attachment` | 下載附件（圖片、影片等） |

## 訊息類型支援

| 類型 | 支援 |
|------|------|
| 文字 | ✅ |
| 圖片 | ✅（自動下載） |
| 貼圖 | ✅（轉為文字描述） |
| 音訊/影片/檔案 | ✅（通知 Claude，可用 download_attachment 下載） |
