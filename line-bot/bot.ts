#!/usr/bin/env bun
/**
 * Line Bot powered by Claude API
 * 獨立服務，不依賴 Claude Code channel 系統
 *
 * 設定檔：~/.claude/channels/line/.env
 *   LINE_CHANNEL_ACCESS_TOKEN=...
 *   LINE_CHANNEL_SECRET=...
 *   ANTHROPIC_API_KEY=...
 *   LINE_WEBHOOK_PORT=3000        (選填，預設 3000)
 *   LINE_BOT_MAX_HISTORY=20       (選填，每位使用者保留幾則對話，預設 20)
 */

import Anthropic from '@anthropic-ai/sdk'
import { createHmac } from 'crypto'
import { readFileSync, chmodSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

// ─── 設定載入 ────────────────────────────────────────────────────────────────

const ENV_FILE = join(homedir(), '.claude', 'channels', 'line', '.env')
try {
  chmodSync(ENV_FILE, 0o600)
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^(\w+)=(.*)$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
} catch {}

const LINE_TOKEN  = process.env.LINE_CHANNEL_ACCESS_TOKEN ?? ''
const LINE_SECRET = process.env.LINE_CHANNEL_SECRET ?? ''
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY ?? ''
const PORT = Number(process.env.LINE_WEBHOOK_PORT ?? '3000')
const MAX_HISTORY = Number(process.env.LINE_BOT_MAX_HISTORY ?? '20')

if (!LINE_TOKEN || !LINE_SECRET || !ANTHROPIC_KEY) {
  console.error('缺少必要設定，請在 ~/.claude/channels/line/.env 補上：')
  if (!LINE_TOKEN)    console.error('  LINE_CHANNEL_ACCESS_TOKEN=...')
  if (!LINE_SECRET)   console.error('  LINE_CHANNEL_SECRET=...')
  if (!ANTHROPIC_KEY) console.error('  ANTHROPIC_API_KEY=...')
  process.exit(1)
}

// ─── Claude 用戶端 ───────────────────────────────────────────────────────────

const claude = new Anthropic({ apiKey: ANTHROPIC_KEY })

// ─── 每位使用者獨立對話記憶 ─────────────────────────────────────────────────

type Message = { role: 'user' | 'assistant'; content: string }
const histories = new Map<string, Message[]>()

function getHistory(userId: string): Message[] {
  if (!histories.has(userId)) histories.set(userId, [])
  return histories.get(userId)!
}

function addMessage(userId: string, role: 'user' | 'assistant', content: string) {
  const hist = getHistory(userId)
  hist.push({ role, content })
  // 保留最近 N 則（成對）
  if (hist.length > MAX_HISTORY) hist.splice(0, hist.length - MAX_HISTORY)
}

// ─── 呼叫 Claude API ─────────────────────────────────────────────────────────

async function askClaude(userId: string, userText: string): Promise<string> {
  addMessage(userId, 'user', userText)
  const messages = getHistory(userId).map(m => ({ role: m.role, content: m.content }))

  try {
    const res = await claude.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: '你是一個友善的 AI 助理，請用繁體中文及台灣用語回覆。回覆簡潔清楚。',
      messages,
    })
    const reply = res.content[0].type === 'text' ? res.content[0].text : '（無法產生回覆）'
    addMessage(userId, 'assistant', reply)
    return reply
  } catch (err) {
    // 發生錯誤時，移除剛才加的 user 訊息，避免汙染歷史
    const hist = getHistory(userId)
    hist.pop()
    throw err
  }
}

// ─── Line API ────────────────────────────────────────────────────────────────

async function pushMessage(to: string, text: string): Promise<void> {
  // Line 單則訊息上限 5000 字，超過就切割
  const chunks: string[] = []
  let rest = text
  while (rest.length > 5000) {
    const cut = rest.lastIndexOf('\n', 5000) > 2000 ? rest.lastIndexOf('\n', 5000) : 5000
    chunks.push(rest.slice(0, cut))
    rest = rest.slice(cut).replace(/^\n+/, '')
  }
  if (rest) chunks.push(rest)

  // Line 每次最多 5 則
  for (let i = 0; i < chunks.length; i += 5) {
    const batch = chunks.slice(i, i + 5).map(t => ({ type: 'text', text: t }))
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${LINE_TOKEN}`,
      },
      body: JSON.stringify({ to, messages: batch }),
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`Line push 失敗 (${res.status}): ${err}`)
    }
  }
}

async function downloadLineContent(messageId: string): Promise<Buffer> {
  const res = await fetch(`https://api.line.me/v2/bot/message/${messageId}/content`, {
    headers: { Authorization: `Bearer ${LINE_TOKEN}` },
  })
  if (!res.ok) throw new Error(`下載失敗: ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

// ─── Webhook 驗證 ─────────────────────────────────────────────────────────────

function verifySignature(body: string, signature: string): boolean {
  const expected = createHmac('sha256', LINE_SECRET).update(body).digest('base64')
  return expected === signature
}

// ─── Line 事件處理 ────────────────────────────────────────────────────────────

type LineEvent = {
  type: string
  source: { type: string; userId?: string }
  timestamp: number
  message?: { type: string; id: string; text?: string }
}

async function handleEvent(event: LineEvent): Promise<void> {
  if (event.type !== 'message') return
  const userId = event.source.userId
  if (!userId || !event.message) return

  const msg = event.message
  let userText: string

  if (msg.type === 'text') {
    userText = msg.text ?? ''
  } else if (msg.type === 'image') {
    // 下載圖片並以 base64 傳給 Claude vision
    try {
      const buf = await downloadLineContent(msg.id)
      const b64 = buf.toString('base64')
      addMessage(userId, 'user', `[使用者傳送了一張圖片]`)
      const res = await claude.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: '你是一個友善的 AI 助理，請用繁體中文及台灣用語回覆。',
        messages: [
          ...getHistory(userId).slice(0, -1),  // 排除剛加的假訊息
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              { type: 'text', text: '請描述這張圖片' },
            ],
          },
        ],
      })
      const reply = res.content[0].type === 'text' ? res.content[0].text : '（無法分析圖片）'
      addMessage(userId, 'assistant', reply)
      await pushMessage(userId, reply)
    } catch (err) {
      console.error('圖片處理失敗:', err)
      await pushMessage(userId, '抱歉，圖片處理失敗，請稍後再試。')
    }
    return
  } else {
    // 其他類型（貼圖、音訊等）
    await pushMessage(userId, `收到了你的 ${msg.type} 訊息，目前只支援文字和圖片。`)
    return
  }

  if (!userText.trim()) return

  // 呼叫 Claude 並回覆
  try {
    console.log(`[${new Date().toISOString()}] ${userId}: ${userText.slice(0, 50)}`)
    const reply = await askClaude(userId, userText)
    await pushMessage(userId, reply)
    console.log(`[${new Date().toISOString()}] 回覆: ${reply.slice(0, 50)}`)
  } catch (err) {
    console.error('Claude API 錯誤:', err)
    await pushMessage(userId, '抱歉，系統暫時無法回應，請稍後再試。')
  }
}

// ─── HTTP Server ──────────────────────────────────────────────────────────────

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url)

    if (url.pathname === '/health') return new Response('ok')
    if (url.pathname !== '/webhook') return new Response('not found', { status: 404 })
    if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

    const body = await req.text()
    if (!verifySignature(body, req.headers.get('x-line-signature') ?? '')) {
      return new Response('unauthorized', { status: 401 })
    }

    const data = JSON.parse(body) as { events: LineEvent[] }
    // 立即回 200，非同步處理（Line 要求 1 秒內回應）
    for (const event of data.events ?? []) {
      void handleEvent(event).catch(err => console.error('事件處理錯誤:', err))
    }

    return new Response('ok')
  },
})

console.log(`✅ Line Bot 已啟動，監聽 http://localhost:${PORT}/webhook`)
console.log(`   使用模型：claude-sonnet-4-6`)
console.log(`   對話記憶：每人最多 ${MAX_HISTORY} 則`)
