import type { NewGameRequest, NewRoomsRequest } from './game'
import { VIEW_LABELS } from './genres'
import { goalItem, OPENS_LABELS } from './goal'
import { GOAL_TEXT_MAX } from './handoff'
import { josa } from './korean'
import { firstGains } from './level'
import type { GameView } from './match'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import type { Plan, Unit } from './plan'
import { OVERHEAD_SKETCH_USE } from './sketch'

// 제작으로 보내기 전에 보일 것. 보낼 요청에서 세므로 화면에 적힌 것과 진짜로 가는 것이 다르지 않다.

export interface SummaryRow { what: string; detail: string }
export interface HandoffSummary {
  /** 그대로 적용할 값. */
  apply: SummaryRow[]
  /** Workbench에서 사람이 고를 값. */
  choose: SummaryRow[]
  /** 게임에 자동으로 만들어지지 않는 것. */
  stay: SummaryRow[]
}

export function gameSummary(plan: Plan, { name, size, view, genre, heroHeight }: NewGameRequest): HandoffSummary {
  const rules = [...active(plan.rules.systems), ...active(plan.rules.steps)].flatMap((rule) => rule.name || [])
  return {
    apply: [
      { what: '게임 이름', detail: name },
      { what: '화면', detail: `${size[0]}×${size[1]}, ${VIEW_LABELS[view]}` }
    ],
    choose: [
      { what: '주인공 키', detail: `기획 ${heroHeight}px (화면 높이 ${size[1]}px의 ${plan.look.heroPercent}%). 한 칸 크기에 맞는 가장 가까운 키를 보고 고릅니다` },
      ...(genre ? [] : [{ what: '게임 장르', detail: 'Workbench에 있는 장르 가운데 고릅니다' }])
    ],
    stay: rules.length ? [{ what: `규칙과 성장 ${rules.length}개`, detail: `${named(rules)}. 게임에서 직접 구현해야 합니다` }] : []
  }
}

export function roomsSummary(plan: Plan, view: GameView, request: NewRoomsRequest): HandoffSummary {
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const sent = new Map(request.rooms.map((room) => [room.piece, room]))
  const units = plan.level.units.filter((unit) => sent.has(unit.id))
  const isMade = (unit: Unit): boolean => !!view.made.get(unit.id)?.room
  const [made, fresh] = [units.filter(isMade), units.filter((unit) => !isMade(unit))]
  const nameOf = (id: string): string => sent.get(id)?.name ?? ''
  const all: HandoffSummary = { apply: [], choose: [], stay: [] }

  if (fresh.length) all.apply.push({ what: `새로 만들 빈 방 ${fresh.length}개`, detail: named(fresh.map((unit) => nameOf(unit.id))) })
  if (made.length) all.apply.push({ what: `이미 만든 방 ${made.length}개`, detail: `${named(made.map((unit) => nameOf(unit.id)))}. 바뀐 기획만 비교하고, 그려 둔 방과 직접 고친 값은 그대로 둡니다` })
  const sketchUse = plan.look.view === 'side' ? '발판, 바닥, 장식으로 나눕니다' : OVERHEAD_SKETCH_USE
  for (const unit of units) addRoom(all, { ...unit, gains: gainsOf(unit) }, nameOf(unit.id), sent.get(unit.id), isMade(unit), pieces, sketchUse)

  const plain = request.doors.filter((door) => !door.need && !door.opens).length
  if (plain) all.apply.push({ what: `문 ${plain}개`, detail: '조건 없이 지나갑니다' })
  for (const { a, b, need, opens } of request.doors) {
    const what = `${nameOf(a)} → ${nameOf(b)} 문`
    if (opens) all.apply.push({ what, detail: [OPENS_LABELS[opens], need?.name].filter(Boolean).join(': ') })
    if (opens === 'key' || opens === 'switch') all.choose.push({ what, detail: `${opens === 'key' ? '열쇠' : '스위치'}를 놓을 자리를 정합니다` })
    if (need && !opens) all.stay.push({ what, detail: `${josa(need.name, '이', '가')} 있어야 지나가는 조건은 아직 지원하지 않습니다. 메모로만 보냅니다` })
  }
  const blank = fresh.filter((unit) => !sent.get(unit.id)?.sketch).map((unit) => nameOf(unit.id))
  if (blank.length) all.choose.push({ what: '방의 모양', detail: `${named(blank)}: 스케치가 없어 빈 방으로 시작합니다` })
  return all
}

function addRoom({ apply, choose, stay }: HandoffSummary, unit: Unit, name: string, sent: NewRoomsRequest['rooms'][number] | undefined, isMade: boolean, pieces: Map<string, PieceRef>, sketchUse: string): void {
  const names = (ids: string[], kinds: PieceRef['kind'][]): string[] => ids.flatMap((id) => { const ref = pieces.get(id); return ref && kinds.includes(ref.kind) ? [pieceName(ref)] : [] })
  const goal = sent?.goal
  if (goal) {
    apply.push({ what: `${name}의 목표`, detail: `${goal.name} ${goal.count}개 이상 모아서 도착하기` })
    if (!goal.asset) choose.push({ what: `${name}의 목표 아이템`, detail: `「${goal.name}」에 해당하는 게임 아이템을 연결합니다` })
    choose.push({ what: `${name}의 도착할 곳`, detail: `${goal.destination ? `${goal.destination}. ` : ''}방에서 범위를 드래그해 정합니다` })
    choose.push({ what: `${name}의 성공 연출`, detail: `${goal.action ? `${goal.action}. ` : ''}움직일 소품과 소리를 고릅니다` })
  }
  if (sent?.sketch) choose.push({ what: `${name}의 스케치`, detail: `도형 ${sent.sketch.blocks.length}개를 방에 겹쳐 보고 ${sketchUse}` })
  const toPlace = isMade ? [] : names([...unit.foes, ...unit.gains], ['foe', 'item'])
  if (toPlace.length) choose.push({ what: `${name}에 놓을 것`, detail: `${named(toPlace)}. 방에 직접 놓습니다` })

  if (unit.goal?.kind === 'note' && unit.goal.note) stay.push({ what: `${name}의 목표`, detail: `「${unit.goal.note}」. 글로 적은 목표는 자동으로 만들 수 없습니다` })
  if (unit.goal?.kind === 'collect' && !goalItem(unit.goal, pieces)) stay.push({ what: `${name}의 목표`, detail: '무엇을 모을지 아직 고르지 않아 보내지 않습니다' })
  const long = unit.goal?.kind === 'collect' && goal && [unit.goal.destination, unit.goal.action].some((text) => text.length > GOAL_TEXT_MAX)
  if (long) stay.push({ what: `${name}의 목표 설명`, detail: `${GOAL_TEXT_MAX}자가 넘는 부분은 보내지 않습니다` })
  const needs = names(unit.needs, ['item', 'action', 'step'])
  if (needs.length) stay.push({ what: `${name}에 꼭 필요한 것`, detail: `${named(needs)}. 방에 들어가는 조건으로는 만들어지지 않습니다` })
}

/** 많으면 앞의 다섯만 적는다. */
const named = (names: string[]): string => names.slice(0, 5).join(', ') + (names.length > 5 ? ` 외 ${names.length - 5}개` : '')
