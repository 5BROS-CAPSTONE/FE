import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import TicketListView from '../components/TicketListView'
import { requestPaths } from '../paths'

export default function FieldTicketListPage() {
  const navigate = useNavigate()
  return (
    <TicketListView
      kind="field"
      subtitle="Thêm, sửa hoặc ngưng cánh đồng đều được đội vận hành xác minh trước khi áp dụng."
      empty="Gửi phiếu để thêm cánh đồng đầu tiên."
      action={
        <Button icon="add" onClick={() => navigate(requestPaths.newFieldTicket())}>
          Tạo phiếu cánh đồng
        </Button>
      }
    />
  )
}
