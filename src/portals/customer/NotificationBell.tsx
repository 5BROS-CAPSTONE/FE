import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import { formatMoment } from '@/features/requests/dates'
import { requestPaths } from '@/features/requests/paths'
import { useRequests } from '@/features/requests/requestsContext'
import { ownNotifications } from '@/features/requests/ticketRules'
import type { CustomerNotification } from '@/features/requests/types'

export default function NotificationBell() {
  const { data, customerId, run } = useRequests()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const items = ownNotifications(data, customerId).toSorted((a, b) => b.at.localeCompare(a.at))
  const unread = items.filter((item) => !item.read).length

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const openItem = (item: CustomerNotification) => {
    run((draft) => {
      for (const saved of draft.notifications) if (saved.id === item.id) saved.read = true
    })
    setOpen(false)
    navigate(item.kind === 'field' ? requestPaths.fieldTicket(item.code) : requestPaths.missionTicket(item.code))
  }
  return (
    <div ref={box} className="customer-bell">
      <button
        type="button"
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="notifications" size={22} />
        {unread > 0 && <span aria-hidden="true">{unread}</span>}
      </button>
      {open && (
        <section aria-label="Danh sách thông báo" className="customer-bell-panel">
          <h2>Thông báo</h2>
          {items.length ? (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" data-unread={!item.read} onClick={() => openItem(item)}>
                    <strong>
                      {item.code}
                      {!item.read && <span className="sr-only"> (chưa đọc)</span>}
                    </strong>
                    <span>{item.text}</span>
                    <small>{formatMoment(item.at)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Bạn chưa có thông báo nào.</p>
          )}
        </section>
      )}
    </div>
  )
}
