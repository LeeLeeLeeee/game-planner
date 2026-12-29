# 게임 기획판

**떠올린 게임을 세계관부터 레벨과 만들 양까지 한곳에서 기획하는 데스크톱 앱입니다.**

<img src="docs/preview.webp" width="100%" alt="「마지막 등불」이라는 게임의 기획 전체를 한 화면에서 봅니다. 아래는 왼쪽부터 지역을 이은 레벨 지도, 장면과 인물 관계, 화면 비율과 조작 키입니다.">

## 왜 만들었나

게임 기획을 문서 여러 개에 나눠 쓰면 규칙 하나를 바꿨을 때 어디가 어긋나는지 놓치기 쉽습니다. 게임 기획판은 재미, 규칙, 인물, 레벨을 서로 이어 두고, 맞지 않는 곳을 바로 보여 줍니다.

## 할 수 있는 일

- **한 화면에 보는 기획**: 핵심 재미와 규칙, 적, 난이도, 제작 분량을 한눈에 봅니다.
- **레벨과 난이도**: 지역을 이어 지도를 만들고 배울 요소가 언제 나오는지 곡선과 함께 맞춥니다.
- **어긋난 곳 찾기**: 서로 맞지 않거나 빠진 항목을 검토할 목록으로 모읍니다.
- **AI 후보**: 버튼을 눌렀을 때만 Claude에게 후보를 받고, 고른 것만 기획에 넣습니다.
- **제작으로 넘기기**: 기획한 캐릭터와 방을 aixel과 game-workbench로 넘깁니다.

## 함께 쓰는 앱

혼자서도 게임을 끝까지 만들 수 있도록 하는 일마다 앱을 나눴습니다. 앱끼리는 서로의 코드를 불러오지 않고, 정해 둔 형식의 파일로 결과를 주고받습니다.

| 앱 | 하는 일 |
|---|---|
| **game-planner** (이 앱) | 세계관부터 레벨까지 게임을 기획합니다 |
| [aixel](https://github.com/LeeLeeLeeee/aixel) | 픽셀아트 캐릭터, 타일, 이펙트를 만듭니다 |
| [aixel-paint](https://github.com/LeeLeeLeeee/aixel-paint) | 매끈한 2D 캐릭터, 소품, 배경을 그립니다 |
| [aixel-3d](https://github.com/LeeLeeLeeee/aixel-3d) | 3D 모델을 움직여 2D 게임용 그림으로 뽑습니다 |
| [game-workbench](https://github.com/LeeLeeLeeee/game-workbench) | 그림을 받아 방과 스킬을 만들고 Godot에서 실행합니다 |
| [video-workbench](https://github.com/LeeLeeLeeee/video-workbench) | 게임 그림으로 짧은 영상을 만듭니다 |

## 실행

사용한 기술: Electron, React, TypeScript, Claude Code CLI

```sh
npm ci
npx install-electron
npm start
```

시험 방법과 저장 형식 같은 자세한 내용은 [개발 문서](docs/development.md)에 있습니다.
