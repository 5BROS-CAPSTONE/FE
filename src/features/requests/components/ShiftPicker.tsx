import Segmented from '@/components/ui/Segmented'
import { closedShiftNotice, closedShifts } from '../dates'
import { shiftLabels } from '../labels'
import type { Shift } from '../types'

interface ShiftPickerProps {
  name: string
  /** Ngày đang chọn, YYYY-MM-DD; là hôm nay thì ca đã quá giờ nhận đặt bị khóa. */
  date: string
  value: Shift | null
  onChange: (shift: Shift) => void
}

export default function ShiftPicker({ name, date, value, onChange }: ShiftPickerProps) {
  const closed = closedShifts(date)
  const notice = closedShiftNotice(date)
  return (
    <>
      <Segmented
        name={name}
        label="Khung giờ"
        options={(Object.keys(shiftLabels) as Shift[]).map((shift) => ({
          value: shift,
          label: shiftLabels[shift],
          disabled: closed.includes(shift),
        }))}
        value={value}
        onChange={onChange}
      />
      {notice && (
        <span role="status" className="font-label-sm text-label-sm text-secondary">
          {notice}
        </span>
      )}
    </>
  )
}
