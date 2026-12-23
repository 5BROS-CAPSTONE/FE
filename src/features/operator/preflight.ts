import { flightEstimate, isStale, sampleAssessment } from '@/features/manager/planning'
import type { FlightLog, MissionTicket, PreflightCheck, RequestsData } from '@/features/requests/types'

/** Số đo pin và thời tiết chỉ dùng được trong 30 phút, theo cấu hình mẫu của prototype C5. */
export const readingMinutes = 30
const plannedShare = 0.7
const warningShare = 0.7
const minimumReserve = 10
const normalReserve = 25

export const safetyActions = [
  'Giảm tải trọng mỗi lượt',
  'Thu hẹp diện tích lượt này',
  'Giới hạn tốc độ bay',
  'Quay về sớm hơn khi pin giảm',
]

/** Phần thông số drone cần cho kiểm tra trước bay, lấy từ UAV Profile. */
export interface FlightDrone {
  name: string
  model: string
  /** Mã các pin đang gắn. */
  batteries: string[]
  maxFlightTimeMin: number
  maxWindMs: number
  minTempC: number
  maxTempC: number
}

export interface Readings {
  /** Phần trăm theo đúng thứ tự pin của drone. */
  batteries: number[]
  wind: number
  rain: boolean
  temperature: number | null
}

const text = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

/** Đánh giá mẫu theo prototype: luật cứng, rồi ngân sách năng lượng của một lượt pin. Thay bằng DSS thật khi có. */
export function evaluate(
  data: RequestsData,
  ticket: MissionTicket,
  log: FlightLog,
  drone: FlightDrone,
  { batteries, wind, rain, temperature }: Readings,
): Pick<
  PreflightCheck,
  'result' | 'neededMin' | 'availableMin' | 'reservePct' | 'blocks' | 'warnings' | 'fixes' | 'factors'
> {
  const { airborne } = flightEstimate(data, ticket, log)
  const turns = Math.max(1, Math.ceil(airborne / (drone.maxFlightTimeMin * plannedShare)))
  const windFactor = 1 + 0.045 * Math.max(0, wind - 3)
  const heatFactor = temperature === null ? 1 : temperature > 35 ? 1.06 : temperature < 10 ? 1.08 : 1
  const weakest = Math.min(...batteries)
  const available = (weakest / 100) * drone.maxFlightTimeMin
  const needed = (airborne / turns) * windFactor * heatFactor
  const reserve = available > 0 ? Math.round(((available - needed) / available) * 100) : -100

  const windLimit = drone.maxWindMs
  const windWarning = windLimit * warningShare
  const tooHot = temperature !== null && (temperature < drone.minTempC || temperature > drone.maxTempC)
  const blocks = [
    wind >= windLimit && `Gió ${text(wind)} m/s chạm hoặc vượt giới hạn ${text(windLimit)} m/s của drone.`,
    rain && 'Đang mưa.',
    tooHot && `Nhiệt độ ${text(temperature)} °C ngoài khoảng ${drone.minTempC}–${drone.maxTempC} °C của drone.`,
    reserve < minimumReserve && `Mức dự trữ ${reserve}% thấp hơn mức tối thiểu ${minimumReserve}%.`,
  ].filter((item) => item !== false)
  const warnings = blocks.length
    ? []
    : [
        wind >= windWarning && `Gió ${text(wind)} m/s nằm trong vùng cảnh báo, từ ${text(windWarning)} m/s.`,
        reserve < normalReserve && `Mức dự trữ ${reserve}% thấp hơn ngưỡng ${normalReserve}%.`,
        sampleAssessment({ ...log, conditional: null }) === 'Bay có điều kiện' &&
          'Đánh giá lúc lập kế hoạch đã là bay có điều kiện.',
      ].filter((item) => item !== false)
  const fixes = [
    wind >= windWarning && 'Chờ gió giảm rồi đo lại.',
    rain && 'Chờ tạnh mưa rồi đo lại.',
    reserve < normalReserve && 'Sạc hoặc thay pin, giảm tải trọng rồi đo lại.',
    blocks.length > 0 && 'Không khắc phục được thì báo không cất cánh để Manager xếp lại lịch.',
  ].filter((item) => item !== false)
  return {
    result: blocks.length ? 'NO_FLY' : warnings.length ? 'DEGRADED' : 'FLY',
    neededMin: Math.round(needed),
    availableMin: Math.round(available),
    reservePct: reserve,
    blocks,
    warnings,
    fixes,
    factors: [
      windFactor > 1 ? `Gió: cần thêm khoảng ${Math.round((windFactor - 1) * 100)}% năng lượng` : 'Gió: ảnh hưởng nhỏ',
      `Pin yếu nhất: ${drone.batteries[batteries.indexOf(weakest)]} còn ${text(weakest)}%`,
      temperature === null
        ? 'Nhiệt độ: chưa đo, tính theo mức bình thường'
        : heatFactor > 1
          ? `Nhiệt độ: tiêu hao thêm khoảng ${Math.round((heatFactor - 1) * 100)}%`
          : 'Nhiệt độ: bình thường',
      `Kế hoạch: ${airborne} phút bay, chia ${turns} lượt pin`,
      `Dự trữ: tối thiểu ${minimumReserve}%, bay bình thường từ ${normalReserve}%`,
    ],
  }
}

/** Lần kiểm tra gần nhất của đúng Operator trên đúng phiên bản kế hoạch, kể cả khi đã hết hạn. */
export function latestCheck(ticket: MissionTicket, log: FlightLog): PreflightCheck | null {
  const check = log.checks?.[0]
  return check && check.planVersion === log.version && check.operator === log.operator && !isStale(ticket, log)
    ? check
    : null
}

export const isExpired = (check: PreflightCheck, now: Date) => !check.validUntil || Date.parse(check.validUntil) < +now

export function currentCheck(ticket: MissionTicket, log: FlightLog, now: Date) {
  const check = latestCheck(ticket, log)
  return check && !isExpired(check, now) ? check : null
}
