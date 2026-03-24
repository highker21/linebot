# chat/ — 對話記錄資料夾

儲存所有非管理員使用者的 Line 對話記錄。

## 目錄結構

```
chat/
├── README.md
└── {LINE_USER_ID}/          ← 每個使用者一個子資料夾
    ├── profile.md           ← 使用者基本資料（若已知）
    └── YYYY-MM-DD.md        ← 當日對話記錄
```

## 記錄格式（YYYY-MM-DD.md）

```markdown
# 對話記錄 — YYYY-MM-DD

## HH:MM 使用者
[訊息內容]

## HH:MM 助理
[回覆內容]
```

## 說明
- 管理員（老闆）的對話記錄存放於 `daily/`，不在此處
- 每次對話結束後自動更新當日記錄檔
