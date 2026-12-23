const zone = 'Asia/Ho_Chi_Minh'
const dayMs = 86_400_000

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD, cộng thêm `days` ngày. */
export const vnDate = (now: Date, days = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(now.getTime() + days * dayMs))

/** Khách phải đặt trước ít nhất 2 ngày. */
export const earliestMissionDate = (now = new Date()) => vnDate(now, 2)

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
