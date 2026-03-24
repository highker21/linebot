#!/usr/bin/env bun
/**
 * 獨立 webhook server（只用於測試/Line webhook 驗證）
 * 不需要 Claude Code 也能跑，僅回應 Line webhook 請求並印出收到的訊息
 * 正式使用請透過 claude --channels 啟動完整的 server.ts
 */

import { createHmac } from 'crypto'
import { readFileSync, chmodSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const STATE_DIR = join(homedir(), '.claude', 'channels', 'line')
const ENV_FILE = join(STATE_DIR, '.env')
const PORT = Number(process.env.LINE_WEBHOOK_PORT ?? '3000')

// Load .env
try {
  chmodSync(ENV_FILE, 0o600)
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^(\w+)=(.*)$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
} catch {}

const CHANNEL_SECRET = process.env.LINE_CHANNEL_SECRET ?? ''

function verify(body: string, sig: string): boolean {
  const expected = createHmac('sha256', CHANNEL_SECRET).update(body).digest('base64')
  return expected === sig
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/health') return new Response('ok')
    if (url.pathname !== '/webhook') return new Response('not found', { status: 404 })
    if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

    const body = await req.text()
    const sig = req.headers.get('x-line-signature') ?? ''
    if (!verify(body, sig)) {
      console.log('[webhook] 簽名驗證失敗 — 請確認 Channel Secret 正確')
      return new Response('unauthorized', { status: 401 })
    }
    console.log('[webhook] 收到訊息:', body)
    return new Response('ok')
  },
})

console.log(`Line webhook server 已啟動：http://localhost:${PORT}/webhook`)
console.log('等待 Line 傳入訊息...')
