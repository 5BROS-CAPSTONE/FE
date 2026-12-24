import { describe, expect, it } from 'vitest'
import { allLogs, isStale } from '@/features/manager/planning'
import { answerProposal, openProposals, reviewOverride } from '@/features/manager/reports'
import { seedFleet } from '@/mocks/data'
import { sampleAssessments } from '@/mocks/policy'
import { seedRequests } from '@/mocks/requests'
import { awaitsOpinion, expertTickets, noteAsExpert, returnToManager } from './expertTickets'
import {
  activeActions,
  checkRule,
  conditionText,
  decide,
  flightsInScope,
  flightsUsing,
  isDefaultSet,
  saveAction,
  saveRule,
  saveThreshold,
  thresholdFor,
  toggleRule,
  toggleThreshold,
  trialRangeError,
  tryRule,
  type RuleInput,
} from './policyRules'
import type { AssessmentSnapshot, SafetyRule } from './policyTypes'

const now = new Date('2026-12-23T02:00:00.000Z')
const me = 'Lê Hoàng Anh'
const manager = 'Trần Minh Quân'
const actor = { customerId: '', name: me, now: now.toISOString() }
const asManager = { ...actor, name: manager }
const { drones, profiles } = seedFleet(now, 'KTV')
const fleet = { drones, profiles }
const seed = () => seedRequests('KH-0928', 'Khách mẫu', now)
const anywhere = { type: '' as const, profileId: '' }

const item = (patch: Partial<AssessmentSnapshot> = {}, values: Partial<AssessmentSnapshot['values']> = {}) => ({
  mission: 'MT-1',
  code: 'DG-X',
  at: now.toISOString(),
  type: 'SURVEY' as const,
  profileId: 'p-t20p',
  score: 0.9,
  ...patch,
  values: { WIND: 2, SOC: 90, SOH: 95, PAYLOAD: 5, DISTANCE: 2, TEMPERATURE: 28, ...values },
})
const profileOf = (id: string) => profiles.find((profile) => profile.id === id)
const draft: RuleInput = {
  ...anywhere,
  code: 'SR-TEMP-02',
  name: 'Trời nóng',
  kind: 'SOFT',
  variable: 'TEMPERATURE',
  operator: 'GTE',
  limitField: null,
  limit: 38,
  actionId: '',
  message: 'Nhiệt độ {giá trị}',
}

/** Bỏ hai trường hệ thống tự quản, còn lại đúng phần form gửi lên. */
const inputOf = (rule: SafetyRule): RuleInput => {
  const input: Partial<SafetyRule> = { ...rule }
  delete input.enabled
  delete input.version
  return input as RuleInput
}

describe('quyết định từ luật và ngưỡng', () => {
  it('luật cứng thắng điểm cao, luật cảnh báo chỉ hạ xuống có điều kiện', () => {
    const { policy } = seed()
    const on = policy.rules.filter((rule) => rule.enabled)
    const run = (entry: AssessmentSnapshot) => decide(policy, on, entry, profileOf(entry.profileId))
    expect(run(item())).toBe('FLY')
    expect(run(item({}, { WIND: 6.5 }))).toBe('NO_FLY')
    expect(run(item({}, { SOH: 70 }))).toBe('DEGRADED')
    expect(run(item({ score: 0.6 }))).toBe('DEGRADED')
    expect(run(item({ score: 0.2 }, { SOH: 70 }))).toBe('NO_FLY')
  })

  it('đúng bằng giới hạn thì theo dấu so sánh', () => {
    const { policy } = seed()
    const find = (code: string) => policy.rules.find((rule) => rule.code === code)!
    expect(checkRule(find('HR-WIND-01'), item({}, { WIND: 6 }), profileOf('p-t20p'))?.violated).toBe(false)
    expect(checkRule(find('HR-SOC-01'), item({}, { SOC: 30 }))?.violated).toBe(false)
    expect(
      checkRule({ ...find('HR-WIND-01'), operator: 'GTE' }, item({}, { WIND: 6 }), profileOf('p-t20p'))?.violated,
    ).toBe(true)
    expect(checkRule(find('SR-DIST-01'), item({}, { DISTANCE: 9 }))).toBeNull()
  })

  it('chọn bộ ngưỡng khớp nhất, ngưng thì rơi về bộ kế tiếp', () => {
    const data = seed()
    const pick = (type: 'SPRAY' | 'SURVEY', profileId: string) => thresholdFor(data.policy, type, profileId)?.code
    expect([pick('SPRAY', 'p-t25'), pick('SPRAY', 'p-t50'), pick('SURVEY', 'p-t50'), pick('SURVEY', 'p-t20p')]).toEqual(
      ['TH-SPRAY-T25', 'TH-SPRAY', 'TH-T50', 'TH-DEFAULT'],
    )
    toggleThreshold(data, actor, drones, 'TH-SPRAY-T25', 'Ít chuyến')
    expect(pick('SPRAY', 'p-t25')).toBe('TH-SPRAY')
  })
})

describe('luật an toàn', () => {
  it('luật mới lưu ở trạng thái tắt, thiếu lý do thì không bật được', () => {
    const data = seed()
    saveRule(data, actor, drones, draft, null)
    const rule = data.policy.rules.at(-1)!
    expect(rule).toMatchObject({ code: 'SR-TEMP-02', enabled: false, version: 1 })
    expect(() => toggleRule(data, actor, drones, rule.code, ' ')).toThrow('lý do')
    toggleRule(data, actor, drones, rule.code, 'Mùa nắng')
    expect(rule.enabled).toBe(true)
    expect(data.policy.changes[0]).toMatchObject({ title: 'Bật luật', actor: me, reason: 'Mùa nắng' })
  })

  it('chặn mã trùng, giới hạn ngoài khoảng, sai đơn vị và luật trùng', () => {
    const data = seed()
    const save = (patch: Partial<RuleInput>) => () => saveRule(data, actor, drones, { ...draft, ...patch }, null)
    expect(save({ code: 'HR-WIND-01' })).toThrow('đã có')
    expect(save({ code: 'gió 1' })).toThrow('Mã gồm')
    expect(save({ limit: 90 })).toThrow('60')
    expect(save({ limit: NaN })).toThrow('giới hạn')
    expect(save({ limitField: 'maxWindMs', limit: 50 })).toThrow('đơn vị')
    save({ kind: 'HARD', operator: 'GT', limit: 40 })()
    expect(() => toggleRule(data, actor, drones, draft.code, 'Thử')).toThrow('HR-TEMP-01')
  })

  it('sửa tạo phiên bản mới, không đổi gì thì không lưu', () => {
    const data = seed()
    const rule = data.policy.rules[0]
    const { enabled, version } = rule
    const input = inputOf(rule)
    expect(() => saveRule(data, actor, drones, input, rule.code)).toThrow('Chưa có thay đổi')
    saveRule(data, actor, drones, { ...input, limit: 90 }, rule.code, 'An toàn hơn')
    expect(rule).toMatchObject({ enabled, version: version + 1, limit: 90 })
    expect(conditionText(rule)).toBe('Gió > 90% sức chịu gió của drone')
  })

  it('đổi luật đang bật thì chuyến chưa bay phải xem lại, luật đang tắt thì không', () => {
    const data = seed()
    const stale = () => allLogs(data).filter(({ ticket, log }) => isStale(ticket, log)).length
    const before = stale()
    const off = data.policy.rules.find((rule) => !rule.enabled)!
    saveRule(data, actor, drones, { ...inputOf(off), limit: 75 }, off.code)
    expect(stale()).toBe(before)
    const affected = flightsInScope(data, drones, [anywhere]).length
    expect(affected).toBeGreaterThan(0)
    toggleRule(data, actor, drones, 'HR-SOC-01', 'Thử')
    expect(stale()).toBeGreaterThanOrEqual(affected)
  })

  it('chạy thử không đổi dữ liệu và chỉ tính trong khoảng ngày', () => {
    const data = seed()
    const saved = JSON.stringify(data)
    const samples = sampleAssessments(now)
    const run = (from: string, to: string) => tryRule(data.policy, 'HR-WIND-01', samples, profiles, from, to)
    const all = run('2026-09-24', '2026-12-23')
    expect(all.total).toBe(samples.length)
    expect(all.changed.length).toBeGreaterThan(0)
    expect(all.changed.every((row) => row.violated && row.before === 'NO_FLY')).toBe(true)
    expect(run('2026-12-20', '2026-12-23').total).toBeLessThan(all.total)
    expect(JSON.stringify(data)).toBe(saved)
  })

  it('khoảng chạy thử tối đa 90 ngày và không ở tương lai', () => {
    const check = (from: string, to: string) => trialRangeError(from, to, '2026-12-23')
    expect(check('2026-09-24', '2026-12-23')).toBe('')
    expect(check('2026-09-23', '2026-12-23')).toContain('90 ngày')
    expect(check('2026-12-23', '2026-12-22')).toContain('trước')
    expect(check('2026-12-20', '2026-12-24')).toContain('tương lai')
    expect(check('', '2026-12-24')).toContain('chọn đủ')
  })
})

describe('bộ ngưỡng', () => {
  const values = { degraded: 0.5, fly: 0.7, basis: '' }

  it('mã theo phạm vi, không cho hai bộ cùng phạm vi hay ngưỡng ngược', () => {
    const data = seed()
    const save = (patch: object) => () =>
      saveThreshold(data, actor, fleet, { ...anywhere, ...values, type: 'SURVEY', ...patch }, null)
    expect(save({ fly: 0.5 })).toThrow('cao hơn')
    expect(save({ fly: 1.2 })).toThrow('từ 0 đến 1')
    expect(save({ type: '' })).toThrow('TH-DEFAULT')
    expect(save({ profileId: 'p-t30' })()).toBe('TH-SURVEY-T30')
    expect(save({ profileId: 'p-t30' })).toThrow('TH-SURVEY-T30')
  })

  it('bộ mặc định không ngưng được; sửa thì chỉ chuyến dùng bộ đó bị ảnh hưởng', () => {
    const data = seed()
    const main = data.policy.thresholds.find(isDefaultSet)!
    expect(() => toggleThreshold(data, actor, drones, main.code, 'Thử')).toThrow('mặc định')
    const spray = flightsUsing(data, drones, { type: 'SPRAY', profileId: '' })
    expect(spray.every(({ ticket }) => ticket.terms.type === 'SPRAY')).toBe(true)
    saveThreshold(data, actor, fleet, { ...anywhere, ...values }, main.code)
    expect(main).toMatchObject({ fly: 0.7, version: 2 })
  })
})

describe('hành động khi bay có điều kiện', () => {
  it('không trùng tên và không ngưng hết', () => {
    const data = seed()
    const { actions } = data.policy
    const input = (index: number, patch = {}) => {
      const { name, type, parameter, unit, description, active } = actions[index]
      return { name, type, parameter, unit, description, active, ...patch }
    }
    expect(() => saveAction(data, actor, input(0), null)).toThrow('trùng tên')
    for (const index of [1, 2, 3]) saveAction(data, actor, input(index, { active: false }), actions[index].id)
    expect(() => saveAction(data, actor, input(0, { active: false }), actions[0].id)).toThrow('ít nhất một')
    expect(activeActions(data.policy)).toHaveLength(1)
  })
})

describe('phiếu được giao', () => {
  it('chỉ thấy phiếu của mình, trả ý kiến thì phiếu về đúng Manager', () => {
    const data = seed()
    expect(expertTickets(data, me).map((ticket) => ticket.code)).toEqual(['S8-030', 'S8-029'])
    expect(expertTickets(data, 'Expert khác')).toEqual([])
    const ticket = data.missionTickets.find((entry) => entry.code === 'S8-030')!
    expect(() => returnToManager(data, actor, 'S8-030', ' ')).toThrow('ý kiến')
    expect(() => returnToManager(data, { ...actor, name: 'Expert khác' }, 'S8-030', 'Ổn')).toThrow('không còn chờ')
    noteAsExpert(data, actor, 'S8-030', 'Đang xem')
    returnToManager(data, actor, 'S8-030', 'Giới hạn tốc độ 5 m/s')
    expect(ticket.handler).toBe(manager)
    expect(awaitsOpinion(ticket, me)).toBe(false)
    expect(ticket.messages.slice(-2).every((message) => message.internal)).toBe(true)
    expect(data.notifications[0]).toMatchObject({ staff: manager, code: 'S8-030' })
    expect(() => returnToManager(data, actor, 'S8-030', 'Lần nữa')).toThrow('không còn chờ')
  })
})

describe('đề xuất từ rà soát override', () => {
  it('luật và bộ ngưỡng ghi trong trường hợp mẫu đều có thật', () => {
    const { overrides, policy } = seed()
    const rules = policy.rules.map((rule) => rule.code)
    const sets = policy.thresholds.map((set) => set.code)
    expect(
      overrides.flatMap((entry) => entry.rules.map((rule) => rule.code)).filter((c) => !rules.includes(c)),
    ).toEqual([])
    expect(overrides.map((entry) => entry.threshold.code).filter((c) => !sets.includes(c))).toEqual([])
  })

  it('Manager đề xuất, Expert nhận rồi trả lời một lần', () => {
    const data = seed()
    const before = openProposals(data).length
    const target = data.overrides.find((entry) => !entry.review)!
    const input = { conclusion: 'THRESHOLD_ISSUE' as const, note: 'Điểm sát ngưỡng', rule: '', proposal: '' }
    expect(() => reviewOverride(data, asManager, target.code, input)).toThrow()
    reviewOverride(data, asManager, target.code, { ...input, proposal: 'Hạ ngưỡng bay' })
    expect(target.review).toMatchObject({ threshold: target.threshold.code, rule: '' })
    expect(openProposals(data)).toHaveLength(before + 1)
    const told = data.notifications.filter((entry) => entry.kind === 'override' && entry.code === target.code)
    expect(told.map((entry) => entry.staff)).toContain(me)
    expect(() => answerProposal(data, actor, target.code, false, '')).toThrow('lý do')
    answerProposal(data, actor, target.code, false, 'Chưa đủ dữ liệu')
    expect(data.notifications[0]).toMatchObject({ staff: manager, code: target.code })
    expect(() => answerProposal(data, actor, target.code, true, 'Sửa')).toThrow('đã được trả lời')
  })
})
