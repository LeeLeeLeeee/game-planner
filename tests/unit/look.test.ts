import { describe, expect, it } from 'vitest'
import { enlarged, heroPercentOf, heroPixels, hudRows, keyClashes, offScreen, placedActions, putOnScreen, shapeOf, snapSpot, spotOf, stepSize, tempoAt, tempoPlace, tempoRows } from '../../src/shared/look'
import { active, updatePiece } from '../../src/shared/pieces'
import { blankPlan } from '../../src/shared/blank'
import { findings } from '../../src/shared/checks'
import { planBrief } from '../../src/shared/brief'
import { addPiece, addUnit, takeOut } from '../../src/shared/edit'
import { digest } from '../../src/shared/ideaDigest'
import { example, EXAMPLES } from './examples'

describe('화면 크기', () => {
  it('같은 모양 안에서 한 단계씩 바뀌고, 끝에서는 멈춘다', () => {
    expect(stepSize({ width: 640, height: 360 }, 1)).toEqual({ width: 960, height: 540 })
    expect(stepSize({ width: 320, height: 180 }, -3)).toEqual({ width: 320, height: 180 })
    expect(shapeOf({ width: 360, height: 640 }).id).toBe('tall')
    expect(stepSize({ width: 640, height: 480 }, -1)).toEqual({ width: 512, height: 384 })
  })
  it('정수로 안 커지는 크기를 가려낸다', () => {
    expect(enlarged({ width: 480, height: 270 })).toMatchObject({ times: 4, isEven: true })
    expect(enlarged({ width: 400, height: 300 })).toMatchObject({ times: 3.6, isEven: false })
    expect(enlarged({ width: 360, height: 640 })).toMatchObject({ times: 3, isEven: true, on: '휴대폰' })
  })
  it('주인공 키는 점의 수로 바꿨다 되돌려도 같다', () => {
    for (const height of [180, 270, 540]) for (const pixels of [16, 33, 80]) expect(heroPixels(height, heroPercentOf(height, pixels))).toBe(pixels)
  })
})

describe('옛 기획', () => {
  it('새 칸이 없으면 기획 글에 새 줄이 생기지 않는다', () => {
    for (const id of EXAMPLES) {
      const plan = example(id)
      expect(plan.look.hud).toEqual([])
      expect(plan.look.actions.every((action) => action.pad === null)).toBe(true)
      expect(planBrief(plan)).not.toMatch(/HUD|패드/)
    }
  })
})

describe('조작', () => {
  it('손으로 적은 키 이름도 그림의 자리를 찾는다', () => {
    expect(spotOf('key', 'space')).toBe('Space')
    expect(spotOf('key', '왼쪽 클릭')).toBe('마우스 왼쪽')
    expect(spotOf('key', 'F13')).toBeNull()
    expect(spotOf('pad', 'a')).toBe('A')
  })
  it('보기 기획의 키는 모두 그림에 있고 겹치지 않는다', () => {
    for (const id of EXAMPLES) {
      expect(placedActions(example(id), 'key').elsewhere).toEqual([])
      expect(keyClashes(example(id), 'key')).toEqual([])
    }
  })
  it('같은 키 둘과, 묶음 속의 키를 겹친 것으로 본다', () => {
    const plan = example('lantern')
    expect(keyClashes(updatePiece(plan, 'action', 'roll', { key: 'z' }), 'key')).toMatchObject([{ spot: 'Z', actions: [{ id: 'cut' }, { id: 'roll' }] }])
    const wasd = updatePiece(updatePiece(plan, 'action', 'run', { key: 'WASD' }), 'action', 'roll', { key: 'A' })
    expect(keyClashes(wasd, 'key')).toMatchObject([{ spot: 'WASD' }])
    expect(keyClashes(wasd, 'pad')).toEqual([])
  })
  it('그림에 없는 버튼도 기기마다 한 번씩 알리고 기획서에는 적은 표기를 남긴다', () => {
    const plan = blankPlan({ first: 'play', text: '산호 숲에서 잠수한다', genres: ['adventure'] }, new Date())
    const [first] = plan.look.actions
    plan.look.actions = [
      { ...first, name: '부표 띄우기', key: '마우스 4', pad: 'R3' },
      { ...first, id: 'dive', name: '잠수', key: '마우스4', pad: 'r3' },
      { ...first, id: 'light', name: '조명 켜기', key: '마우스  4', pad: 'Y' }
    ]
    const saved = structuredClone(plan)
    expect(keyClashes(plan, 'key')).toMatchObject([{ spot: '마우스 4', actions: [{ id: first.id }, { id: 'dive' }, { id: 'light' }] }])
    expect(keyClashes(plan, 'pad')).toMatchObject([{ spot: 'R3', actions: [{ id: first.id }, { id: 'dive' }] }])
    const reviews = findings(plan, new Date())
    expect(reviews).toMatchObject([
      { screen: 'look', piece: first.id, severe: false, what: expect.stringContaining('마우스 4') },
      { screen: 'look', piece: first.id, severe: false, what: expect.stringContaining('패드 R3') }
    ])
    const brief = planBrief(plan)
    expect(brief).toContain('잠수 (마우스4, 패드 r3)')
    for (const review of reviews) expect(brief).toContain(review.what)
    expect(plan).toEqual(saved)
    const fixed = updatePiece(plan, 'action', 'dive', { key: 'E', pad: 'Y 길게' })
    expect(findings(fixed, new Date())).toHaveLength(1)
    const cleared = takeOut(fixed, 'light')
    expect(findings(cleared, new Date())).toEqual([])
    expect(planBrief(cleared)).not.toContain('버튼 중복')
  })
  it('그림의 묶음과 별칭은 검토에 넣되, 기기가 다르거나 빈 버튼이면 섞지 않는다', () => {
    const plan = blankPlan({ first: 'play', text: '헤엄친다', genres: ['adventure'] }, new Date())
    const [first] = plan.look.actions
    plan.look.actions = [
      { ...first, name: '헤엄치기', key: 'WASD', pad: 'X' },
      { ...first, id: 'dive', name: '잠수', key: 'D', pad: '  ' },
      { ...first, id: 'float', name: '떠오르기', key: 'X', pad: ' ' }
    ]
    expect(findings(plan, new Date()).map((one) => one.what)).toEqual([expect.stringContaining('WASD')])
    const same = updatePiece(updatePiece(plan, 'action', first.id, { key: '스페이스바' }), 'action', 'dive', { key: 'Space' })
    expect(findings(same, new Date()).map((one) => one.what)).toEqual([expect.stringContaining('Space')])
    expect(planBrief(same)).toContain('버튼 중복')
  })
})

describe('화면에 늘 보이는 것', () => {
  it('규칙을 놓으면 이름을 가져와 잇고, 놓을 것에서 빠진다', () => {
    const plan = example('hunt')
    const [rule] = offScreen(plan)
    const { plan: next, id } = putOnScreen(plan, rule.piece.id, 98, 3)
    expect(active(next.look.hud)).toMatchObject([{ id, x: 100, y: 0 }])
    expect(offScreen(next).map((ref) => ref.piece.id)).not.toContain(rule.piece.id)
    expect(snapSpot(30, 47)).toEqual({ x: 30, y: 50 })
  })
  it('같은 구석이면 줄을 나눈다', () => {
    const plan = example('hunt')
    const rules = offScreen(plan)
    const both = putOnScreen(putOnScreen(plan, rules[0].piece.id, 0, 0).plan, rules[1].piece.id, 0, 0).plan
    const list = [...both.look.hud, { ...both.look.hud[0], id: 'third' }]
    const heights = [24, 34, 24]
    expect([...hudRows(list, heights).values()]).toEqual([0, 30, 70])
    expect([...hudRows(list.map((one) => ({ ...one, y: 100 })), heights).values()]).toEqual([0, -30, -70])
    expect([...hudRows(list.map((one) => ({ ...one, y: 50 })), heights).values()]).toEqual([0, 35, 70])
  })
})

describe('음악의 빠르기', () => {
  it('자리와 빠르기를 오가고, 가까우면 줄을 나눈다', () => {
    for (const tempo of [30, 32, 40, 97, 180, 200, 240]) expect(tempoAt(tempoPlace(tempo))).toBe(tempo)
    const rows = tempoRows([{ id: 'a', tempo: 60 }, { id: 'b', tempo: 66 }, { id: 'c', tempo: 170 }], 0.2)
    expect([rows.get('a'), rows.get('b'), rows.get('c')]).toEqual([0, 1, 0])
  })
})

describe('기획서와 AI 요약의 음악', () => {
  const musicOf = (text: string) => text.split('## 음악\n')[1]?.split('\n## ')[0] ?? ''
  const fresh = () => blankPlan({ first: 'play', text: '종을 울려 길을 연다', genres: ['sidescroller'] }, new Date())

  it('곡의 구간만 맞바꿔도 두 글에서 각각 구간과 곡, 빠르기, 설명이 함께 나온다', () => {
    const hill = addUnit(fresh(), 'stages', null, { name: '종탑 언덕' })
    const gate = addUnit(hill.plan, 'stages', hill.id, { name: '성문 앞' })
    const slow = addPiece(gate.plan, 'music', { unit: hill.id, name: '새벽 종', tempo: 48, line: '멀리서 한 번 울린다', conf: 'tried' })
    const fast = addPiece(slow.plan, 'music', { unit: gate.id, name: '기마대', tempo: 176, line: '말발굽이 빨라진다' })
    const swapped = updatePiece(updatePiece(fast.plan, 'music', slow.id, { unit: gate.id }), 'music', fast.id, { unit: hill.id })
    for (const [plan, a, b] of [[fast.plan, '종탑 언덕', '성문 앞'], [swapped, '성문 앞', '종탑 언덕']] as const) {
      for (const text of [planBrief(plan), digest(plan).text]) {
        const music = musicOf(text)
        expect(music).toContain(a + ' · 새벽 종 · 48 BPM · 멀리서 한 번 울린다')
        expect(music).toContain(b + ' · 기마대 · 176 BPM · 말발굽이 빨라진다')
        expect(music).not.toContain(hill.id)
      }
    }
  })

  it('서랍에 넣은 구간은 빼고 아직 구간을 정하지 않은 곡도 남긴다', () => {
    const unit = addUnit(fresh(), 'stages', null, { name: '빈 터' })
    const song = addPiece(unit.plan, 'music', { unit: unit.id, name: '뒷걸음', tempo: 72 })
    const other = addPiece(takeOut(song.plan, unit.id), 'music', { name: '불씨', tempo: 90 })
    for (const text of [planBrief(other.plan), digest(other.plan).text]) {
      const music = musicOf(text)
      expect(music).toContain('뒷걸음 · 72 BPM')
      expect(music).toContain('불씨 · 90 BPM')
      expect(music).not.toContain('빈 터')
    }
    const empty = takeOut(takeOut(other.plan, song.id), other.id)
    expect(planBrief(empty)).not.toContain('## 음악')
    expect(digest(empty).text).not.toContain('## 음악')
  })
})
