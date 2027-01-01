import type { ReactNode } from 'react'
import Button from '@/components/ui/Button'
import { MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import type { MaintenanceTicket } from '@/types'

interface MaintenanceSheetProps {
  ticket: MaintenanceTicket
  droneName: string
  /** Có thì phiếu đang mở có nút ghi kết quả. */
  onWrite?: () => void
  /** Form ghi kết quả, hiện thay phần chi tiết. */
  children?: ReactNode
}

/** Nội dung một phiếu bảo trì. */
export default function MaintenanceSheet({ ticket, droneName, onWrite, children }: MaintenanceSheetProps) {
  const details = [
    ['Lý do chưa hoàn thành', ticket.reason],
    ['Ghi chú', ticket.note],
    ['Số pin lúc đóng', ticket.batteries],
  ].filter(([, value]) => value)
  return (
    <article className="profile-sheet" aria-label={`Phiếu bảo trì ${droneName}`}>
      <header>
        <div>
          <h2>{ticket.content}</h2>
          <MaintenanceBadge ticket={ticket} />
          {ticket.result && <p>Phiếu đã đóng, không sửa được</p>}
        </div>
        {!children && !ticket.result && onWrite && (
          <Button icon="assignment_turned_in" onClick={onWrite}>
            Ghi kết quả bảo trì
          </Button>
        )}
      </header>
      {children ||
        (ticket.result ? (
          <>
            {details.length > 0 && (
              <section className="profile-row">
                <dl className="repair-notes">
                  {details.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            <section className="profile-row">
              <h3>Linh kiện thay ({ticket.parts.length})</h3>
              {ticket.parts.length ? (
                <ul className="repair-parts" aria-label="Linh kiện thay">
                  {ticket.parts.map((part, index) => (
                    <li key={index}>
                      <div>
                        <b>{part.name}</b>
                        {part.code && <small>Mã {part.code}</small>}
                        {part.note && <small>{part.note}</small>}
                      </div>
                      <strong>×{part.quantity}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="drone-none">Không thay linh kiện nào.</p>
              )}
            </section>
          </>
        ) : (
          <p className="profile-row drone-none">Kết quả và linh kiện thay sẽ ghi khi đóng phiếu.</p>
        ))}
    </article>
  )
}
