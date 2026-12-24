import { useEffect, useRef, useState, type ReactNode } from 'react'
import { commitTyping } from './EditableText'

interface Props {
  label: ReactNode
  title?: string
  buttonClass?: string
  className?: string
  children: (close: () => void) => ReactNode
}

/** 단추와 그 아래에 뜨는 창. 바깥을 누르거나 Esc를 누르면 닫힌다. */
export function Popover({ label, title, buttonClass = 'btn', className = '', children }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (): void => {
      commitTyping()
      setOpen(false)
    }
    const onDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <span className="pop-root" ref={root}>
      <button className={buttonClass} title={title} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className={`pop ${className}`}>{children(() => setOpen(false))}</div>}
    </span>
  )
}
