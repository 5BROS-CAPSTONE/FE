import { useState } from 'react'
import { Field, NumberInput } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Segmented from '@/components/ui/Segmented'
import { vnDate } from '@/features/requests/dates'
import type { MissionTicket } from '@/features/requests/types'
import type { MissionProposal } from '../missionRules'
import ActionDialog from './ActionDialog'

interface ProposeDialogProps {
  ticket: MissionTicket
  /** Đổi lịch, hoặc đổi diện tích và nội dung. */
  part: 'time' | 'scope'
  area: number
  onConfirm: (proposal: MissionProposal) => string | null | Promise<string | null>
  onClose: () => void
}

/** Điền sẵn nội dung đang có hiệu lực, Manager chỉ sửa phần cần đổi. */
export default function ProposeDialog({ ticket, part, area, onConfirm, onClose }: ProposeDialogProps) {
  const [proposal, setProposal] = useState<MissionProposal>({
    date: ticket.terms.date,
    shift: ticket.terms.shift,
    summary: ticket.terms.summary,
    areaHa: String(area),
    reason: '',
  })
  const change = (patch: Partial<MissionProposal>) => setProposal((current) => ({ ...current, ...patch }))
  return (
    <ActionDialog
      title={part === 'time' ? 'Đổi ngày hoặc khung giờ' : 'Đổi phạm vi hoặc nội dung'}
      description="Nội dung hiện tại giữ nguyên cho tới khi khách đồng ý."
      confirm="Gửi khách xác nhận"
      onConfirm={() => onConfirm(proposal)}
      onClose={onClose}
    >
      {part === 'time' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ngày bay" htmlFor="propose-date">
            <input
              id="propose-date"
              type="date"
              className={inputClass()}
              min={vnDate(new Date())}
              value={proposal.date}
              onChange={(event) => change({ date: event.target.value })}
            />
          </Field>
          <Field label="Khung giờ" htmlFor="propose-shift">
            <Segmented
              name="propose-shift"
              label="Khung giờ"
              value={proposal.shift}
              options={[
                { value: 'MORNING', label: 'Ca sáng' },
                { value: 'AFTERNOON', label: 'Ca chiều' },
              ]}
              onChange={(shift) => change({ shift })}
            />
          </Field>
        </div>
      ) : (
        <>
          <Field label="Diện tích thực hiện" htmlFor="propose-area">
            <NumberInput
              id="propose-area"
              unit="ha"
              value={proposal.areaHa}
              onChange={(areaHa) => change({ areaHa })}
            />
          </Field>
          <Field label="Nội dung yêu cầu" htmlFor="propose-summary">
            <textarea
              id="propose-summary"
              className={inputClass()}
              maxLength={1000}
              value={proposal.summary}
              onChange={(event) => change({ summary: event.target.value })}
            />
          </Field>
        </>
      )}
      <Field label="Lý do thay đổi" htmlFor="propose-reason" required>
        <textarea
          id="propose-reason"
          className={inputClass()}
          maxLength={1000}
          value={proposal.reason}
          onChange={(event) => change({ reason: event.target.value })}
        />
      </Field>
    </ActionDialog>
  )
}
