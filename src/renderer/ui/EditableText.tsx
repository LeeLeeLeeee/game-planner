import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'

interface Props {
  value: string
  placeholder: string
  onCommit: (value: string) => void
  className?: string
  /** 새로 만든 조각이면 바로 적을 수 있게 커서를 둔다. */
  autoFocus?: boolean
  /** Enter로 끝냈을 때. 이름을 이어서 적는 곳에서 쓴다. */
  onEnter?: (value: string) => void
  /** Esc로 그만뒀을 때 */
  onEscape?: () => void
}

/** 문장 속에서 바로 고치는 글. 적는 동안은 화면이 다시 그려져도 글과 커서를 건드리지 않는다. */
export function EditableText({ value, placeholder, onCommit, className = '', autoFocus = false, onEnter, onEscape }: Props) {
  const ref = useRef<HTMLSpanElement>(null)
  const skipCommit = useRef(false)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || document.activeElement === element) return
    if (element.textContent !== value) element.textContent = value
  }, [value])

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !autoFocus) return
    element.focus()
    window.getSelection()?.selectAllChildren(element)
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [autoFocus])

  const typed = (): string => ref.current?.textContent?.trim() ?? ''

  const commit = (): void => {
    if (skipCommit.current) {
      skipCommit.current = false
      return
    }
    const next = typed()
    if (ref.current && ref.current.textContent !== next) ref.current.textContent = next
    if (next !== value) onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>): void => {
    event.stopPropagation()
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      const next = typed()
      ref.current?.blur()
      onEnter?.(next)
      return
    }
    if (event.key !== 'Escape') return
    skipCommit.current = true
    if (ref.current) ref.current.textContent = value
    ref.current?.blur()
    onEscape?.()
  }

  return (
    <span
      ref={ref}
      className={`ed ${className}`}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={placeholder}
      data-ph={placeholder}
      spellCheck={false}
      tabIndex={0}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}
