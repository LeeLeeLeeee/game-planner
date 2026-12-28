import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'

interface Props {
  value: string
  placeholder: string
  onCommit: (value: string) => void
  className?: string
  /** 같은 이름을 다시 적어도 직접 지은 이름으로 기록한다. */
  commitRetyped?: boolean
  /** 0이 아닌 새 값이 오면 바로 적을 수 있게 커서를 둔다. */
  focusToken?: number
  /** Enter로 끝냈을 때. 이름을 이어서 적는 곳에서 쓴다. */
  onEnter?: (value: string) => void
  /** Esc로 그만뒀을 때 */
  onEscape?: () => void
  /** 커서를 두었던 칸을 다시 찾을 이름. */
  name?: string
}

/** 문장 속에서 바로 고치는 글. 적는 동안은 화면이 다시 그려져도 글과 커서를 건드리지 않는다. */
export function EditableText({ value, placeholder, onCommit, commitRetyped, className = '', focusToken = 0, onEnter, onEscape, name }: Props) {
  const ref = useRef<HTMLSpanElement>(null)
  const dirty = useRef(false)
  const skipCommit = useRef(false)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || document.activeElement === element) return
    if (element.textContent !== value) element.textContent = value
  }, [value])

  useLayoutEffect(() => {
    const element = ref.current
    // 흐리게만 보이는 사본은 커서를 받지 못하면서 글자 선택만 빼앗는다.
    if (!element || !focusToken || element.closest('[inert]')) return
    element.focus()
    window.getSelection()?.selectAllChildren(element)
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [focusToken])

  const typed = (): string => ref.current?.textContent?.trim() ?? ''

  const commit = (): void => {
    if (skipCommit.current) {
      skipCommit.current = false
      return
    }
    const next = typed()
    if (ref.current && ref.current.textContent !== next) ref.current.textContent = next
    if (next !== value || (commitRetyped && dirty.current)) onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>): void => {
    event.stopPropagation()
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      const next = typed()
      ref.current?.blur()
      // 선택이 남으면 이어 친 글이 방금 끝낸 칸에 들어간다.
      window.getSelection()?.removeAllRanges()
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
      data-field={name}
      spellCheck={false}
      tabIndex={0}
      onFocus={() => { dirty.current = false }}
      onInput={() => { dirty.current = true }}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}

/** 적고 있던 글을 저장으로 넘긴다. 화면을 바꾸거나 되돌리기 전에 부른다. */
export function commitTyping(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

/** 커서가 칸의 몇 번째 글자에 있나. */
export function caretIn(field: HTMLElement, selection: Selection): number {
  if (!selection.focusNode) return 0
  const range = document.createRange()
  range.selectNodeContents(field)
  range.setEnd(selection.focusNode, selection.focusOffset)
  return range.toString().length
}

export function putCaret(field: HTMLElement, at: number): void {
  field.focus({ preventScroll: true })
  const text = field.firstChild
  if (text) document.getSelection()?.collapse(text, Math.min(at, text.textContent?.length ?? 0))
}
