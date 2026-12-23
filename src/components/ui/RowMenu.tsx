import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '@/components/ui/Icon'

export interface MenuItem {
  label: string
  danger?: boolean
  onClick: () => void
}

/** Nút ⋮ mở các thao tác của một dòng. */
export default function RowMenu({ items, label = 'Thao tác khác' }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const initialFocus = useRef('first')
  const id = useId()
  const [position, setPosition] = useState({ left: 0, top: 0 })

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || !menuRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const menu = menuRef.current
    const width = document.documentElement.clientWidth
    if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > width) {
      setOpen(false)
      return
    }
    const left = Math.max(12, Math.min(rect.right - menu.offsetWidth, width - menu.offsetWidth - 12))
    const top =
      rect.bottom + menu.offsetHeight + 12 <= window.innerHeight
        ? rect.bottom + 6
        : Math.max(12, rect.top - menu.offsetHeight - 6)
    setPosition({ left, top })
  }, [])

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return
    updatePosition()
    const menu = menuRef.current
    const buttons = menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    buttons[initialFocus.current === 'last' ? buttons.length - 1 : 0]?.focus({ preventScroll: true })
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!triggerRef.current?.contains(event.target as Node) && !menuRef.current?.contains(event.target as Node))
        setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  return (
    <div className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        onClick={() => {
          initialFocus.current = 'first'
          setOpen((value) => !value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            initialFocus.current = event.key === 'ArrowUp' ? 'last' : 'first'
            setOpen(true)
          }
        }}
        className="ui-icon-button rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface"
      >
        <Icon name="more_vert" size={18} />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="ui-row-menu"
            style={position}
            onKeyDown={(event) => {
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
              const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
              if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                event.preventDefault()
                const next =
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? buttons.length - 1
                      : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
                buttons[next]?.focus()
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                setOpen(false)
                triggerRef.current?.focus()
              }
              if (event.key === 'Tab') {
                event.preventDefault()
                const focusable = Array.from(
                  document.querySelectorAll<HTMLElement>(
                    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
                  ),
                ).filter((element) => element.getClientRects().length && !menuRef.current?.contains(element))
                const triggerIndex = focusable.indexOf(triggerRef.current!)
                setOpen(false)
                focusable[triggerIndex + (event.shiftKey ? -1 : 1)]?.focus()
              }
            }}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  triggerRef.current?.focus()
                  setOpen(false)
                  item.onClick()
                }}
                className={`w-full px-3 py-1.5 text-left font-label-md text-label-md transition-colors ${
                  item.danger
                    ? 'text-error hover:bg-error-container/40'
                    : 'text-on-surface hover:bg-surface-container-low'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}
