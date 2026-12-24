import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'

/** Phiếu không có hoặc của khách khác đều hiện giống nhau, để không lộ là mã đó tồn tại. */
export default function TicketNotFound({
  backTo,
  title = 'Không tìm thấy phiếu',
  text = 'Phiếu này không có trong danh sách của bạn',
}: {
  backTo: string
  title?: string
  text?: string
}) {
  return (
    <>
      <PageHeading title={title} back={backTo} />
      <EmptyState icon="search_off" title={text}>
        <Link to={backTo} className="font-semibold text-primary underline">
          Về danh sách
        </Link>
      </EmptyState>
    </>
  )
}
