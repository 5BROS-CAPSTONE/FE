import Segmented from '@/components/ui/Segmented'
import { endedShifts } from '../dates'
import { shiftLabels } from '../labels'
import type { Shift } from '../types'

interface ShiftPickerProps {
  name: string
  /** Ngày đang chọn, YYYY-MM-DD; là hôm nay thì ca đã hết giờ bị khóa. */
  date: string
  value: Shift | null
  onChange: (shift: Shift) => void
}

export default function ShiftPicker({ name, date, value, onChange }: ShiftPickerProps) {
  const ended = endedShifts(date)
  return (
    <>
      <Segmented
        name={name}
        label="Khung giờ"
        options={(Object.keys(shiftLabels) as Shift[]).map((shift) => ({
          value: shift,
          label: shiftLabels[shift],
          disabled: ended.includes(shift),
        }))}
        value={value}
        onChange={onChange}
      />
      {ended.length > 0 && (
        <span role="status" className="font-label-sm text-label-sm text-secondary">
          {ended.length > 1 ? 'Hôm nay đã hết cả hai ca. Hãy chọn ngày khác.' : 'Ca sáng hôm nay đã qua.'}
        </span>
      )}
    </>
  )
}
