import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import type { FieldTicket } from '@/features/requests/types'
import type { ChangeBasis } from '../fieldRules'

interface BasisPickerProps {
  tickets: FieldTicket[]
  value: ChangeBasis
  /** Mở từ một phiếu thì khóa mã phiếu đó. */
  locked?: boolean
  onChange: (value: ChangeBasis) => void
}

/** Căn cứ để thay đổi cánh đồng: mã phiếu đang xử lý hoặc lý do. */
export default function BasisPicker({ tickets, value, locked, onChange }: BasisPickerProps) {
  return (
    <div className="space-y-4">
      <Field
        label="Phiếu liên quan"
        htmlFor="basis-ticket"
        hint={
          locked
            ? 'Đang thực hiện theo phiếu này.'
            : tickets.length
              ? 'Chọn phiếu, hoặc để trống và nhập lý do.'
              : 'Bạn không giữ phiếu đang xử lý nào của khách này, hãy nhập lý do.'
        }
      >
        <Select
          id="basis-ticket"
          value={value.ticketCode}
          placeholder="Không có phiếu"
          disabled={locked || !tickets.length}
          options={tickets.map((ticket) => ({ value: ticket.code, label: `${ticket.code} · ${ticket.title}` }))}
          onChange={(ticketCode) => onChange({ ...value, ticketCode })}
        />
      </Field>
      <Field label="Lý do" htmlFor="basis-reason" required={!value.ticketCode}>
        <textarea
          id="basis-reason"
          placeholder="Ví dụ: khách ngừng hợp tác, không gửi phiếu"
          className={inputClass()}
          maxLength={500}
          value={value.reason}
          onChange={(event) => onChange({ ...value, reason: event.target.value })}
        />
      </Field>
    </div>
  )
}
