import { expect, it } from 'vitest'
import { changeShape, showDay, addShape, keepShape } from '../../src/shared/shapes'
import { blankPlan } from '../../src/shared/blank'
import { addPiece, addUnit } from '../../src/shared/edit'
import { planBrief } from '../../src/shared/brief'
import { digest } from '../../src/shared/ideaDigest'
import { ideaPrompt } from '../../src/shared/ideaPrompt'
import { GENRES, planSchema, type Plan } from '../../src/shared/plan'

const outputs = (plan: Plan) => [planBrief(plan), digest(plan).text]

it('지역 설명과 겹쳐도 할 일과 이야기를 순서대로 모두 적고, 서랍과 쓰지 않는 모양은 빼 둔다', () => {
  const regions = { x: 0, y: 0, todos: [
    { id: 'a', text: '밧줄 줍기' }, { id: 'b', text: '  ' }, { id: 'c', text: '뗏목 묶기' },
    { id: 'd', kind: 'story', text: '오리가 올라탄다' }
  ] }
  const plan = planSchema.parse({ format: 1, id: 'duck', level: { shapes: ['stages', 'regions'], units: [
    { id: 'boat', name: '나루', line: '밧줄 줍기', byShape: { regions } },
    { id: 'off', out: true, byShape: { regions } }, { id: 'end', name: '건너편' }
  ] } })
  const before = structuredClone(plan)
  const prompt = ideaPrompt(plan, { do: 'add', kind: 'unit', after: 'boat', shape: 'regions' })
  for (const text of [...outputs(plan), prompt.text]) {
    expect(text).toMatch(/나루[^]*밧줄 줍기[^]*할 일: 밧줄 줍기[^]*할 일: 뗏목 묶기[^]*이야기: 오리가 올라탄다[^]*건너편/)
    expect(text.match(/할 일: /g)).toHaveLength(2)
    expect(text.match(/오리가 올라탄다/g)).toHaveLength(1)
  }
  expect(plan).toEqual(before)
  plan.level.shapes = ['stages']
  for (const text of outputs(plan)) expect(text).not.toContain('뗏목 묶기')
})

it('하루와 계절이 첫째 모양이면 두 문서의 시작을 계절순 본문에 맞추고 저장한 시작 방은 보존한다', () => {
  const plan = planSchema.parse({ format: 1, id: 'market', level: {
    shapes: ['days', 'rooms'], start: 'market-day', seasons: [{ id: 'spring', name: '봄' }, { id: 'autumn', name: '가을' }],
    units: [
      { id: 'market-day', name: '모래장', byShape: { days: { season: 'autumn' } } },
      { id: 'kiln', name: '가마 교체', byShape: { days: { season: 'spring' } } }
    ]
  } })
  const [brief, ai] = outputs(plan)
  expect(brief).toMatch(/시작: 가마 교체[^]*### 1\. 가마 교체/)
  expect(ai).toMatch(/시작: (\[\d+\])[^]*\1 1째 가마 교체/)
  expect(plan.level.start).toBe('market-day')

  plan.level.shapes = ['rooms', 'days']
  plan.level.units.reverse()
  expect(planBrief(plan)).toContain('시작: 모래장')
  expect(digest(plan).text).toMatch(/시작: (\[\d+\])[^]*\1 1째 모래장/)
  plan.level.shapes = ['fork', 'days']
  for (const text of outputs(plan)) expect(text).not.toContain('시작:')
  plan.level.shapes = ['days']
  for (const unit of plan.level.units) unit.out = true
  for (const text of outputs(plan)) expect(text).not.toContain('시작:')
})

it('시작 자금은 하루와 계절을 쓸 때만 한 번 적고, 매출에 더하지 않는다', () => {
  const plan = planSchema.parse({ format: 1, id: 'photo', level: {
    shapes: ['days'], seasons: [{ id: 'first', name: '개장 준비' }],
    units: [{ id: 'repair', name: '암실 수리', byShape: { days: { season: 'first', spend: 360 } } }]
  } })
  expect(plan.level).not.toHaveProperty('startingMoney')
  const before = outputs(plan)
  plan.level.startingMoney = 0
  expect(outputs(plan)).toEqual(before)
  plan.level.startingMoney = 500
  for (const text of outputs(planSchema.parse(plan))) {
    expect(text.match(/시작 자금: 500/g)).toHaveLength(1)
    expect(text).toContain('번 돈 0, 쓴 돈 360')
  }
  plan.level.shapes = ['time', 'days']
  for (const text of outputs(plan)) expect(text).toContain('시작 자금: 500')
  plan.level.shapes = ['time']
  for (const text of outputs(plan)) expect(text).not.toContain('시작 자금')
})

it('철과 하루, 시간 구간의 선택 횟수는 두 모양에서 모두 읽는다', () => {
  const plan = planSchema.parse({ format: 1, id: 'rain', level: {
    shapes: ['days', 'time'], seasons: [{ id: 'wet', name: '장마철' }, { id: 'dry', name: '건기' }],
    day: [{ id: 'dawn', name: '새벽', line: '물통 비우기' }],
    units: [{ id: 'pier', name: '부두', byShape: { time: { picks: 3 }, days: { season: 'wet', income: 45, spend: 16, sky: '소나기' } } }]
  } })
  for (const text of outputs(plan)) {
    for (const word of ['부두', '계절: 장마철', '건기', '소나기', '번 돈 45', '쓴 돈 16', '새벽', '물통 비우기', '도구 고르기 3회']) expect(text).toContain(word)
  }
  plan.level.shapes = ['time']
  for (const text of outputs(plan)) {
    expect(text).not.toMatch(/장마철|소나기/)
    expect(text).toContain('물통 비우기') // 문서에서 하루는 모양과 관계없이 계속 편집한다.
  }
})

it('이름 전에 적은 칸, 의도와 검증, 장면의 대사와 복선, 조작과 작업량을 남긴다', () => {
  const plan = planSchema.parse({ format: 1, id: 'drift',
    intro: { unknown: '다시 탈까', test: '둘이 타기', tested: '한 명이 밀림', totalMinutes: 128,
      loops: [{ id: 'row', gain: '마른 장작', why: '불을 피우려고' }], similar: [{ id: 'sim', same: '물살', different: '돌아가는 길' }] },
    story: { seeds: [{ id: 'twig', text: '나뭇가지' }, { id: 'solo', text: '빈 배' }],
      scenes: [{ id: 'arrival', title: '도착', words: 310, plants: ['twig'], needs: ['twig'] }] },
    rules: { systems: [{ id: 'wood', line: '장작 소모' }], steps: [{ id: 'fire', at: '셋째 날' }] },
    look: { view: 'angled', width: 640, height: 360, actions: [{ id: 'jump', name: '건너기', pad: 'LT', key: 'Space', ability: true }],
      hud: [{ id: 'map', shape: 'map', line: '급류 주의', x: 25, y: 40 }] },
    make: { daysPerWeek: 3, due: '2027-04-07', amounts: [{ id: 'rope', name: '밧줄', count: 4, daysEach: 2, done: 1 }],
      work: [{ id: 'w1', name: '뗏목 그리기', clash: true }, { id: 'w2', name: '바다', when: 'next' }, { id: 'w3', name: '잠수', when: 'never' }] }
  })
  for (const text of outputs(plan)) {
    for (const word of ['다시 탈까', '둘이 타기', '한 명이 밀림', '2시간 8분', '마른 장작', '불을 피우려고', '물살', '돌아가는 길',
      '310자', '빈 배', '여기서 까는 복선', '먼저 알아야 하는 것', '장작 소모', '셋째 날', '쿼터뷰', '640×360', 'Space', '패드 LT', '플레이 중 얻는 능력',
      '미니맵', '급류 주의', '25%', '40%', '주 3일', '2027-04-07', '밧줄', '4개', '2일', '완료 1개', '뗏목 그리기', '기획 원칙과 충돌', '바다', '잠수']) expect(text).toContain(word)
  }
})

it('목록의 빈 칸까지 기준을 적고, 적의 대처법과 요구 행동, 출발과 문 조건을 구분한다', () => {
  const plan = planSchema.parse({ format: 1, id: 'key',
    look: { actions: [{ id: 'avoid', name: '구르기' }] },
    sets: [{ id: 'crabs', role: 'foe', name: '게', axes: [{ id: 'size', name: '크기', options: [{ id: 'big', name: '큰 것' }, { id: 'small', name: '작은 것' }] }],
      items: [{ id: 'red', name: '홍게', tests: 'avoid', lose: '집게 피하기', at: { size: 'big' } }] }],
    level: { shapes: ['rooms'], start: 'two', units: [{ id: 'one', name: '모래밭' }, { id: 'two', name: '바위' }],
      doors: [{ id: 'door', a: 'two', b: 'one', opens: 'switch' }] }
  })
  for (const text of outputs(plan)) {
    for (const word of ['크기 큰 것', '작은 것', '대처법: 집게 피하기', '요구하는 행동', '시작:', '스위치 필요']) expect(text).toContain(word)
  }
})

it('둘째 모양의 갈래와 각 연결의 뜻은 양쪽에, 직접 그린 발판 수와 바꾼 색은 기획서에만 적는다', () => {
  const plan = planSchema.parse({ format: 1, id: 'cave',
    intro: { loops: [{ id: 'echo', tag: '두 박자마다', gain: '메아리' }] },
    story: { people: [{ id: 'bat', name: '박쥐', noArt: true, color: '#aa5544', picture: 'bat.png', conf: 'tried' }] },
    level: { shapes: ['free', 'fork'], units: [
      { id: 'east', name: '샛길', sketch: [[1, 4, 5, 3]], byShape: { free: { x: 72, y: 39 }, fork: { floor: 0, odds: 3 } } },
      { id: 'west', name: '큰길', byShape: { fork: { floor: 0, odds: 1 } } }
    ] },
    links: [{ id: 'beat', a: 'echo', b: 'bat', part: 'gain', note: '길을 찾는다' }],
    make: { amounts: [{ id: 'how', counts: 'units', name: '길', doneIds: ['west'] }] }
  })
  const [brief, ai] = outputs(plan)
  for (const text of [brief, ai]) {
    for (const word of ['75%, 25%', '두 박자마다', '얻는 것', '메아리', '길을 찾는다', '그림 없이 사용', '테스트 완료', '완료 1개 (큰길)']) expect(text).toContain(word)
    expect(text).not.toContain('bat.png')
  }
  expect(brief).not.toMatch(/지도 위치|1, 4, 5, 3|72, 39/)
  for (const word of ['발판 1개를 그려 둠', '#aa5544']) {
    expect(brief).toContain(word)
    expect(ai).not.toContain(word)
  }
})

it('빈 새 기획의 주기, 기본 키, 빈 목록의 기준, 자동으로 센 주인공과 처음 색은 싣지 않는다', () => {
  for (const genres of [[], ...GENRES.map((genre) => [genre])]) {
    const plan = blankPlan({ first: 'play', text: '', genres }, new Date())
    for (const text of outputs(plan)) {
      expect(text).not.toMatch(/반복되는 재미|반복 주기|규칙과 성장|버튼으로 하는 일|행동 미정|기준:|제작 분량|지도 위치|방 스케치|#[0-9a-f]{6}/i)
    }
  }
})

it('주기나 키, 기준, 개당 일수만 적어도 남기고 처음 색 중 바꾼 칸만 적는다', () => {
  const plan = blankPlan({ first: 'play', text: '', genres: ['adventure'] }, new Date())
  plan.intro.loops[0].tag = '세 박자'
  plan.intro.loops[1].why = '길이 달라져서'
  plan.look.actions[0].key = 'Space'
  plan.sets[0].axes[0].options[0].name = '해가 뜰 때'
  plan.make.amounts[2].daysEach = 7
  plan.look.colors[1] = '#111222'
  plan.look.palette[2] = '#333444'
  const [brief, ai] = outputs(plan)
  for (const text of [brief, ai]) {
    for (const word of ['세 박자', '길이 달라져서', 'Space', '해가 뜰 때', '아이템 0개, 하나에 7일']) expect(text).toContain(word)
    expect(text).not.toMatch(/며칠|소리 0개|장애물 0개/)
  }
  expect(brief.match(/#[0-9a-f]{6}/g)).toEqual(['#111222', '#333444'])
  expect(ai).not.toContain('#111222')
})

it('기본 발판과 조각의 처음 색은 빼고, 직접 고른 색과 주당 일수는 남긴다', () => {
  let plan = blankPlan({ first: 'play', text: '', genres: ['metroidvania'] }, new Date())
  plan.make.daysPerWeek = 2
  for (const text of outputs(plan)) expect(text).toContain('주 2일')
  plan = addUnit(plan, 'rooms', null, { name: '물가' }).plan
  plan = addPiece(plan, 'item', { name: '진주' }).plan
  plan = addPiece(plan, 'person', { name: '조개' }).plan
  plan = addPiece(plan, 'side', { name: '해변' }).plan
  expect(planBrief(plan)).not.toMatch(/지도 위치|방 스케치|#[0-9a-f]{6}/i)
  plan.story.people[0].color = '#aa2200'
  plan.world.sides[0].color = '#aa3300'
  plan.sets[0].items[0].color = '#aa4400'
  for (const color of ['#aa2200', '#aa3300', '#aa4400']) expect(planBrief(plan)).toContain(color)
})

it('배치표에는 게임에 보낼 네모만 남기고 시작 방과 문 수를 그림 밖에 적는다', () => {
  const plan = planSchema.parse({ format: 1, id: 'hill', level: {
    units: [
      { id: 'a', name: '탑 <위> & 아래', sketch: [[-4, 50.4, 20, 10], [200, 0, 5, 5], [95, 0, 3, 25], [50, 27, 1, 1]] },
      { id: 'b', name: '샘', byShape: { rooms: { x: 0, y: 0, blocks: [[0, 44, 96, 10], [29, 28, 26, 3]] } } },
      { id: 'c', out: true, sketch: [[0, 0, 5, 5]] }
    ], doors: [{ id: 'in', a: 'a', b: 'b' }, { id: 'out', a: 'a', b: 'c' }]
  } })
  const before = structuredClone(plan)
  const text = planBrief(plan)
  expect(text.match(/<details>/g)).toHaveLength(1)
  expect(text).toContain('<summary>탑 &lt;위&gt; &amp; 아래 · 시작 방 · 연결된 문 1개</summary>')
  expect(text).toContain('96×54')
  expect(text.match(/^\| \d+ .+$/gm)).toEqual(['| 1 | 0 | 50 | 16 | 4 |', '| 2 | 95 | 0 | 1 | 25 |', '| 3 | 50 | 27 | 1 | 1 |'])
  const rows = text.split('```\n')[1].trimEnd().split('\n')
  expect(rows.every((line) => /^[ -~]{48}$/.test(line))).toBe(true)
  expect(rows[0].at(-1)).toBe('|')
  expect(rows.join('')).toContain('#')
  expect(rows.at(-1)).toMatch(/^========/)
  expect(text.endsWith('</details>\n')).toBe(true)
  expect(plan).toEqual(before)
  plan.level.units[0].sketch = []
  expect(planBrief(plan)).not.toContain('배치표')
  expect(digest(plan).text).toBe(digest(before).text)
})

it('예전 방의 스케치를 읽고 빈 스케치를 따로 저장했으면 배치표도 뺀다', () => {
  const plan = planSchema.parse({ format: 1, id: 'bank', level: {
    units: [{ id: 'river', byShape: { rooms: { x: 0, y: 0, blocks: [[10, 2, 30, 5]] } } }]
  } })
  expect(planBrief(plan)).toContain('| 1 | 10 | 2 | 30 | 5 |')
  plan.level.units[0].sketch = []
  const empty = planBrief(plan)
  plan.level.units[0].byShape = {}
  expect(empty).toBe(planBrief(plan))
})

it('기획서와 AI 요약에 저장한 구간과 한 판 시간을 초까지 적는다', () => {
  const plan = planSchema.parse({ format: 1, id: 'track', intro: { sessionMinutes: 3.5, totalMinutes: 61.25 },
    level: { shapes: ['stages'], units: [
      { id: 'a', name: '터널', minutes: 0.75 }, { id: 'b', name: '다리', minutes: 1.25 }, { id: 'c', name: '평지', minutes: 1.5 }
    ] }
  })
  const before = JSON.stringify(plan)
  for (const text of outputs(plan)) {
    expect(text).toContain('1회 플레이 시간: 3분 30초')
    expect(text).toContain('총 플레이 시간: 1시간 1분 15초')
    expect(text).toMatch(/터널.*45초.*다리.*1분 15초.*평지.*1분 30초/s)
  }
  expect(JSON.stringify(plan)).toBe(before)
})

it('이어진 방으로 바꾸면 기본 낱말만 바뀌고 직접 쓴 이름과 시간은 남는다', () => {
  const start = blankPlan({ first: 'play', text: '', genres: ['adventure'] }, new Date())
  const { plan } = addUnit(start, 'regions', null, { name: '양말 줄', minutes: 0.83 })
  const rooms = changeShape(plan, 0, 'rooms')
  expect(rooms.words.unit).toBe('방')
  expect(rooms.make.amounts.find((row) => row.counts === 'units')?.name).toBe('방')
  expect(changeShape(rooms, 0, 'regions').words.unit).toBe('지역')
  const both = addShape(plan, 'rooms')
  expect(both.words.unit).toBe('지역')
  expect(keepShape(both, 'rooms').words.unit).toBe('방')
  expect(changeShape({ ...plan, words: { ...plan.words, unit: '마을' } }, 0, 'rooms').words.unit).toBe('마을')
  for (const output of outputs(rooms)) {
    expect(output).toContain('50초')
    expect(output).not.toContain('49.8초')
  }
  expect(rooms.level.units[0]).toMatchObject({ name: '양말 줄', minutes: 0.83 })
})

it('옛 기획에 남은 장르의 이름도 구조를 다시 바꾸면 맞춘다', () => {
  const start = blankPlan({ first: 'play', text: '', genres: ['adventure'] }, new Date())
  const old = { ...start, level: { ...start.level, shapes: ['rooms' as const] } }
  expect(old.words.unit).toBe('지역')
  const stages = changeShape(old, 0, 'stages')
  expect(stages.words.unit).toBe('스테이지')
  expect(stages.make.amounts.find((row) => row.counts === 'units')?.name).toBe('스테이지')
  expect(changeShape(addShape(old, 'fork'), 1, 'stages').words.unit).toBe('지역')
})

it('하루를 쓰지 않으면 비어 있는 시간대만 숨기고 입력한 글은 유지한다', () => {
  const start = blankPlan({ first: 'play', text: '', genres: ['management'] }, new Date())
  const rooms = changeShape(start, 0, 'rooms')
  expect(showDay(start)).toBe(true)
  expect(showDay(rooms)).toBe(false)
  expect(rooms.level.day).toEqual(start.level.day)
  for (const output of outputs(rooms)) expect(output).not.toContain('아침')
  rooms.level.day[0].line = '장터가 열린다'
  expect(showDay(rooms)).toBe(true)
  for (const output of outputs(rooms)) expect(output).toContain('장터가 열린다')
})
