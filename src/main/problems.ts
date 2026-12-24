const FILE_PROBLEMS: Record<string, string> = {
  ENOENT: '파일이나 폴더가 없습니다.',
  EACCES: '이 파일을 읽거나 쓸 권한이 없습니다.',
  EPERM: '이 파일을 읽거나 쓸 권한이 없습니다.',
  EROFS: '읽기만 할 수 있는 디스크입니다.',
  ENOSPC: '디스크에 빈 자리가 없습니다.',
  EISDIR: '파일이 있어야 할 자리에 폴더가 있습니다.'
}

/** 사람에게 보일 까닭. 우리가 적은 우리말은 그대로 쓰고, 모르는 오류는 자세한 것을 콘솔에 남긴다. */
export function reasonOf(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? String(error.code) : ''
  if (FILE_PROBLEMS[code]) return FILE_PROBLEMS[code]
  if (error instanceof Error && /[가-힣]/.test(error.message) && !code) return error.message
  console.error('기획 파일을 다루다 난 오류:', error)
  return code ? `알 수 없는 문제가 생겼습니다(${code}).` : '알 수 없는 문제가 생겼습니다.'
}
