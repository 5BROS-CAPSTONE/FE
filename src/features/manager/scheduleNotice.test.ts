import { expect, it } from 'vitest'
import { seedRequests } from '@/mocks/requests'
import { acceptMission, reviewMission } from './missionRules'
import {
  changeDraft,
  chosenSlot,
  draftFor,
  droneOptions,
  operatorOptions,
  publishPlan,
  slotText,
  timeOptions,
} from './planning'

it('chốt lịch bay thì khách nhận thông báo; đổi kế hoạch mà giờ giữ nguyên thì không báo lại', () => {
  const now = new Date('2026-12-23T02:00:00.000Z')
  const actor = { customerId: '', name: 'Trần Minh Quân', now: now.toISOString() }
  const drones = ['d-t20p-1', 'd-t20p-2', 'd-t20p-3'].map((id) => ({
    id,
    name: id,
    model: 'T20P',
    problem: '',
    maxFlightTimeMin: 15,
  }))
  const data = seedRequests('KH-0381', 'Nguyễn Văn An', now)
  const ticket = data.missionTickets.find((item) => item.code === 'S8-020')!
  if (ticket.status === 'SUBMITTED') reviewMission(data, actor, ticket.code)
  acceptMission(data, actor, ticket.code)

  const base = changeDraft(draftFor(ticket), { takeoff: 'west', landing: 'west' })
  const draft = timeOptions(data, ticket, base, now)
    .map((option) => {
      const timed = changeDraft(base, { start: option.start, date: ticket.terms.date })
      const slot = chosenSlot(data, ticket, timed, now)!
      const drone = droneOptions(data, ticket, slot, drones, null).find((item) => !item.problem)
      const operator = operatorOptions(data, ticket, slot, null).find((item) => !item.problem)
      return drone && operator && { ...timed, droneId: drone.id, operator: operator.id }
    })
    .find((item) => !!item)!
  const told = () => data.notifications.filter((item) => item.customerId && item.text.startsWith('Lịch bay'))

  const number = publishPlan(data, actor, ticket.code, draft, drones)
  expect(told()).toMatchObject([
    { customerId: ticket.customerId, code: ticket.code, text: `Lịch bay đã xác nhận: ${slotText(ticket.logs[0])}.` },
  ])
  publishPlan(data, actor, ticket.code, { ...draft, editing: number, reason: 'Đổi điểm hạ' }, drones)
  expect(ticket.logs[0].version).toBe(2)
  expect(told()).toHaveLength(1)
})
