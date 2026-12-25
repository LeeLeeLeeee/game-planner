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
  survivors: { label: '뱀서라이크', shape: 'time', words: words('구간', '적', '무기'), tensionWords: 'fight', center: 'loop', folded: ['story'], questions: ['한 판은 몇 분인가요?', '한 판 동안 무엇을 선택하나요?', '다음 판까지 무엇이 남나요?'] },
  roguelite: { label: '로그라이트', shape: 'fork', words: words('방', '적', '유물'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['층마다 무엇을 선택하나요?', '패배해도 무엇이 남나요?', '무엇을 무작위로 하고, 무엇을 고정하나요?'] },
  deckbuilder: { label: '덱빌딩', shape: 'fork', words: words('방', '적', '카드'), tensionWords: 'fight', center: 'loop', folded: ['story'], questions: ['손패는 몇 장인가요?', '덱에서 카드를 어떻게 빼나요?', '한 가지 덱만 계속 통하지 않게 하려면 무엇이 필요한가요?'] },
  sidescroller: { label: '횡스크롤', shape: 'stages', words: words('스테이지', '적', '아이템'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['한 스테이지는 몇 분인가요?', '새 장치는 어떤 순서로 나오나요?', '떨어지면 어디서 다시 시작하나요?'] },
  puzzle: { label: '퍼즐', shape: 'stages', words: words('문제', '장치', '도구'), tensionWords: 'think', center: 'loop', folded: ['story', 'people'], questions: ['핵심 규칙을 한 줄로 쓰면 무엇인가요?', '그 규칙을 뒤집는 문제는 무엇인가요?', '막힌 플레이어를 무엇으로 돕나요?'] },
  metroidvania: { label: '메트로배니아', shape: 'rooms', words: words('방', '적', '특성'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['능력은 어떤 순서로 얻나요?', '어느 길을 무엇으로 막나요?', '어디서 쉬어 가나요?'] },
  rpg: { label: 'RPG', shape: 'regions', words: words('지역', '상대', '아이템'), tensionWords: 'story', center: 'arc', folded: [], questions: ['무엇으로 겨루나요?', '이야기는 몇 시간 분량인가요?', '마을과 필드는 서로 무엇을 주고받나요?'] },
  adventure: { label: '모험', shape: 'regions', words: words('지역', '장애물', '아이템'), tensionWords: 'story', center: 'arc', folded: [], questions: ['무엇을 찾아 떠나나요?', '막히면 어디를 다시 살펴보나요?', '이야기에 분기가 있나요?'] },
  management: { label: '경영', shape: 'days', words: words('계절', '손님', '설비'), tensionWords: 'work', center: 'loop', folded: [], questions: ['하루 동안 무엇을 하나요?', '돈은 어디에 쓰나요?', '새 콘텐츠는 언제 열리나요?'] },
  farming: { label: '농장과 생활', shape: 'days', words: words('계절', '이웃', '작물'), tensionWords: 'work', center: 'loop', folded: [], questions: ['하루에 몇 가지 일을 할 수 있나요?', '계절이 바뀌면 무엇을 잃나요?', '서두르지 않아도 되나요?'] },
  survival: { label: '생존', shape: 'days', words: words('고비', '위협', '도구'), tensionWords: 'fight', center: 'loop', folded: [], questions: ['시간이 지나면 무엇이 줄어드나요?', '초반과 후반의 목표가 다른가요?', '플레이어에게 어디까지 알려 주나요?'] }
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
  label: '미정', shape: 'free', words: words('구간', '등장 요소', '아이템'), tensionWords: 'fight', center: 'loop', folded: [],
  questions: ['무엇을 가장 자주 하나요?', '언제 끝나나요?', '다시 플레이하면 무엇이 달라지나요?']
}

export const genreInfo = (genre: Genre | null | undefined): GenreInfo => (genre ? GENRE_INFO[genre] : NO_GENRE)
export const mainGenre = (plan: Plan): GenreInfo => genreInfo(plan.genres[0])

export const SHAPE_INFO: Record<Shape, { label: string; line: string }> = {
  time: { label: '한 판의 시간', line: '시간대마다 무엇이 등장할지 정한다' },
  stages: { label: '순차 진행', line: '스테이지를 하나씩 깨며 새로운 요소를 익힌다' },
  fork: { label: '갈림길', line: '층마다 갈 곳을 하나씩 고르며 나아간다' },
  regions: { label: '지역과 할 일', line: '마을과 들판을 오가며 할 일을 한다' },
  days: { label: '하루와 계절', line: '매일 하는 일이 계절마다 달라진다' },
  rooms: { label: '이어진 방', line: '방을 탐험하며 얻은 능력으로 새 길을 연다' },
  free: { label: '내 방식', line: '구간과 연결선을 자유롭게 배치한다' }
}

/** 긴장 1~5단계를 부르는 말. */
export const TENSION_LABELS: Record<TensionWords, [string, string, string, string, string]> = {
  fight: ['휴식', '가벼운 전투', '체력 절반 남음', '간신히 승리', '한 번은 패배'],
  work: ['한가함', '조금 바쁨', '빠듯함', '정신없음', '일부는 놓침'],
  story: ['숨 고르기', '잔잔함', '신경 쓰임', '긴장감 고조', '감정 폭발'],
  think: ['휴식', '바로 풀림', '한 번 막힘', '한참 고민', '메모하며 풀기']
}
export const tensionLabel = (plan: Plan, tension: number): string => TENSION_LABELS[plan.tensionWords][tension - 1]

export const CONFIDENCE_LABELS: Record<Confidence, string> = { guess: '구상 중', tried: '테스트 완료', decided: '확정' }
export const VIEW_LABELS: Record<View, string> = { side: '사이드뷰', top: '탑뷰', angled: '쿼터뷰' }
export const SCENE_KIND_LABELS: Record<SceneKind, string> = { scene: '장면', plant: '복선', peak: '클라이맥스', ending: '결말' }
export const SYSTEM_KIND_LABELS: Record<SystemKind, string> = { fight: '전투', resource: '자원', time: '시간', growth: '성장', win: '승리', lose: '패배', keep: '영구 요소', relation: '관계' }

/** 「무엇이 먼저 떠올랐나요」 여섯 가지. */
export const FIRST_IDEA_INFO: Record<FirstIdea, { label: string; ask: string; example: string }> = {
  play: { label: '플레이', ask: '플레이어는 주로 뭘 하나요?', example: '우산으로 빗방울을 튕겨 낸다' },
  story: { label: '이야기', ask: '어떤 장면을 꼭 보여 주고 싶나요?', example: '선이 끊긴 전화기가 울린다' },
  world: { label: '세계관', ask: '이 세계만의 규칙이 있나요?', example: '해가 지면 바다가 단단하게 굳는다' },
  person: { label: '인물', ask: '어떤 인물이 떠올랐나요?', example: '냄새를 못 맡는 조향사' },
  picture: { label: '비주얼', ask: '어떤 화면이 떠오르나요?', example: '물에 잠긴 운동장에 노란 부표가 떠 있다' },
  similar: { label: '비슷한 게임', ask: '어떤 게임에서 아이디어를 얻었나요?', example: '어릴 때 하던 낚시 게임' }
}
