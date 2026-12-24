/** 받침에 맞춰 조사를 붙인다: josa('종탑', '이', '가') → 「종탑이」. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  return word + particle(word, withFinal, withoutFinal)
}

/** 낫표로 싼 말에 조사를 붙인다: quoted('종탑', '이', '가') → 「종탑」이. */
export function quoted(word: string, withFinal: string, withoutFinal: string): string {
  return `「${word}」${particle(word, withFinal, withoutFinal)}`
}

function particle(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.trim()
  const code = last.charCodeAt(last.length - 1) - 0xac00
  const isHangul = code >= 0 && code < 11172
  if (!isHangul) return withoutFinal
  const final = code % 28
  // 「로」는 ㄹ 받침 뒤에서도 그대로다.
  if (withFinal === '으로' && final === 8) return withoutFinal
  return final ? withFinal : withoutFinal
}

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes * 10) / 10}분`
  const whole = Math.round(minutes)
  const rest = whole % 60
  return `${Math.floor(whole / 60)}시간${rest ? ` ${rest}분` : ''}`
}
