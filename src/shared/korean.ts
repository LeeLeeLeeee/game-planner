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
  // 분을 더할 때 생긴 부동소수점 오차만 걷어 내고, 소수 초도 남긴다.
  const total = Math.round(minutes * 60_000_000)
  const hours = Math.floor(total / 3_600_000_000)
  const rest = Math.floor(total / 60_000_000) % 60
  const seconds = (total % 60_000_000) / 1_000_000
  return [hours && `${hours}시간`, rest && `${rest}분`, seconds && `${seconds}초`].filter(Boolean).join(' ') || '0초'
}
