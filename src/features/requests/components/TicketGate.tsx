import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import { useRequests } from '../requestsContext'

/** Bọc các màn dùng phiếu, đặt bên trong chặn quyền: chờ tải xong, hoặc báo lỗi để tải lại. */
export default function TicketGate({ children = <Outlet /> }: { children?: ReactNode }) {
  const { gate } = useRequests()
  if (!gate) return children
  if (!gate.problem)
    return (
      <p role="status" className="py-10 text-center text-on-surface-variant">
        Đang tải dữ liệu phiếu…
      </p>
    )
  return (
    <>
      <Notice tone="error" alert>
        {gate.problem}
      </Notice>
      <Button variant="outline" icon="refresh" onClick={gate.retry}>
        Tải lại dữ liệu
      </Button>
    </>
  )
}
