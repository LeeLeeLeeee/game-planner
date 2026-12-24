#!/usr/bin/env node
// 시험용 가짜 claude. 진짜 AI는 시험에서 부르지 않는다. 물어본 칸에 맞는 답을 지어 진짜와 같은 모양으로 낸다.
//
// FAKE_CLAUDE_DIR의 next.json이 다음 답을 정한다(없으면 ok). 시험이 도는 중에 바꿔도 된다. { "mode": …, "delayMs": … }
//   ok: 후보 셋. 부를 때마다 이름이 다르다    few: 셋 가운데 둘이 겹쳐 하나만 남는다    empty: 쓸 후보가 없다
//   login, limit, network, other: 진짜 claude의 실패    weird: 답이 JSON이 아니다
// 받은 글과 인자는 call-1.json, call-2.json…에 남는다.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.env.FAKE_CLAUDE_DIR
if (!dir) throw new Error('FAKE_CLAUDE_DIR가 없습니다')
mkdirSync(dir, { recursive: true })
const args = process.argv.slice(2)
const text = readFileSync(0, 'utf8')
const call = readdirSync(dir).filter((name) => name.startsWith('call-')).length + 1
writeFileSync(join(dir, `call-${call}.json`), JSON.stringify({ text, args, cwd: process.cwd(), env: Object.keys(process.env) }, null, 1))

const nextFile = join(dir, 'next.json')
const { mode = 'ok', delayMs = 0 } = existsSync(nextFile) ? JSON.parse(readFileSync(nextFile, 'utf8')) : {}
await new Promise((resolve) => setTimeout(resolve, delayMs))

const ERRORS = {
  login: { api_error: 'no_credential', api_error_status: null, result: 'Not logged in · Please run /login' },
  limit: { api_error: null, api_error_status: 429, result: "You've hit your limit · resets 3pm" },
  network: { api_error: 'connection_failed', api_error_status: null, result: 'API Error: Connection refused (ECONNREFUSED)' },
  other: { api_error: null, api_error_status: 529, result: 'API Error: Overloaded' }
}

const { properties } = JSON.parse(args[args.indexOf('--json-schema') + 1]).properties.candidates.items
const OWN = ['basis', 'uses', 'cost']
function candidate(i) {
  const n = mode === 'few' ? `${call}-1` : `${call}-${i + 1}`
  const parts = Object.entries(properties).filter(([key]) => !OWN.includes(key)).map(([key, one]) =>
    [key, one.enum ? one.enum[i % one.enum.length] : mode === 'empty' ? '' : `가짜 ${key} ${n}`])
  // 1번은 진짜 있는 조각, 9999번은 없는 조각이다.
  return { ...Object.fromEntries(parts), basis: `「가짜 기댄 것」 ${n}`, uses: [1, 9999], cost: `가짜 포기 ${n}` }
}

if (mode === 'weird') process.stdout.write('이것은 JSON이 아니다')
else if (ERRORS[mode]) process.stdout.write(JSON.stringify({ type: 'result', is_error: true, ...ERRORS[mode] }))
else process.stdout.write(JSON.stringify({ type: 'result', is_error: false, structured_output: { candidates: [0, 1, 2].map(candidate) } }))
process.exitCode = ERRORS[mode] ? 1 : 0
