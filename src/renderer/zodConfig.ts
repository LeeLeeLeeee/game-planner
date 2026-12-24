import { z } from 'zod'

// 화면의 보안 정책은 eval을 막는다. zod가 그것을 떠보지 않게 해 콘솔 오류를 없앤다. 형식을 만드는 모듈보다 먼저 불러야 한다.
z.config({ jitless: true })
