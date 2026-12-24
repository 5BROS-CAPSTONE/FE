import { vnDate } from '@/features/requests/dates'
import { flightLog, moreMissions, seedOverrides, seedStaffNotifications, seedStations } from './manager'
import { seedPolicy } from './policy'
import { experts, managers, operators } from './staff'
import type { Point } from '@/features/operations/geometry'
import type {
  FieldRecord,
  FieldTicket,
  MissionTerms,
  MissionTicket,
  RequestsData,
  TicketStatus,
} from '@/features/requests/types'

// Dữ liệu mẫu lấy từ prototype S7, S8 và C2 của nhóm. Khi nối API thì bỏ file này,
// các luật và màn hình trong src/features/requests giữ nguyên.
export const otherCustomerId = 'KH-0412'
const otherCustomer = 'Lê Thị Mai'
const cooperative = { id: 'KH-0377', name: 'HTX Phước Thiền', phone: '0900 000 377' }
const otherManager = managers[1]

/** Bản vẽ trong prototype dùng pixel; quy về WGS84 quanh Long Thành, 1 pixel khoảng 2,71 m. */
const at = (x: number, y: number): Point => [
  Number((106.95 + (x - 250) * 2.478e-5).toFixed(7)),
  Number((10.79 - (y - 110) * 2.451e-5).toFixed(7)),
]
const shape = (text: string) => text.split(' ').map((pair) => at(...(pair.split(',').map(Number) as [number, number])))
const time = (day: string, clock: string) => `2026-${day}T${clock}:00+07:00`

export function seedRequests(
  customerId: string,
  customer: string,
  now = new Date(),
  manager = managers[0],
  operator = operators[0],
  expert = experts[0],
): RequestsData {
  const address = 'Ấp 3, xã An Bình, Long Thành'
  const fields: FieldRecord[] = [
    {
      id: 'CD-001',
      customerId,
      name: 'Cánh đồng số 3',
      areaHa: 8,
      address,
      polygon: shape('60,50 190,40 205,120 75,135'),
      pin: null,
      active: true,
    },
    {
      id: 'CD-002',
      customerId,
      name: 'Cánh đồng số 5',
      areaHa: 5.2,
      address,
      polygon: shape('240,60 330,55 340,130 250,135'),
      pin: null,
      active: true,
    },
    {
      id: 'CD-003',
      customerId,
      name: 'Ruộng sau nhà',
      areaHa: 1.5,
      address,
      polygon: [],
      pin: at(425, 90),
      active: true,
    },
    {
      id: 'CD-004',
      customerId,
      name: 'Ruộng cũ ven đường',
      areaHa: 2,
      address: 'QL51, xã An Bình',
      polygon: [],
      pin: at(395, 175),
      active: false,
    },
    {
      id: 'CD-005',
      customerId: otherCustomerId,
      name: 'Cánh đồng Tân Lập A',
      areaHa: 6.3,
      address: 'Xã Tân Lập, Long Thành',
      polygon: shape('100,210 260,200 280,300 110,320'),
      pin: null,
      active: true,
    },
    {
      id: 'CD-006',
      customerId: cooperative.id,
      name: 'Lô 1 Phước Thiền',
      areaHa: 12,
      address: 'Xã Phước Thiền, Nhơn Trạch',
      polygon: shape('330,220 500,215 510,340 340,350'),
      pin: null,
      active: false,
    },
    {
      id: 'CD-007',
      customerId: cooperative.id,
      name: 'Lô 2 Phước Thiền',
      areaHa: 9.4,
      address: 'Xã Phước Thiền, Nhơn Trạch',
      polygon: shape('540,60 660,55 670,150 550,165'),
      pin: null,
      active: true,
    },
  ]

  const proposal = { name: '', address: '', polygon: [], kmlName: '', areaHa: '', note: '', reason: '' }
  const fieldTicket = (
    value: Pick<FieldTicket, 'code' | 'title' | 'action' | 'fieldId' | 'status' | 'history'> & Partial<FieldTicket>,
  ): FieldTicket => ({
    customerId,
    proposal: { ...proposal, areaMode: 'AREA' },
    manager: null,
    accepted: false,
    assignee: null,
    handler: value.manager ?? null,
    done: '',
    needPhase: null,
    needs: '',
    decisionReason: '',
    reopenReason: '',
    result: '',
    resultVersion: 0,
    messages: [],
    submittedAt: value.history[0].at,
    updatedAt: value.history[value.history.length - 1].at,
    ...value,
  })
  const fieldTickets = [
    fieldTicket({
      code: 'FT-2026-0121',
      title: 'Ngưng ruộng sau nhà',
      action: 'DEACTIVATE_FIELD',
      fieldId: 'CD-003',
      status: 'IN_PROGRESS',
      manager,
      accepted: true,
      assignee: 'manager',
      proposal: { ...proposal, areaMode: 'AREA', reason: 'Đã bán phần đất này, không cần phun nữa' },
      history: [
        { at: time('12-11', '09:10'), actor: customer, label: 'Khách gửi phiếu', status: 'SUBMITTED' },
        { at: time('12-11', '14:00'), actor: manager, label: 'Manager mở phiếu', status: 'UNDER_REVIEW' },
        { at: time('12-12', '08:40'), actor: manager, label: 'Manager tiếp nhận', status: 'IN_PROGRESS' },
      ],
    }),
    fieldTicket({
      code: 'FT-2026-0119',
      title: 'Sửa ranh giới cánh đồng số 5',
      action: 'EDIT_FIELD',
      fieldId: 'CD-002',
      status: 'RESOLVED',
      manager: otherManager,
      accepted: true,
      assignee: 'customer',
      proposal: {
        ...proposal,
        name: 'Cánh đồng số 5',
        address,
        areaMode: 'DRAW',
        polygon: shape('236,58 334,52 345,135 246,140'),
        note: 'Ranh giới cũ thiếu phần bờ kênh',
      },
      result: 'Đã cập nhật ranh giới theo file KML khách gửi. Diện tích mới 5.2 ha.',
      resultVersion: 1,
      history: [
        { at: time('12-08', '10:00'), actor: customer, label: 'Khách gửi phiếu', status: 'SUBMITTED' },
        { at: time('12-08', '13:30'), actor: otherManager, label: 'Manager tiếp nhận', status: 'IN_PROGRESS' },
        {
          at: time('12-10', '16:20'),
          actor: otherManager,
          label: 'Manager xác nhận kết quả (phiên bản 1)',
          status: 'RESOLVED',
        },
      ],
    }),
    fieldTicket({
      code: 'FT-2026-0126',
      title: 'Thêm cánh đồng Tân Lập B',
      customerId: otherCustomerId,
      action: 'ADD_FIELD',
      fieldId: null,
      status: 'SUBMITTED',
      proposal: {
        ...proposal,
        areaMode: 'AREA',
        name: 'Cánh đồng Tân Lập B',
        address: 'Xã Tân Lập, Long Thành',
        areaHa: '3.2',
      },
      history: [{ at: time('12-14', '17:05'), actor: otherCustomer, label: 'Khách gửi phiếu', status: 'SUBMITTED' }],
    }),
    fieldTicket({
      code: 'FT-2026-0110',
      title: 'Ngưng lô 1',
      customerId: cooperative.id,
      action: 'DEACTIVATE_FIELD',
      fieldId: 'CD-006',
      status: 'CLOSED',
      manager,
      accepted: true,
      proposal: { ...proposal, areaMode: 'AREA', reason: 'HTX ngừng hợp đồng dịch vụ năm 2027' },
      result: 'Đã ngưng Lô 1 Phước Thiền.',
      resultVersion: 1,
      done: 'Đã ngưng cánh đồng Lô 1 Phước Thiền',
      history: [
        { at: time('11-26', '08:00'), actor: cooperative.name, label: 'Khách gửi phiếu', status: 'SUBMITTED' },
        { at: time('11-26', '09:00'), actor: manager, label: 'Manager tiếp nhận', status: 'IN_PROGRESS' },
        {
          at: time('11-28', '16:40'),
          actor: manager,
          label: 'Manager xác nhận kết quả (phiên bản 1)',
          status: 'RESOLVED',
        },
        { at: time('11-29', '10:00'), actor: cooperative.name, label: 'Khách đồng ý và đóng phiếu', status: 'CLOSED' },
      ],
    }),
    fieldTicket({
      code: 'FT-2026-0105',
      title: 'Thêm ao nuôi cá',
      customerId: otherCustomerId,
      action: 'ADD_FIELD',
      fieldId: null,
      status: 'REJECTED',
      proposal: { ...proposal, areaMode: 'AREA', name: 'Ao nuôi cá', areaHa: '0.4' },
      decisionReason: 'Ao nuôi cá không phải khu vực phun thuốc hay rải phân.',
      history: [
        { at: time('11-20', '15:00'), actor: otherCustomer, label: 'Khách gửi phiếu', status: 'SUBMITTED' },
        { at: time('11-21', '09:00'), actor: manager, label: 'Manager mở phiếu', status: 'UNDER_REVIEW' },
        { at: time('11-21', '09:15'), actor: manager, label: 'Manager từ chối', status: 'REJECTED' },
      ],
    }),
  ]

  const terms = (value: Partial<MissionTerms>): MissionTerms => ({
    type: 'SURVEY',
    fieldId: 'CD-001',
    date: vnDate(now, 5),
    shift: 'MORNING',
    crop: '',
    purpose: 'Ghi nhận tình trạng cây trồng',
    sprayVolumeL: '',
    fertilizerMassKg: '',
    output: 'Ảnh tổng quan vùng',
    summary: '',
    ...value,
  })
  /** Các bước đi qua để tới trạng thái hiện tại, dùng dựng lịch sử mẫu. */
  const steps: Partial<Record<TicketStatus, [string, string, TicketStatus][]>> = {
    DRAFT: [['customer', 'Tạo bản nháp', 'DRAFT']],
    SUBMITTED: [['customer', 'Khách gửi phiếu', 'SUBMITTED']],
    NEEDS_INFO: [
      ['customer', 'Khách gửi phiếu', 'SUBMITTED'],
      ['manager', 'Manager mở phiếu', 'UNDER_REVIEW'],
      ['manager', 'Manager yêu cầu bổ sung thông tin', 'NEEDS_INFO'],
    ],
    IN_PROGRESS: [
      ['customer', 'Khách gửi phiếu', 'SUBMITTED'],
      ['manager', 'Manager mở phiếu', 'UNDER_REVIEW'],
      ['manager', 'Manager tiếp nhận', 'IN_PROGRESS'],
    ],
    RESOLVED: [
      ['customer', 'Khách gửi phiếu', 'SUBMITTED'],
      ['manager', 'Manager tiếp nhận', 'IN_PROGRESS'],
      ['manager', 'Xác nhận kết quả và giao khách', 'RESOLVED'],
    ],
    RE_OPEN: [
      ['customer', 'Khách gửi phiếu', 'SUBMITTED'],
      ['manager', 'Manager tiếp nhận', 'IN_PROGRESS'],
      ['manager', 'Xác nhận kết quả và giao khách', 'RESOLVED'],
      ['customer', 'Khách yêu cầu xử lý lại', 'RE_OPEN'],
    ],
  }
  const mission = (
    value: Pick<MissionTicket, 'code' | 'title' | 'status' | 'terms'> & Partial<MissionTicket>,
  ): MissionTicket => {
    const history = (steps[value.status] ?? []).map(([who, label, status], index) => ({
      at: time(`12-${10 + index}`, '09:00'),
      actor: who === 'manager' ? manager : value.customerId === otherCustomerId ? otherCustomer : customer,
      label,
      status,
    }))
    const waitsForCustomer = ['DRAFT', 'NEEDS_INFO', 'RESOLVED'].includes(value.status)
    const accepted = ['IN_PROGRESS', 'RESOLVED', 'RE_OPEN'].includes(value.status)
    return {
      customerId,
      manager: ['DRAFT', 'SUBMITTED'].includes(value.status) ? null : manager,
      accepted,
      assignee: waitsForCustomer ? 'customer' : 'manager',
      version: 1,
      pending: null,
      requested: '',
      changes: [],
      cancelRequest: null,
      cancelReason: '',
      results: [],
      logs: [],
      planDraft: null,
      handler: ['DRAFT', 'SUBMITTED'].includes(value.status) ? null : manager,
      history,
      messages: [],
      submittedAt: value.status === 'DRAFT' ? null : time('12-10', '09:00'),
      updatedAt: history[history.length - 1].at,
      ...value,
    }
  }
  const sprayTerms = terms({
    type: 'SPRAY',
    crop: 'Lúa',
    purpose: 'Phòng rầy nâu',
    sprayVolumeL: '120',
    output: '',
    summary: 'Phun phòng rầy nâu cho Cánh đồng số 3.',
  })
  const missionTickets = [
    mission({
      code: 'S8-026',
      title: 'Bón phân Cánh đồng số 5',
      status: 'SUBMITTED',
      terms: terms({
        type: 'FERTILIZE',
        fieldId: 'CD-002',
        crop: 'Lúa',
        purpose: 'Bón thúc giai đoạn đẻ nhánh',
        fertilizerMassKg: '180',
        output: '',
        summary: 'Bón phân đều trên toàn bộ Cánh đồng số 5.',
      }),
      attachments: ['So-do-loi-vao.pdf'],
    }),
    mission({
      code: 'S8-025',
      title: 'Khảo sát Cánh đồng số 5',
      status: 'IN_PROGRESS',
      terms: terms({ fieldId: 'CD-002', summary: 'Khảo sát hiện trạng trên Cánh đồng số 5.' }),
    }),
    mission({
      code: 'S8-024',
      title: 'Phun bảo vệ thực vật Cánh đồng số 3',
      status: 'NEEDS_INFO',
      terms: sprayTerms,
      accepted: true,
      pending: 'change',
      changes: [
        {
          version: 2,
          terms: { ...sprayTerms, shift: 'AFTERNOON' },
          reason:
            'Ca sáng trùng lịch nhân sự vận hành; đề xuất chuyển sang ca chiều cùng ngày, giữ nguyên diện tích 8.0 ha và loại tác nghiệp.',
          status: 'PENDING',
          proposedAt: time('12-13', '08:15'),
          proposedBy: manager,
          respondedAt: null,
          reply: '',
          previous: null,
        },
      ],
      history: [
        { at: time('12-10', '09:00'), actor: customer, label: 'Khách gửi phiếu', status: 'SUBMITTED' },
        { at: time('12-11', '09:00'), actor: manager, label: 'Manager tiếp nhận', status: 'IN_PROGRESS' },
        {
          at: time('12-13', '08:15'),
          actor: manager,
          label: 'Manager đề xuất thay đổi (phiên bản 2)',
          status: 'NEEDS_INFO',
        },
      ],
      updatedAt: time('12-13', '08:15'),
    }),
    mission({
      code: 'S8-023',
      title: 'Khảo sát cuối vụ tại Cánh đồng số 3',
      status: 'RESOLVED',
      terms: terms({ date: '2026-12-13', summary: 'Khảo sát hiện trạng trên Cánh đồng số 3.' }),
      results: [
        {
          text: 'Đã khảo sát vùng yêu cầu và tổng hợp ảnh hiện trạng.',
          actor: manager,
          at: time('12-13', '15:30'),
        },
      ],
      logs: [
        flightLog({
          operator,
          date: '2026-12-13',
          start: '07:10',
          end: '08:15',
          droneId: 'd-t20p-1',
          status: 'COMPLETED',
          landed: { stationId: null, place: 'Lối vào cánh đồng', at: time('12-13', '08:12'), receivedAt: null },
        }),
      ],
      updatedAt: time('12-13', '15:30'),
    }),
    mission({
      code: 'S8-022',
      title: 'Phun thuốc Ruộng sau nhà',
      status: 'NEEDS_INFO',
      terms: { ...sprayTerms, fieldId: 'CD-003', summary: 'Phun phòng rầy nâu cho Ruộng sau nhà.' },
      pending: 'supplement',
      requested: 'Vui lòng bổ sung lối vào cánh đồng cho tổ bay.',
    }),
    mission({
      code: 'S8-021',
      title: 'Khảo sát bổ sung Cánh đồng số 5',
      status: 'DRAFT',
      terms: terms({ fieldId: 'CD-002', summary: 'Khảo sát hiện trạng trên Cánh đồng số 5.' }),
    }),
    mission({
      code: 'S8-019',
      title: 'Rà soát kết quả khảo sát Cánh đồng số 3',
      status: 'RE_OPEN',
      terms: terms({ date: '2026-12-13', summary: 'Khảo sát hiện trạng trên Cánh đồng số 3.' }),
      results: [{ text: 'Đã khảo sát vùng phía đông.', actor: manager, at: time('12-13', '12:40') }],
      messages: [{ text: 'Nhờ kiểm tra bổ sung khu phía tây.', actor: customer, at: time('12-13', '16:40') }],
      updatedAt: time('12-13', '16:40'),
    }),
    mission({
      code: 'S8-018',
      title: 'Khảo sát sau mưa tại Cánh đồng Tân Lập A',
      customerId: otherCustomerId,
      status: 'SUBMITTED',
      terms: terms({ fieldId: 'CD-005', summary: 'Khảo sát hiện trạng trên Cánh đồng Tân Lập A.' }),
    }),
  ]

  return {
    customers: [
      { id: customerId, name: customer, phone: '0900 000 381' },
      { id: otherCustomerId, name: otherCustomer, phone: '0900 000 412' },
      cooperative,
    ],
    stations: seedStations(manager),
    droneStations: {
      'd-t20p-1': 'ST-001',
      'd-t20p-2': 'ST-002',
      'd-t20p-3': 'ST-001',
      'd-t25-1': 'ST-001',
      'd-t25-2': 'ST-002',
      'd-t30-1': null,
    },
    droneMoves: [
      ['d-t25-2', 'ST-002'],
      ['d-t20p-2', 'ST-002'],
      ['d-t25-1', 'ST-001'],
      ['d-t20p-3', 'ST-001'],
      ['d-t20p-1', 'ST-001'],
    ].map(([droneId, to]) => ({
      droneId,
      to,
      from: null,
      at: time(to === 'ST-001' ? '11-02' : '11-06', '08:30'),
      actor: otherManager,
    })),
    overrides: seedOverrides(),
    policy: seedPolicy(expert),
    fields,
    fieldTickets,
    missionTickets: [
      ...missionTickets,
      ...moreMissions({
        now,
        manager,
        operator,
        expert,
        customers: { [otherCustomerId]: otherCustomer, [cooperative.id]: cooperative.name },
      }),
    ],
    notifications: [
      ...seedStaffNotifications(now, manager, operator, expert),
      {
        id: 'TB-04',
        customerId,
        kind: 'mission',
        code: 'S8-023',
        text: 'Phiếu đã có kết quả, chờ bạn xác nhận.',
        at: time('12-13', '15:30'),
        read: false,
      },
      {
        id: 'TB-03',
        customerId,
        kind: 'mission',
        code: 'S8-024',
        text: 'Manager đề xuất thay đổi yêu cầu, chờ bạn xác nhận.',
        at: time('12-13', '08:15'),
        read: false,
      },
      {
        id: 'TB-02',
        customerId,
        kind: 'mission',
        code: 'S8-022',
        text: 'Manager cần bạn bổ sung thông tin.',
        at: time('12-12', '09:00'),
        read: false,
      },
      {
        id: 'TB-01',
        customerId,
        kind: 'field',
        code: 'FT-2026-0119',
        text: 'Phiếu cánh đồng đã có kết quả, chờ bạn xác nhận.',
        at: time('12-10', '16:20'),
        read: true,
      },
    ],
  }
}
