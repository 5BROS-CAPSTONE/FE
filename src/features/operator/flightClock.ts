import { daysBetween } from '@/features/drones/repairCalendar'
import { formatDay, vnDate } from '@/features/requests/dates'
import type { FlightLog, PreflightCheck } from '@/features/requests/types'
import { readingMinutes } from './preflight'

const minuteMs = 60_000

/** Tên ngày ngắn cho thẻ chuyến bay. */
export function dayName(date: string, now: Date) {
  const away = daysBetween(vnDate(now), date)
  if (away === 0) return 'Hôm nay'
  if (away === 1) return 'Ngày mai'
  if (away === -1) return 'Hôm qua'
  return formatDay(date).slice(0, 5)
}

export const spell = (minutes: number) => {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return [hours && `${hours} giờ`, (rest || !hours) && `${rest} phút`].filter(Boolean).join(' ')
}

/** Con số lớn cạnh drone: còn bao lâu tới giờ cất cánh, đã bay bao lâu, hoặc bay hết bao lâu. */
export function flightClock(log: FlightLog, now: Date): { label: string; value: string } | null {
  if (log.status === 'PLANNED') {
    const days = daysBetween(vnDate(now), log.date)
    if (days > 0) return { label: 'Ngày bay còn', value: `${days} ngày` }
    if (days < 0) return { label: 'Đã qua ngày bay', value: `${-days} ngày` }
    const minutes = Math.floor((Date.parse(`${log.date}T${log.start}:00+07:00`) - +now) / minuteMs)
    return minutes >= 0
      ? { label: 'Đến giờ cất cánh', value: spell(minutes) }
      : { label: 'Quá giờ cất cánh', value: spell(-minutes) }
  }
  if (log.status === 'IN_FLIGHT') {
    const start = Date.parse(log.takeoffAt ?? `${log.date}T${log.start}:00+07:00`)
    const seconds = Math.max(0, Math.floor(((log.safeAt ? Date.parse(log.safeAt) : +now) - start) / 1000))
    const two = (value: number) => String(value).padStart(2, '0')
    return {
      label: log.safeAt ? 'Thời gian bay' : 'Đang bay được',
      value: `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`,
    }
  }
  return log.execution ? { label: 'Thời gian bay', value: spell(log.execution.minutes) } : null
}

/** Số đo còn dùng được bao lâu, kèm phần còn lại theo % để vẽ thanh. */
export function readingLeft(check: PreflightCheck, now: Date) {
  const left = Math.max(0, (Date.parse(check.validUntil ?? '') || 0) - +now)
  return { minutes: Math.ceil(left / minuteMs), share: Math.min(100, (left / (readingMinutes * minuteMs)) * 100) }
}
