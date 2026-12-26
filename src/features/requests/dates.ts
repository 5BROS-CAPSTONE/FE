import type { Shift } from './types'

const zone = 'Asia/Ho_Chi_Minh'
const dayMs = 86_400_000

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD, cộng thêm `days` ngày. */
export const vnDate = (now: Date, days = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(now.getTime() + days * dayMs))

const shiftEnds: Record<Shift, string> = { MORNING: '11:00', AFTERNOON: '18:00' }

/** Chỉ chặn ngày hoặc khung giờ đã qua; hôm nay vẫn đặt được khi khung giờ chưa hết. */
export function pastSlotProblem(date: string, shift: Shift | null, now = new Date()) {
  const today = vnDate(now)
  if (date < today) return 'Ngày này đã qua. Hãy chọn từ hôm nay trở đi.'
  const ended = date === today && !!shift && now.getTime() >= Date.parse(`${date}T${shiftEnds[shift]}:00+07:00`)
  return ended ? 'Khung giờ này của hôm nay đã qua. Hãy chọn khung giờ hoặc ngày khác.' : null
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
