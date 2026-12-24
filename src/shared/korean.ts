/** 받침에 맞춰 조사를 붙인다: josa('종탑', '이', '가') → 「종탑이」. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  return word + particle(word, withFinal, withoutFinal)
}

/** 낫표로 싼 말에 조사를 붙인다: quoted('종탑', '이', '가') → 「종탑」이. */
export function quoted(word: string, withFinal: string, withoutFinal: string): string {
  return `「${word}」${particle(word, withFinal, withoutFinal)}`
}

/** 숫자를 읽는 소리의 받침: 영, 일, 삼, 육, 칠, 팔. */
const DIGIT_FINALS: Record<string, 'ㄹ' | '다른 받침'> = { 0: '다른 받침', 1: 'ㄹ', 3: '다른 받침', 6: '다른 받침', 7: 'ㄹ', 8: 'ㄹ' }

function particle(word: string, withFinal: string, withoutFinal: string): string {
  const final = finalOf(word.trim().slice(-1))
  // 「로」는 ㄹ 받침 뒤에서도 그대로다.
  if (!final || (withFinal === '으로' && final === 'ㄹ')) return withoutFinal
  return withFinal
}

function finalOf(letter: string): 'ㄹ' | '다른 받침' | null {
  const code = letter.charCodeAt(0) - 0xac00
  const isHangul = code >= 0 && code < 11172
  if (!isHangul) return DIGIT_FINALS[letter] ?? null
  if (code % 28 === 0) return null
  return code % 28 === 8 ? 'ㄹ' : '다른 받침'
}

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes * 10) / 10}분`
  const whole = Math.round(minutes)
  const rest = whole % 60
  return `${Math.floor(whole / 60)}시간${rest ? ` ${rest}분` : ''}`
}
