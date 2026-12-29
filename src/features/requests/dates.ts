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

/** Giờ chót nhận đặt cho chính hôm nay (BR-27): từ đúng giờ này thì không chọn hay gửi ca đó được nữa. */
const shiftCutoffs: Record<Shift, string> = { MORNING: '07:30', AFTERNOON: '14:00' }
const cutoffNotices: Record<Shift, string> = {
  MORNING: `Ca sáng hôm nay chỉ nhận đặt trước ${shiftCutoffs.MORNING}.`,
  AFTERNOON: `Ca chiều hôm nay chỉ nhận đặt trước ${shiftCutoffs.AFTERNOON}.`,
}

/** Các ca đã quá giờ nhận đặt của ngày đang chọn; chỉ có khi ngày đó là hôm nay. */
export function closedShifts(date: string, now = new Date()): Shift[] {
  if (date !== vnDate(now)) return []
  return (Object.keys(shiftCutoffs) as Shift[]).filter(
    (shift) => now.getTime() >= Date.parse(`${date}T${shiftCutoffs[shift]}:00+07:00`),
  )
}

/** Câu báo dưới ô chọn ca; không ca nào bị khóa thì trả null. */
export function closedShiftNotice(date: string, now = new Date()) {
  const closed = closedShifts(date, now)
  if (closed.length > 1) return 'Hôm nay đã hết giờ nhận đặt cả hai ca. Hãy chọn ngày khác.'
  return closed.length ? cutoffNotices[closed[0]] : null
}

/** Đổi ngày thì bỏ ca đang chọn nếu ca đó của ngày mới đã quá giờ nhận đặt. */
export const shiftAfterDate = (date: string, shift: Shift | null) =>
  shift && closedShifts(date).includes(shift) ? null : shift

/** Chặn ngày đã qua và ca hôm nay đã quá giờ nhận đặt. */
export function pastSlotProblem(date: string, shift: Shift | null, now = new Date()) {
  if (date < vnDate(now)) return 'Ngày này đã qua. Hãy chọn từ hôm nay trở đi.'
  const closed = closedShifts(date, now)
  if (closed.length > 1) return closedShiftNotice(date, now)
  return shift && closed.includes(shift) ? `${cutoffNotices[shift]} Hãy chọn khung giờ hoặc ngày khác.` : null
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
