import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'

/** Phiếu không có hoặc của khách khác đều hiện giống nhau, để không lộ là mã đó tồn tại. */
export default function TicketNotFound({ backTo }: { backTo: string }) {
  return (
    <>
      <PageHeading title="Không tìm thấy phiếu" />
      <EmptyState icon="search_off" title="Phiếu này không có trong danh sách của bạn">
        <Link to={backTo} className="font-semibold text-primary underline">
          Về danh sách phiếu
        </Link>
      </EmptyState>
    </>
  )
}
