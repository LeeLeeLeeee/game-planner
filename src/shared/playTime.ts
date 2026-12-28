/** minutesText와 같이 초로 반올림해 견준다. 0.83분과 「50초」는 같은 시간이다. */
export const playSeconds = (minutes: number, seconds = 0): number => Math.round(minutes * 60 + seconds)

/** 한 판의 처음부터 센 시간. 해금 칸은 시점 하나만, 승리 조건은 문장 속 시점도 읽는다. */
export function playTimes(text: string, field: 'win' | 'step') {
  const times: { seconds: number; survival: boolean }[] = []
  const pattern = /(?<![\d.])(?:(\d+):([0-5]\d)|(\d+(?:\.\d+)?)\s*분(?:\s*(\d+(?:\.\d+)?)\s*초)?|(\d+(?:\.\d+)?)\s*초)/g
  for (const match of text.matchAll(pattern)) {
    const [written, clock, rest, minutes, seconds, alone] = match
    const before = text.slice(0, match.index).trimEnd()
    const after = text.slice(match.index + written.length).trimStart()
    if (field === 'step' && (before || after)) continue
    if (seconds && (minutes.includes('.') || Number(seconds) >= 60)) continue

    // 범위, 남은 시간, 게임 안의 시계와 잘못 쓴 시각의 일부는 건너뛴다.
    if (/[\d.~～–—-]$|\d:$|(?:부터|에서|매|\d\s*시간)$/.test(before) || /^\.\d/.test(after)) continue
    if (/(?:남은|잔여|종료까지|주기|간격|지속|길이|오전|오후|매일)\s*(?:시간|시각)?[은는이가]?\s*[:=]?$/.test(before)) continue
    if (/(?:하루|게임\s*(?:내|안|속|시간|시각))[^,.!?]*$/.test(before)) continue

    // 일반적인 지속 시간은 빼고, 한 판을 버티는 조건만 길이까지 대조한다.
    const survival = /^(?:(?:을|를|간|동안|까지)\s*)?(?:버티|버틴|생존|살아남)/.test(after)
    if (!survival && !/^(?:$|[.,!?)。]|에(?!서)|째|시점|경과|도달|승리)/.test(after)) continue
    const value = playSeconds(Number(clock ?? minutes ?? 0), Number(rest ?? seconds ?? alone ?? 0))
    if (Number.isFinite(value)) times.push({ seconds: value, survival })
  }
  return times
}
