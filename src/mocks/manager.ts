import { vnDate } from '@/features/requests/dates'
import type {
  AppNotification,
  FlightExecution,
  FlightLog,
  HistoryEntry,
  MissionTerms,
  MissionTicket,
  MissionType,
  OverrideCase,
  Station,
  TicketStatus,
} from '@/features/requests/types'
import { managers, operators as sampleOperators } from './staff'

// Dữ liệu mẫu cho các màn Manager, lấy theo prototype C2, C5, S9 và M3 của nhóm.

export const flightLog = (
  value: Pick<FlightLog, 'operator' | 'date' | 'start' | 'end' | 'droneId' | 'status'> & Partial<FlightLog>,
): FlightLog => ({
  number: 1,
  mode: 'ON_SITE',
  stationId: '',
  takeoff: 'west',
  landing: 'south',
  version: 1,
  requirement: 1,
  history: [],
  conditional: null,
  returned: null,
  cancelReason: '',
  landed: null,
  ...value,
})

const titles: Record<MissionType, string> = { SPRAY: 'Phun thuốc', FERTILIZE: 'Bón phân', SURVEY: 'Khảo sát' }
const fieldNames: Record<string, string> = { 'CD-005': 'Tân Lập A', 'CD-007': 'Lô 2 Phước Thiền' }

const fieldAreas: Record<string, number> = { 'CD-005': 6.3, 'CD-007': 9.4 }

/** Operator ghi sau chuyến bay; diện tích mặc định là cả cánh đồng. */
const executed = (type: MissionType, areaHa: number, minutes: number, extra: Partial<FlightExecution> = {}) => ({
  execution: {
    areaHa,
    minutes,
    summary: `${titles[type]} đủ vùng yêu cầu.`,
    stopReason: '',
    battery: '34%',
    material:
      type === 'SPRAY'
        ? `${Math.round(areaHa * 12)} L dung dịch`
        : type === 'FERTILIZE'
          ? `${Math.round(areaHa * 16)} kg phân`
          : '',
    evidence: 'Ảnh sau bay và nhật ký bay',
    ...extra,
  },
})

const trails: Partial<Record<TicketStatus, TicketStatus[]>> = {
  UNDER_REVIEW: ['SUBMITTED', 'UNDER_REVIEW'],
  IN_PROGRESS: ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS'],
  CLOSED: ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  REJECTED: ['SUBMITTED', 'UNDER_REVIEW', 'REJECTED'],
  CANCELLED: ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS', 'CANCELLED'],
}
const trailLabels: Partial<Record<TicketStatus, string>> = {
  SUBMITTED: 'Khách gửi phiếu',
  UNDER_REVIEW: 'Manager mở phiếu',
  IN_PROGRESS: 'Manager tiếp nhận',
  RESOLVED: 'Xác nhận kết quả và giao khách',
  CLOSED: 'Khách đồng ý và đóng phiếu',
  REJECTED: 'Manager từ chối',
  CANCELLED: 'Manager hủy phiếu',
}

interface MissionSeeds {
  now: Date
  manager: string
  /** Người thay cho Operator đầu danh sách mẫu. */
  operator: string
  expert: string
  customers: Record<string, string>
}

/** Nhiệm vụ của các khách khác: đủ tình huống cho Manager và đủ lịch sử cho báo cáo. */
export function moreMissions({ now, manager, operator, expert, customers }: MissionSeeds): MissionTicket[] {
  const operators = [operator, ...sampleOperators.slice(1)]
  const [farmer, cooperative] = Object.keys(customers)
  const moment = (days: number, clock: string) => `${vnDate(now, days)}T${clock}:00+07:00`
  /** Lệch vài phút so với lúc mở, để số đo mẫu còn hiệu lực. */
  const around = (minutes: number) => new Date(+now + minutes * 60_000).toISOString()
  const build = (
    code: string,
    type: MissionType,
    customerId: string,
    status: TicketStatus,
    /** Số ngày so với hôm nay: ngày gửi phiếu và ngày bay. */
    [sent, flown]: [number, number],
    extra: Partial<MissionTicket> = {},
  ): MissionTicket => {
    const fieldId = customerId === farmer ? 'CD-005' : 'CD-007'
    const terms: MissionTerms = {
      type,
      fieldId,
      date: vnDate(now, flown),
      shift: 'MORNING',
      crop: type === 'SURVEY' ? '' : 'Lúa',
      purpose: type === 'SPRAY' ? 'Phòng rầy nâu' : type === 'FERTILIZE' ? 'Bón thúc' : 'Ghi nhận tình trạng cây trồng',
      sprayVolumeL: type === 'SPRAY' ? '100' : '',
      fertilizerMassKg: type === 'FERTILIZE' ? '150' : '',
      output: type === 'SURVEY' ? 'Ảnh tổng quan vùng' : '',
      summary: `${titles[type]} trên ${fieldNames[fieldId]}.`,
    }
    const history: HistoryEntry[] = (trails[status] ?? [status]).map((step, index) => ({
      // Các bước sau khi bay xong lấy theo ngày bay.
      at:
        step === 'RESOLVED' || step === 'CLOSED'
          ? moment(flown, index === 3 ? '15:00' : '17:00')
          : moment(sent, `${String(8 + index).padStart(2, '0')}:00`),
      actor: step === 'SUBMITTED' || step === 'CLOSED' ? customers[customerId] : manager,
      label: trailLabels[step] ?? '',
      status: step,
    }))
    const accepted = history.some((entry) => entry.status === 'IN_PROGRESS')
    const ended = ['CLOSED', 'REJECTED', 'CANCELLED'].includes(status)
    return {
      code,
      title: `${titles[type]} ${fieldNames[fieldId]}`,
      customerId,
      status,
      terms,
      manager,
      accepted,
      assignee: ended ? null : 'manager',
      handler: manager,
      version: 1,
      pending: null,
      requested: '',
      changes: [],
      cancelRequest: null,
      cancelReason: status === 'CANCELLED' ? 'Khách đổi kế hoạch mùa vụ' : '',
      results:
        status === 'CLOSED'
          ? [{ text: 'Đã hoàn thành theo yêu cầu.', actor: manager, at: moment(flown, '15:00') }]
          : [],
      logs: [],
      planDraft: null,
      history,
      messages: [],
      submittedAt: history[0].at,
      updatedAt: history[history.length - 1].at,
      ...extra,
    }
  }
  const log = (days: number, value: Omit<Parameters<typeof flightLog>[0], 'date'>) =>
    flightLog({ date: vnDate(now, days), ...value })
  const flown = (
    days: number,
    operator: string,
    droneId: string,
    type: MissionType,
    areaHa: number,
    extra: Partial<FlightLog> = {},
  ) => [
    log(days, {
      operator,
      droneId,
      status: 'COMPLETED',
      start: '07:10',
      end: '08:25',
      landed: { stationId: null, place: 'Bờ nam cánh đồng', at: moment(days, '08:20'), receivedAt: null },
      ...executed(type, areaHa, 70),
      ...extra,
    }),
  ]

  /** Phiếu Manager đã giao cho Expert xem; `opinion` có nghĩa là Expert đã trả lại. */
  const consulted = (ticket: MissionTicket, note: string, opinion = ''): MissionTicket => {
    const step = (clock: string, actor: string, label: string) => ({
      at: moment(-1, clock),
      actor,
      label,
      status: ticket.status,
    })
    return {
      ...ticket,
      handler: opinion ? manager : expert,
      history: [
        ...ticket.history,
        step('09:40', manager, `Giao phiếu cho ${expert}`),
        ...(opinion ? [step('11:15', expert, 'Expert gửi ý kiến và trả Manager')] : []),
      ],
      messages: [
        { at: moment(-1, '09:40'), actor: manager, text: note, internal: true },
        ...(opinion ? [{ at: moment(-1, '11:15'), actor: expert, text: opinion, internal: true }] : []),
      ],
      updatedAt: moment(-1, opinion ? '11:15' : '09:40'),
    }
  }

  return [
    consulted(
      build('S8-030', 'SPRAY', cooperative, 'UNDER_REVIEW', [-2, 4]),
      'Ruộng sát hàng cây và khu dân cư. Nhờ anh/chị xem có cần thu hẹp vùng phun hay giới hạn tốc độ không.',
    ),
    consulted(
      build('S8-029', 'FERTILIZE', farmer, 'IN_PROGRESS', [-3, 5]),
      'Khách muốn bón 150 kg trong một buổi. Nhờ xem chia mấy chuyến thì an toàn.',
      'Nên chia ít nhất 9 lượt với T20P để tải mỗi lượt dưới 90% tải tối đa.',
    ),
    build('S8-028', 'FERTILIZE', farmer, 'IN_PROGRESS', [-4, 1], {
      logs: [log(1, { operator, droneId: 'd-t20p-1', start: '07:10', end: '08:40', status: 'PLANNED' })],
    }),
    build('S8-027', 'SURVEY', cooperative, 'IN_PROGRESS', [-5, 0], {
      logs: [log(0, { operator, droneId: 'd-t20p-2', start: '09:20', end: '10:35', status: 'PLANNED' })],
    }),
    build('S8-020', 'FERTILIZE', cooperative, 'UNDER_REVIEW', [-1, 6]),
    build('S8-017', 'SPRAY', farmer, 'IN_PROGRESS', [-6, 0], {
      logs: [log(0, { operator: operators[1], droneId: 'd-t25-1', start: '06:00', end: '07:20', status: 'IN_FLIGHT' })],
    }),
    build('S8-016', 'SPRAY', cooperative, 'IN_PROGRESS', [-5, 0], {
      logs: [
        log(0, {
          operator: operators[0],
          droneId: 'd-t20p-1',
          start: '07:10',
          end: '09:00',
          status: 'PLANNED',
          conditional: {
            reason: 'Gió gần ngưỡng cho phép. Đề nghị giảm tải trọng và giới hạn tốc độ bay.',
            at: around(-8),
            status: 'PENDING',
            response: '',
          },
          checks: [
            {
              at: around(-10),
              result: 'DEGRADED',
              neededMin: 11,
              availableMin: 14,
              reservePct: 21,
              planVersion: 1,
              operator,
              validUntil: around(20),
              inputs: [
                ['Gió', '5,4 m/s'],
                ['PIN-T20P-01', '88%'],
                ['Nhiệt độ', '29 °C'],
                ['Mưa', 'Không'],
              ],
              blocks: [],
              warnings: ['Gió 5,4 m/s nằm trong vùng cảnh báo, từ 4,2 m/s.', 'Mức dự trữ 21% thấp hơn ngưỡng 25%.'],
              actions: ['Giảm tải trọng mỗi lượt', 'Giới hạn tốc độ bay'],
            },
            {
              at: around(-35),
              result: 'NO_FLY',
              neededMin: 13,
              availableMin: 14,
              reservePct: 7,
              inputs: [
                ['Gió', '7,3 m/s'],
                ['PIN-T20P-01', '88%'],
                ['Nhiệt độ', '28 °C'],
                ['Mưa', 'Không'],
              ],
              blocks: ['Gió 7,3 m/s vượt giới hạn 6 m/s của drone.'],
              warnings: [],
              actions: [],
            },
          ],
        }),
      ],
    }),
    build('S8-015', 'FERTILIZE', farmer, 'IN_PROGRESS', [-7, 4], {
      logs: [
        log(4, {
          operator: operators[2],
          droneId: 'd-t20p-2',
          start: '09:20',
          end: '10:50',
          status: 'PLANNED',
          returned: {
            reason: 'Đường vào ruộng đang sửa, chưa đưa được thiết bị tới điểm cất cánh.',
            at: moment(0, '07:30'),
          },
        }),
      ],
    }),
    build('S8-014', 'SURVEY', cooperative, 'IN_PROGRESS', [-8, -1], {
      logs: [
        log(-1, {
          operator: operators[0],
          droneId: 'd-t20p-3',
          start: '07:10',
          end: '08:25',
          status: 'COMPLETED',
          mode: 'FROM_STATION',
          stationId: 'ST-001',
          takeoff: '',
          landing: 'station:ST-001',
          landed: { stationId: 'ST-001', place: 'Trạm An Bình', at: moment(-1, '08:22'), receivedAt: null },
          ...executed('SURVEY', 9.1, 68, { summary: 'Khảo sát đủ vùng, trừ dải sát hàng cây phía đông.' }),
          incidents: [
            {
              type: 'Thiết bị',
              severe: false,
              at: moment(-1, '07:42'),
              details: 'Mất tín hiệu định vị khoảng 10 giây gần hàng cây phía đông.',
              action: 'Nâng độ cao và bỏ qua dải sát hàng cây.',
              result: 'Tín hiệu ổn định lại, bay tiếp bình thường.',
            },
          ],
        }),
      ],
    }),
    build('S8-013', 'SURVEY', farmer, 'IN_PROGRESS', [-4, 5], {
      cancelRequest: {
        reason: 'Ruộng vừa gặt xong nên chưa cần khảo sát.',
        at: moment(-1, '16:10'),
        status: 'PENDING',
        response: '',
      },
    }),
    build('S8-012', 'SPRAY', farmer, 'CLOSED', [-13, -9], {
      logs: flown(-9, operators[1], 'd-t20p-1', 'SPRAY', fieldAreas['CD-005']),
    }),
    build('S8-011', 'FERTILIZE', cooperative, 'CLOSED', [-15, -11], {
      logs: flown(-11, operators[0], 'd-t20p-2', 'FERTILIZE', fieldAreas['CD-007']),
    }),
    build('S8-010', 'SPRAY', cooperative, 'CANCELLED', [-17, -12]),
    build('S8-009', 'SURVEY', farmer, 'CLOSED', [-19, -15], {
      logs: flown(-15, operators[2], 'd-t20p-3', 'SURVEY', fieldAreas['CD-005']),
    }),
    build('S8-008', 'SPRAY', farmer, 'CLOSED', [-22, -18], {
      logs: [
        ...flown(-18, operators[1], 'd-t25-1', 'SPRAY', 2.4, {
          status: 'ABORTED',
          ...executed('SPRAY', 2.4, 28, {
            summary: 'Phun được phần phía bắc rồi dừng.',
            stopReason: 'Gió giật vượt giới hạn của drone.',
          }),
          incidents: [
            {
              type: 'Thời tiết',
              severe: false,
              at: moment(-18, '07:36'),
              details: 'Gió giật tăng nhanh khi đang phun hàng thứ sáu.',
              action: 'Dừng phun và cho drone quay về điểm hạ cánh.',
              result: 'Hạ cánh an toàn, không hư hỏng.',
            },
          ],
        }),
        ...flown(-17, operators[1], 'd-t25-1', 'SPRAY', 3.9, { number: 2 }),
      ],
    }),
    build('S8-007', 'FERTILIZE', cooperative, 'CLOSED', [-24, -20], {
      logs: flown(-20, operators[3], 'd-t20p-1', 'FERTILIZE', fieldAreas['CD-007']),
    }),
    build('S8-006', 'SURVEY', cooperative, 'REJECTED', [-26, -21]),
    build('S8-005', 'SPRAY', farmer, 'CLOSED', [-29, -25], {
      logs: flown(-25, operators[0], 'd-t20p-2', 'SPRAY', fieldAreas['CD-005']),
    }),
    build('S8-004', 'SPRAY', cooperative, 'CLOSED', [-31, -27], {
      logs: flown(-27, operators[0], 'd-t20p-1', 'SPRAY', fieldAreas['CD-007']),
    }),
    build('S8-003', 'FERTILIZE', farmer, 'CLOSED', [-34, -30], {
      logs: flown(-30, operators[2], 'd-t20p-3', 'FERTILIZE', fieldAreas['CD-005']),
    }),
    build('S8-002', 'SURVEY', cooperative, 'CLOSED', [-37, -33], {
      logs: flown(-33, operators[1], 'd-t20p-2', 'SURVEY', fieldAreas['CD-007']),
    }),
    build('S8-001', 'SPRAY', farmer, 'CLOSED', [-40, -36], {
      logs: flown(-36, operators[0], 'd-t20p-1', 'SPRAY', fieldAreas['CD-005']),
    }),
  ]
}

/** Việc vừa xảy ra trên các phiếu mẫu, khớp với trạng thái của chúng. */
export function seedStaffNotifications(
  now: Date,
  manager: string,
  operator: string,
  expert: string,
): AppNotification[] {
  const item = (code: string, clock: string, days: number, text: string, extra: Partial<AppNotification> = {}) => ({
    id: `TB-NV-${code}`,
    customerId: '',
    staff: manager,
    kind: 'mission' as const,
    code,
    text,
    at: `${vnDate(now, days)}T${clock}:00+07:00`,
    read: false,
    ...extra,
  })
  return [
    item('S8-027', '15:00', -1, 'Bạn được giao chuyến 1.', { log: 1, staff: operator }),
    item('S8-030', '09:40', -1, `${manager} giao phiếu này cho bạn.`, { staff: expert }),
    item('S8-028', '15:20', -1, 'Bạn được giao chuyến 1.', { log: 1, staff: operator }),
    item('S8-015', '07:30', 0, 'Operator báo chuyến 1 không cất cánh.', { log: 1 }),
    item('S8-016', '06:40', 0, 'Operator xin bay có điều kiện chuyến 1.', { log: 1 }),
    item('S8-013', '16:10', -1, 'Khách xin hủy phiếu, chờ bạn duyệt.'),
    item('S8-014', '08:22', -1, 'Chuyến 1 đã bay xong, drone chờ tiếp nhận ở trạm.', { log: 1, read: true }),
  ]
}

export function seedStations(manager: string): Station[] {
  const created = (day: string, points: number) => ({
    at: `2026-11-${day}T14:30:00+07:00`,
    actor: managers[1],
    text: `Tạo trạm với ${points} điểm hạ cánh.`,
  })
  return [
    {
      id: 'ST-001',
      name: 'Trạm An Bình',
      address: 'Ấp 3, xã An Bình, Long Thành',
      position: [106.9462, 10.7935],
      radiusKm: 5,
      capacity: 5,
      chargePorts: 6,
      hours: '05:30–18:30',
      contact: 'Lê Văn Bình',
      phone: '0900 000 101',
      note: '',
      active: true,
      points: [
        { code: 'P1', name: 'Bãi đáp chính', position: [106.9463, 10.7936], use: 'BOTH', active: true },
        { code: 'P2', name: 'Bãi đáp phụ (bờ kênh)', position: [106.9458, 10.793], use: 'LANDING', active: true },
      ],
      history: [
        { at: '2026-11-15T16:40:00+07:00', actor: manager, text: 'Đổi bán kính phục vụ từ 4 km thành 5 km.' },
        created('01', 2),
      ],
    },
    {
      id: 'ST-002',
      name: 'Trạm Phú Hòa',
      address: 'Ấp 1, xã Tân Lập, Long Thành',
      position: [106.9581, 10.7782],
      radiusKm: 4,
      capacity: 4,
      chargePorts: 4,
      hours: '06:00–18:00',
      contact: 'Trần Thị Hòa',
      phone: '0900 000 102',
      note: '',
      active: true,
      points: [{ code: 'P1', name: 'Bãi đáp chính', position: [106.9582, 10.7783], use: 'BOTH', active: true }],
      history: [created('05', 1)],
    },
    {
      id: 'ST-003',
      name: 'Trạm Phước Thiền',
      address: 'Xã Phước Thiền, Nhơn Trạch',
      position: [106.9668, 10.7951],
      radiusKm: 3,
      capacity: 3,
      chargePorts: 2,
      hours: '06:00–17:00',
      contact: '',
      phone: '',
      note: 'Tạm ngưng để sửa hệ thống điện.',
      active: false,
      points: [{ code: 'P1', name: 'Bãi đáp chính', position: [106.9669, 10.7952], use: 'BOTH', active: true }],
      history: [created('08', 1)],
    },
  ]
}

const inputs = (
  battery: string,
  health: string,
  payload: string,
  wind: string,
  distance: string,
  temperature: string,
): OverrideCase['inputs'] => [
  ['Mức pin', battery],
  ['Sức khỏe pin', health],
  ['Tải trọng', payload],
  ['Khoảng cách bay', distance],
  ['Tốc độ gió', wind],
  ['Nhiệt độ', temperature],
]
const windRule = (wind: string, passed: boolean) => ({
  code: 'HR-WIND-01',
  name: 'Gió vượt giới hạn dòng drone',
  passed,
  detail: `${wind} so với tối đa 6,0 m/s`,
})
const healthRule = (health: string, passed: boolean) => ({
  code: 'SR-SOH-01',
  name: 'Sức khỏe pin suy giảm',
  passed,
  detail: `${health} so với tối thiểu 80%`,
})
const payloadRule = (payload: string, passed: boolean) => ({
  code: 'SR-PAY-02',
  name: 'Tải trọng gần giới hạn',
  passed,
  detail: `${payload} so với 90% tải tối đa`,
})

export const seedOverrides = (): OverrideCase[] => [
  {
    code: 'DSS-0031',
    type: 'SPRAY',
    fieldName: 'Cánh đồng số 3',
    day: '2026-12-03',
    kind: 'OVERRIDE',
    recommended: 'DEGRADED',
    decided: 'Duyệt bay, không áp dụng hành động có điều kiện',
    reason: 'Pin mới thay, đo lại sức khỏe pin được 85%.',
    outcome: 'Bay xong, an toàn',
    label: 'Nên bay',
    score: '0,71',
    threshold: { code: 'TH-SPRAY', version: 2 },
    inputs: inputs('92%', '78%', '19 kg', '5,1 m/s', '2,4 km', '31 °C'),
    rules: [windRule('5,1 m/s', true), healthRule('78%', false), payloadRule('19 kg', false)],
    review: null,
  },
  {
    code: 'DSS-0029',
    type: 'SPRAY',
    fieldName: 'Tân Lập A',
    day: '2026-11-30',
    kind: 'BLOCK',
    recommended: 'NO_FLY',
    decided: 'Chặn',
    reason: 'Gió vượt giới hạn cứng.',
    outcome: 'Không bay',
    score: '0,18',
    threshold: { code: 'TH-SPRAY', version: 1 },
    inputs: inputs('95%', '91%', '16 kg', '7,2 m/s', '1,8 km', '29 °C'),
    rules: [windRule('7,2 m/s', false), healthRule('91%', true), payloadRule('16 kg', true)],
    review: null,
  },
  {
    code: 'DSS-0027',
    type: 'FERTILIZE',
    fieldName: 'Lô 2 Phước Thiền',
    day: '2026-11-28',
    kind: 'OVERRIDE',
    recommended: 'FLY',
    decided: 'Hủy',
    reason: 'Khách báo có người đang làm việc trong ruộng.',
    outcome: 'Không bay',
    score: '0,88',
    threshold: { code: 'TH-DEFAULT', version: 1 },
    inputs: inputs('97%', '93%', '15 kg', '3,4 m/s', '3,1 km', '28 °C'),
    rules: [windRule('3,4 m/s', true), healthRule('93%', true)],
    review: null,
  },
  {
    code: 'DSS-0022',
    type: 'SPRAY',
    fieldName: 'Tân Lập A',
    day: '2026-11-21',
    kind: 'OVERRIDE',
    recommended: 'NO_FLY',
    decided: 'Duyệt bay',
    reason: 'Đã giảm tải và chia thành hai chuyến.',
    outcome: 'Dừng giữa chừng',
    label: 'Không nên bay',
    score: '0,36',
    threshold: { code: 'TH-SPRAY', version: 1 },
    inputs: inputs('81%', '80%', '19 kg', '5,6 m/s', '2,2 km', '33 °C'),
    rules: [windRule('5,6 m/s', true), healthRule('80%', true), payloadRule('19 kg', false)],
    review: null,
  },
  {
    code: 'DSS-0018',
    type: 'SURVEY',
    fieldName: 'Lô 2 Phước Thiền',
    day: '2026-11-14',
    kind: 'BLOCK',
    recommended: 'NO_FLY',
    decided: 'Chặn',
    reason: 'Dông trong khung giờ bay.',
    outcome: 'Không bay',
    score: '0,12',
    threshold: { code: 'TH-DEFAULT', version: 1 },
    inputs: inputs('90%', '88%', '0 kg', '8,0 m/s', '2,9 km', '27 °C'),
    rules: [windRule('8,0 m/s', false), healthRule('88%', true)],
    review: null,
  },
]
