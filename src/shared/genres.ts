import type { Area, Confidence, FirstIdea, Genre, Plan, SceneKind, Shape, SystemKind, TensionWords, View } from './plan'

// 장르가 바꾸는 것: 레벨의 모양, 부르는 이름, 먼저 정할 물음, 접어 둘 영역. 나머지 틀은 모든 장르가 함께 쓴다.

export interface GenreInfo {
  label: string
  shape: Shape
  words: { unit: string; foe: string; item: string }
  tensionWords: TensionWords
  center: 'loop' | 'arc'
  folded: Area[]
  /** 레벨에서 먼저 정할 것 셋. */
  questions: [string, string, string]
}

const words = (unit: string, foe: string, item: string): GenreInfo['words'] => ({ unit, foe, item })

export const GENRE_INFO: Record<Genre, GenreInfo> = {
  survivors: { label: '뱀서류', shape: 'time', words: words('구간', '적', '무기'), tensionWords: 'fight', center: 'loop', folded: ['story'], questions: ['한 판이 몇 분인가', '한 판에서 무엇을 고르나', '무엇이 다음 판까지 남나'] },
  roguelite: { label: '로그라이트', shape: 'fork', words: words('칸', '적', '유물'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['층마다 무엇을 고르나', '지면 무엇이 남나', '섞을 것과 고정할 것'] },
  deckbuilder: { label: '덱 짓기', shape: 'fork', words: words('칸', '적', '카드'), tensionWords: 'fight', center: 'loop', folded: ['story'], questions: ['한 번에 카드를 몇 장 쥐나', '카드를 어떻게 버리나', '늘 통하는 덱을 무엇이 막나'] },
  sidescroller: { label: '횡스크롤', shape: 'stages', words: words('스테이지', '적', '아이템'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['한 스테이지가 몇 분인가', '새 장치가 나오는 순서', '떨어지면 어디서 다시 하나'] },
  puzzle: { label: '퍼즐', shape: 'stages', words: words('문제', '장치', '도구'), tensionWords: 'think', center: 'loop', folded: ['story', 'people'], questions: ['규칙 하나를 한 줄로', '그 규칙을 뒤집는 문제', '막히면 무엇이 돕나'] },
  metroidvania: { label: '메트로배니아', shape: 'rooms', words: words('방', '적', '특성'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['능력을 얻는 순서', '어느 길을 무엇으로 막나', '어디서 숨을 돌리나'] },
  rpg: { label: 'RPG', shape: 'regions', words: words('지역', '마주치는 것', '아이템'), tensionWords: 'story', center: 'arc', folded: [], questions: ['무엇으로 겨루나', '이야기가 몇 시간인가', '마을과 바깥이 서로 무엇을 주나'] },
  adventure: { label: '모험', shape: 'regions', words: words('지역', '가로막는 것', '물건'), tensionWords: 'story', center: 'arc', folded: [], questions: ['무엇을 찾아 가나', '막히면 어디를 다시 보나', '이야기가 갈라지나'] },
  management: { label: '경영', shape: 'days', words: words('철', '손님', '설비'), tensionWords: 'work', center: 'loop', folded: [], questions: ['하루에 무엇을 하나', '무엇에 돈이 나가나', '언제 새 일이 열리나'] },
  farming: { label: '농사와 생활', shape: 'days', words: words('철', '이웃', '작물'), tensionWords: 'work', center: 'loop', folded: [], questions: ['하루에 몇 가지를 할 수 있나', '철이 바뀌면 무엇을 잃나', '서두르지 않아도 되나'] },
  survival: { label: '생존', shape: 'days', words: words('고비', '위협', '도구'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['무엇이 줄어드나', '처음과 나중의 목표가 다른가', '얼마나 알려 주나'] }
}

/** 기준의 이름과 그 칸들. */
export type AxisIdea = [name: string, options: string[]]

/** 새 기획의 두 목록을 처음에 나누는 기준. 장르를 안 정했으면 기준 없이 그냥 목록으로 시작한다. */
export const GENRE_AXES: Record<Genre, Record<'item' | 'foe', AxisIdea[]>> = {
  survivors: {
    item: [['닿는 거리', ['바로 옆', '몇 걸음', '멀리']], ['언제 좋나', ['처음', '떼가 몰릴 때', '큰 것 하나']]],
    foe: [['어떻게 다가오나', ['곧장', '돌아서', '멀리서']], ['몇이 오나', ['떼로', '두셋', '하나가 크게']]]
  },
  roguelite: {
    item: [['언제 힘이 나나', ['싸우기 전', '싸우는 동안', '싸운 뒤']], ['얼마나 드문가', ['흔함', '가끔', '드묾']]],
    foe: [['어떻게 다가오나', ['곧장', '돌아서', '기다림']], ['얼마나 버거운가', ['가볍게', '반쯤', '겨우']]]
  },
  deckbuilder: {
    item: [['무엇을 하나', ['때린다', '막는다', '돕는다']], ['드는 힘', ['거의 없음', '보통', '많음']]],
    foe: [['무엇으로 괴롭히나', ['세게 때린다', '오래 버틴다', '카드를 방해한다']], ['얼마나 버거운가', ['가볍게', '반쯤', '겨우']]]
  },
  sidescroller: {
    item: [['무엇을 돕나', ['움직임', '공격', '버티기']], ['얼마나 가나', ['잠깐', '다칠 때까지', '끝까지']]],
    foe: [['어디에 있나', ['땅', '공중', '벽과 천장']], ['어떻게 움직이나', ['제자리', '왔다 갔다', '쫓아온다']]]
  },
  puzzle: {
    item: [['무엇을 바꾸나', ['자리', '모양', '순서']], ['몇 번 쓰나', ['한 번', '몇 번', '늘']]],
    foe: [['무엇에 움직이나', ['닿으면', '무게로', '때가 되면']], ['무엇을 묻나', ['길 찾기', '순서', '때 맞추기']]]
  },
  metroidvania: {
    item: [['무엇을 바꾸나', ['움직임', '싸움', '버티기']], ['언제 얻나', ['처음', '중간', '끝']]],
    foe: [['어떻게 다가오나', ['곧장', '돌아서', '기다림']], ['얼마나 버거운가', ['가볍게', '반쯤', '겨우']]]
  },
  rpg: {
    item: [['어디에 쓰나', ['겨룰 때', '이야기할 때', '돌아다닐 때']], ['어디서 얻나', ['마을', '길에서', '깊은 곳']]],
    foe: [['어떻게 풀리나', ['겨룬다', '말로 푼다', '비켜 간다']], ['얼마나 무거운가', ['지나는 길에', '그 지역의 사연', '이야기가 바뀜']]]
  },
  adventure: {
    item: [['무엇을 해 주나', ['길을 연다', '말을 꺼내게 한다', '실마리가 된다']], ['언제 쓰나', ['얻자마자', '나중에', '여러 번']]],
    foe: [['무엇으로 풀리나', ['물건', '말', '살펴보기']], ['얼마나 막나', ['잠깐', '한참', '이야기가 바뀜']]]
  },
  management: {
    item: [['무엇이 나아지나', ['빨라진다', '많아진다', '좋아진다']], ['값', ['며칠 벌이', '한 철 벌이', '반년 벌이']]],
    foe: [['언제 오나', ['아침', '낮', '저녁']], ['얼마나 까다로운가', ['느긋함', '보통', '까다로움']]]
  },
  farming: {
    item: [['자라는 데', ['며칠', '한 철', '여러 철']], ['손이 가는 정도', ['거의 안 감', '가끔', '날마다']]],
    foe: [['언제 만나나', ['아침', '낮', '저녁']], ['무엇을 바라나', ['물건', '도움', '이야기']]]
  },
  survival: {
    item: [['무엇을 버티게 하나', ['배고픔', '날씨', '위협']], ['얼마나 쓰나', ['한 번', '며칠', '오래']]],
    foe: [['언제 오나', ['낮', '밤', '궂은 날']], ['얼마나 버거운가', ['가볍게', '반쯤', '겨우']]]
  }
}

export const NO_GENRE: GenreInfo = {
  label: '아직 모름', shape: 'free', words: words('덩어리', '나오는 것', '물건'), tensionWords: 'fight', center: 'loop', folded: [],
  questions: ['무엇을 가장 자주 하나', '언제 끝나나', '다시 하면 무엇이 다른가']
}

export const genreInfo = (genre: Genre | null | undefined): GenreInfo => (genre ? GENRE_INFO[genre] : NO_GENRE)
export const mainGenre = (plan: Plan): GenreInfo => genreInfo(plan.genres[0])

export const SHAPE_INFO: Record<Shape, { label: string; line: string }> = {
  time: { label: '한 판의 시간', line: '몇 분에 무엇이 몰려오나' },
  stages: { label: '스테이지 줄', line: '순서대로 깨며 새것을 하나씩 배운다' },
  fork: { label: '갈림길', line: '층마다 하나를 골라 나아간다' },
  regions: { label: '지역과 할 일', line: '마을과 들판을 오가며 할 일을 한다' },
  days: { label: '하루와 계절', line: '날마다 하는 일이 철마다 바뀐다' },
  rooms: { label: '이어진 방', line: '방을 잇고 얻은 것으로 길을 연다' },
  free: { label: '내 방식', line: '덩어리와 선만 놓는다' }
}

/** 긴장 1~5단계를 부르는 말. */
export const TENSION_LABELS: Record<TensionWords, [string, string, string, string, string]> = {
  fight: ['쉼', '가벼움', '체력 반쯤 남음', '겨우 이김', '한 번은 짐'],
  work: ['한가함', '손님 두엇', '딱 맞음', '정신없음', '하나는 놓침'],
  story: ['숨 고름', '잔잔함', '마음 쓰임', '팽팽함', '터짐'],
  think: ['쉼', '바로 풀림', '한 번 막힘', '한참 막힘', '적어 가며 풂']
}
export const tensionLabel = (plan: Plan, tension: number): string => TENSION_LABELS[plan.tensionWords][tension - 1]

export const CONFIDENCE_LABELS: Record<Confidence, string> = { guess: '짐작', tried: '해 봄', decided: '정함' }
export const VIEW_LABELS: Record<View, string> = { side: '옆에서 봄', top: '위에서 봄', angled: '비스듬히 봄' }
export const SCENE_KIND_LABELS: Record<SceneKind, string> = { scene: '장면', plant: '심기', peak: '가장 큰 순간', ending: '결말' }
export const SYSTEM_KIND_LABELS: Record<SystemKind, string> = { fight: '전투', resource: '자원', time: '시간', growth: '성장', win: '이김', lose: '짐', keep: '남는 것', relation: '관계' }

/** 「무엇이 먼저 떠올랐나요」 여섯 가지. */
export const FIRST_IDEA_INFO: Record<FirstIdea, { label: string; ask: string; example: string }> = {
  play: { label: '놀이', ask: '가장 자주 하는 행동 하나', example: '우산으로 빗방울을 튕긴다' },
  story: { label: '이야기', ask: '가장 보여 주고 싶은 순간', example: '끊긴 전화가 다시 울린다' },
  world: { label: '세계', ask: '그 세계에만 있는 규칙 하나', example: '해가 지면 바다가 굳는다' },
  person: { label: '인물', ask: '누구이고 무엇이 모자라나', example: '냄새를 못 맡는 조향사' },
  picture: { label: '그림 한 장', ask: '눈에 보이는 장면을 말로', example: '물에 잠긴 운동장과 노란 부표' },
  similar: { label: '비슷한 게임', ask: '좋아하는 게임 하나', example: '어릴 때 하던 낚시 게임' }
}
