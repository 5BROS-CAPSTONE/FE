import type { ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { Outlet } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import { useRequests } from '../requestsContext'

/** Bọc các màn dùng phiếu, đặt bên trong chặn quyền: chờ tải xong, hoặc báo lỗi để tải lại. */
export default function TicketGate({ children = <Outlet /> }: { children?: ReactNode }) {
  const { gate } = useRequests()
  if (!gate) return children
  if (!gate.problem) return <Loading>Đang tải dữ liệu phiếu</Loading>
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
