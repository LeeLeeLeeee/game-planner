/** 기획 안에서 겹치지 않는 새 id: `unit-1f3a9c20`. */
export const newId = (kind: string): string => `${kind}-${crypto.randomUUID().slice(0, 8)}`
