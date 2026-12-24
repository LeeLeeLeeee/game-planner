import { defineConfig } from '@playwright/test'

// 시험이 여는 창은 사용자의 화면과 초점을 빼앗지 않는다.
process.env.QUIET_WINDOW = '1'

// Electron 화면 시험. 먼저 npm run build.
export default defineConfig({ testDir: 'tests/e2e', timeout: 60_000, reporter: 'list' })
