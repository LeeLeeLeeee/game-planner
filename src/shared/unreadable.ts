import type { z } from 'zod'
import { josa } from './korean'

// 기획 파일을 못 읽는 까닭을 우리말로 적는다. 라이브러리의 영어 글은 화면에 내보내지 않는다.

type Issue = z.core.$ZodIssue

/** 틀린 칸이 여럿이면 첫 칸을 말하고 나머지는 수만 말한다. */
export function whyUnreadable(json: unknown, issues: Issue[]): string {
  const [first] = issues
  const more = issues.length > 1 ? ` 고칠 곳이 ${issues.length - 1}군데 더 있습니다.` : ''
  if (first.code === 'custom') return `${first.message}.${more}`
  const value = first.path.reduce<unknown>((at, key) => (isObject(at) ? at[key as string] : undefined), json)
  const now = value === undefined ? '지금은 비어 있습니다' : `지금은 ${shown(value)}입니다`
  return `「${first.path.join('.')}」 칸${ownerOf(json, first.path)}에는 ${josa(wanted(first), '이', '가')} 있어야 합니다. ${now}.${more}`
}

function wanted(issue: Issue): string {
  if (issue.code === 'invalid_value') return issue.values.length === 1 ? shown(issue.values[0]) : `${issue.values.map(shown).join(', ')} 중 하나`
  if (issue.code === 'invalid_format') return issue.format === 'date' ? '「2027-06-30」처럼 적은 날짜' : '정해진 형식의 텍스트'
  if (issue.code === 'too_small') return limited(issue.origin, Number(issue.minimum), issue.inclusive === false ? '보다 큰' : '이상')
  if (issue.code === 'too_big') return limited(issue.origin, Number(issue.maximum), issue.inclusive === false ? '보다 작은' : '이하')
  if (issue.code === 'invalid_type') return TYPES[issue.expected] ?? '형식이 다른 값'
  return '다른 값'
}

function limited(origin: string, limit: number, how: string): string {
  if (origin === 'string') return limit === 1 ? '한 글자 이상의 텍스트' : `${limit}글자 ${how}의 텍스트`
  if (origin === 'array') return `${limit}개 ${how}의 목록`
  return how.startsWith('보다') ? `${limit}${how} 숫자` : `${limit} ${how}의 숫자`
}

const TYPES: Record<string, string> = {
  string: '텍스트', number: '숫자', int: '정수', boolean: 'true나 false', array: '[ ]로 묶은 목록', tuple: '[ ]로 묶은 목록', object: '{ }로 묶은 값', record: '{ }로 묶은 값'
}

/** 틀린 칸이 든 조각의 이름. 순서 번호만으로는 어느 것인지 찾기 어렵다. */
function ownerOf(json: unknown, path: PropertyKey[]): string {
  let at = json
  let name = ''
  for (const key of path) {
    if (!isObject(at)) break
    at = at[key as string]
    if (typeof key !== 'number' || !isObject(at)) continue
    const label = [at.name, at.title, at.text, at.act, at.id].find((value) => typeof value === 'string' && value)
    if (typeof label === 'string') name = `(「${label}」)`
  }
  return name
}

function shown(value: unknown): string {
  if (typeof value === 'string') return value ? `"${value.length > 30 ? `${value.slice(0, 30)}…` : value}"` : '빈 텍스트'
  if (value === null) return '빈 값'
  if (Array.isArray(value)) return `${value.length}개짜리 목록`
  if (isObject(value)) return '{ }로 묶은 값'
  return String(value)
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** JSON.parse가 던진 오류를 우리말로 옮긴다. */
export function whyBrokenJson(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const line = /line (\d+)/.exec(message)?.[1]
  const letter = /^Unexpected token '(.+?)'/.exec(message)?.[1]
  if (message.startsWith('Unexpected end')) return '파일이 비었거나 끝이 잘렸습니다.'
  if (line) return `JSON 문법이 틀렸습니다. ${line}번째 줄 근처의 쉼표, 따옴표, 괄호를 확인해 주세요.`
  if (letter) return `JSON 문법이 틀렸습니다. 있으면 안 되는 글자 「${letter}」 근처를 확인해 주세요.`
  return 'JSON 문법이 틀렸습니다.'
}
