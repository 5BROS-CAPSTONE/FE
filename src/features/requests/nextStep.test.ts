import { beforeEach, describe, expect, it } from 'vitest'
import { seedRequests } from '@/mocks/requests'
import { requestMissionCancel } from './missionTicketRules'
import { fieldStep, missionStep } from './nextStep'
import { ticketItems } from './ticketItems'
import type { RequestsData } from './types'

const customerId = 'KH-0928'
let data: RequestsData
const mission = (code: string) => data.missionTickets.find((ticket) => ticket.code === code)!

beforeEach(() => {
  data = seedRequests(customerId, 'Nguyễn Văn An')
})

describe('bước tiếp theo của phiếu', () => {
  it('chỉ nói "cần bạn" khi khách thật sự làm được việc đó', () => {
    const needs = data.missionTickets.filter((ticket) => missionStep(ticket).needsYou).map((ticket) => ticket.code)
    expect(needs).toEqual(['S8-024', 'S8-023', 'S8-022'])
  })

  it('đang chờ duyệt hủy thì không còn là việc của khách', () => {
    const actor = { customerId, name: 'An', now: new Date().toISOString() }
    requestMissionCancel(data, actor, 'S8-024', 'Đổi kế hoạch')
    expect(missionStep(mission('S8-024'))).toMatchObject({ needsYou: false })
    expect(ticketItems(data, customerId).find((item) => item.code === 'S8-024')?.group).toBe('working')
  })

  it('phiếu cánh đồng phân biệt bổ sung và xác nhận thay đổi', () => {
    const ticket = data.fieldTickets[0]
    Object.assign(ticket, { status: 'NEEDS_INFO', needPhase: 'pre', needs: 'Thiếu địa chỉ' })
    expect(fieldStep(ticket)).toMatchObject({ needsYou: true, cta: 'Bổ sung', detail: 'Thiếu địa chỉ' })
    ticket.needPhase = 'post'
    expect(fieldStep(ticket).cta).toBe('Xem và xác nhận')
  })
})

it('mỗi phiếu thuộc đúng một nhóm, việc của khách lên trước và không lẫn phiếu khách khác', () => {
  const items = ticketItems(data, customerId)
  expect(items.map((item) => item.group)).toEqual([...Array(4).fill('action'), ...Array(4).fill('working'), 'draft'])
  expect(items.some((item) => ['S8-018', 'FT-2026-0126'].includes(item.code))).toBe(false)
})
