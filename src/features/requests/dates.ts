import type { Shift } from './types'

const zone = 'Asia/Ho_Chi_Minh'
const dayMs = 86_400_000

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD, cộng thêm `days` ngày. */
export const vnDate = (now: Date, days = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(now.getTime() + days * dayMs))

const shiftStarts: Record<Shift, string> = { MORNING: '06:00', AFTERNOON: '13:00' }
const shiftEnds: Record<Shift, string> = { MORNING: '11:00', AFTERNOON: '18:00' }

/** Lúc bắt đầu và lúc hết ca của một ngày, tính bằng mili giây. */
export const shiftStart = (date: string, shift: Shift) => Date.parse(`${date}T${shiftStarts[shift]}:00+07:00`)
export const shiftEnd = (date: string, shift: Shift) => Date.parse(`${date}T${shiftEnds[shift]}:00+07:00`)

/** Các ca đã hết giờ của ngày đang chọn; chỉ có khi ngày đó là hôm nay. */
export function endedShifts(date: string, now = new Date()): Shift[] {
  if (date !== vnDate(now)) return []
  return (Object.keys(shiftEnds) as Shift[]).filter((shift) => now.getTime() >= shiftEnd(date, shift))
}

/** Đổi ngày thì bỏ ca đang chọn nếu ca đó của ngày mới đã hết giờ. */
export const shiftAfterDate = (date: string, shift: Shift | null) =>
  shift && endedShifts(date).includes(shift) ? null : shift

/** Chỉ chặn ngày hoặc khung giờ đã qua; hôm nay vẫn đặt được khi khung giờ chưa hết. */
export function pastSlotProblem(date: string, shift: Shift | null, now = new Date()) {
  const today = vnDate(now)
  if (date < today) return 'Ngày này đã qua. Hãy chọn từ hôm nay trở đi.'
  const ended = endedShifts(date, now)
  if (ended.length > 1) return 'Hôm nay đã hết cả hai ca. Hãy chọn ngày khác.'
  return shift && ended.includes(shift) ? 'Khung giờ này của hôm nay đã qua. Hãy chọn khung giờ hoặc ngày khác.' : null
}

/** YYYY-MM-DD thành DD/MM/YYYY; rỗng thì trả gạch ngang. */
export const formatDay = (date: string) => (date ? date.split('-').reverse().join('/') : '—')

export const formatMoment = (iso: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  )
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`
}
