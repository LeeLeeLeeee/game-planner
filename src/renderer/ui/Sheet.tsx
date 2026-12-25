import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { commitTyping } from './EditableText'

interface Props { title: string; className?: string; onClose: () => void; children: ReactNode }

/** 화면 가운데에 크게 뜨는 창. Esc나 바깥을 누르면 닫힌다. */
export function Sheet({ title, className = '', onClose, children }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (box.current && !box.current.open) box.current.showModal()
    // 초점을 가진 것이 지워지면 키가 창 밖(body)으로 간다. 그 키도 뒤의 화면에 닿지 않게 한다.
    const guard = (event: globalThis.KeyboardEvent): void => {
      const isInside = event.target instanceof Node && box.current?.contains(event.target)
      if (!isInside && !event.metaKey && !event.ctrlKey) event.stopPropagation()
    }
    document.addEventListener('keydown', guard, true)
    return () => document.removeEventListener('keydown', guard, true)
  }, [])
  const close = (): void => {
    commitTyping()
    onClose()
  }
  // 뒤에 있는 화면의 단축키(고르기 풀기, 긴장도)가 함께 눌리지 않게 한다. 되돌리기는 그대로 듣는다.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!event.metaKey && !event.ctrlKey) event.stopPropagation()
  }
  return (
    <dialog ref={box} className={`sheet ${className}`} aria-label={title} onKeyDown={onKeyDown} onCancel={(event) => { event.preventDefault(); close() }} onClick={(event) => {
      event.stopPropagation()
      if (event.target === box.current) close()
    }}>
      <div className="sheet-body">
        <header><h2>{title}</h2><button className="cross" aria-label="닫기" onClick={close}>✕</button></header>
        {children}
      </div>
    </dialog>
  )
}
