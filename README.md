# 게임 기획판

어떤 장르든, 떠올린 게임을 세계관부터 레벨과 만들 양까지 한곳에서 기획하고 서로 어긋난 곳을 바로 보는 데스크톱 앱.

## 돌리기
```sh
npm ci
npx install-electron   # Electron 45는 npm ci 때 실행 파일을 받지 않는다
npm start                # 고치면서 볼 때는 npm run dev
```
확인: `npm run typecheck`, `npm test`, `npm run test:e2e`(창은 보이지 않게 뜬다).

## 기획 파일
- 기획 하나는 `~/agent-lab/game-plans/<폴더>/plan.json`이다. 다른 곳을 쓰려면 환경 변수 `GAME_PLANS_ROOT`로 바꾼다. 폴더 이름은 만들 때 정해지고 제목을 바꿔도 그대로다.
- 형식은 `src/shared/plan.ts`에 있다. 앱이 모르는 칸은 지우지 않는다.
- AI 에이전트가 파일을 직접 고쳐도 된다. 열린 화면이 다시 읽고, 화면에 저장하지 않은 것이 있으면 덮지 않고 알린다.
- 되돌리기 기록은 폴더 안 `.history/`에 200개까지 쌓인다. 손으로 고치지 않는다.

## 구성
- `src/shared`: 형식, 계산(순수 함수), 화면과 주 프로세스가 주고받는 모양(`api.ts`)
- `src/main`: 파일 저장, 되돌리기 기록, 밖에서 바뀐 것 보기
- `src/renderer`: 화면. 파일에는 `window.planner`로만 닿는다
- `resources/examples`: 「보기로 열어 보기」의 원본. 열면 사본이 만들어진다
