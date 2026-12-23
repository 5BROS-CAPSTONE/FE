import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import TicketListView from '../components/TicketListView'
import { requestPaths } from '../paths'

export default function MissionTicketListPage() {
  const navigate = useNavigate()
  return (
    <TicketListView
      kind="mission"
      subtitle="Yêu cầu phun, bón phân hoặc khảo sát trên cánh đồng của bạn."
      empty="Đặt nhiệm vụ đầu tiên để đội vận hành tiếp nhận."
      action={
        <Button icon="add" onClick={() => navigate(requestPaths.newMissionTicket())}>
          Đặt nhiệm vụ mới
        </Button>
      }
    />
  )
}
