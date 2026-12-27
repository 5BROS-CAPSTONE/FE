import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import type { FieldTicket, MissionTicket } from '@/features/requests/types'
import { isHandedOver, recallProblem } from '../handOver'

interface HandedOverNoticeProps {
  ticket: FieldTicket | MissionTicket
  me: string
  onRecall: () => void
}

/** Phiếu đang ở người khác: ai chịu trách nhiệm, và có thu hồi được không. */
export default function HandedOverNotice({ ticket, me, onRecall }: HandedOverNoticeProps) {
  if (!isHandedOver(ticket)) return null
  const problem = recallProblem(ticket, me)
  return (
    <Notice className="" title="Manager chịu trách nhiệm">
      {ticket.manager}. Giao xử lý phiếu và phân công Operator không thay đổi Manager đã tiếp nhận.{' '}
      {problem ?? 'Bạn có thể thu hồi về mình, không cần người nhận đồng ý.'}
      {!problem && (
        <span className="mt-3 block">
          <Button variant="outline" icon="undo" onClick={onRecall}>
            Thu hồi về tôi
          </Button>
        </span>
      )}
    </Notice>
  )
}
