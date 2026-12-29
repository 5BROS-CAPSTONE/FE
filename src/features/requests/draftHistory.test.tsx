import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveTicketForCustomer } from '@/features/manager/fieldRules'
import { seedRequests } from '@/mocks/requests'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'
import { emptyProposal, saveFieldDraft, submitFieldTicket } from './fieldTicketRules'
import { emptyTerms, saveMissionDraft, submitMissionTicket } from './missionTicketRules'
import type { FieldTicketInput, MissionInput } from './types'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

describe('lịch sử chỉ có bản nháp khi khách thật sự lưu nháp', () => {
  const data = seedRequests('KH-0928', 'Nguyễn Văn An')
  const me = { customerId: 'KH-0928', name: 'Nguyễn Văn An', now: '2026-12-26T03:00:00.000Z' }
  const stop: FieldTicketInput = {
    title: 'Ngưng ruộng',
    action: 'DEACTIVATE_FIELD',
    fieldId: 'CD-001',
    proposal: { ...emptyProposal(), reason: 'Bán đất' },
    attachments: [],
  }
  const survey: MissionInput = {
    title: 'Khảo sát ruộng',
    terms: {
      ...emptyTerms(),
      type: 'SURVEY',
      fieldId: 'CD-001',
      date: '2026-12-28',
      shift: 'MORNING',
      crop: 'Lúa',
      purpose: 'Xem sâu bệnh',
      output: 'Ảnh',
      summary: 'Bay một vòng',
    },
  }
  const labels = (code: string) =>
    [...data.missionTickets, ...data.fieldTickets].find((item) => item.code === code)!.history.map(({ label }) => label)

  it('gửi thẳng', () => {
    expect(labels(submitMissionTicket(data, me, null, survey))).toEqual(['Khách gửi phiếu'])
    expect(labels(submitFieldTicket(data, me, null, stop))).toEqual(['Khách gửi phiếu'])
    expect(labels(saveTicketForCustomer(data, me, me.customerId, null, stop, true))).toEqual([
      'Manager gửi phiếu thay khách',
    ])
  })

  it('lưu nháp rồi mới gửi', () => {
    const sent = ['Tạo bản nháp', 'Khách gửi phiếu']
    expect(labels(submitMissionTicket(data, me, saveMissionDraft(data, me, null, survey), survey))).toEqual(sent)
    expect(labels(submitFieldTicket(data, me, saveFieldDraft(data, me, null, stop), stop))).toEqual(sent)
  })
})

describe('mã yêu cầu gửi lên máy chủ', () => {
  const at = '2026-01-05T02:00:00Z'
  const page = (items: unknown[]) => ({ items, totalPages: 1 })
  const Routes = () => useRoutes([customerRoute])

  function visit() {
    const requests: { path: string; requestId?: string }[] = []
    let ticket: object | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, options: RequestInit = {}) => {
        const path = new URL(input).pathname.slice('/api/v1'.length)
        if (options.method && options.method !== 'GET') {
          const { requestId } = JSON.parse(String(options.body)) as { requestId?: string }
          if (requestId) requests.push({ path, requestId })
          ticket = {
            id: 'ticket-id',
            code: 'CD-001',
            title: 'Ngưng ruộng',
            kind: 'FIELD_REQUEST',
            status: path.endsWith('/actions') ? 'SUBMITTED' : 'DRAFT',
            customerId: 'customer-id',
            assignedManagerId: null,
            currentAssigneeId: 'customer-id',
            acceptedAt: null,
            submittedAt: null,
            version: 1,
            fieldId: 'field-id',
            fieldName: 'Ruộng lúa A',
            fieldAction: 'DEACTIVATE',
            updatedAt: at,
          }
          return Response.json(ticket)
        }
        if (path === '/tickets') return Response.json(page(ticket ? [ticket] : []))
        if (path === '/tickets/ticket-id')
          return Response.json({
            ticket,
            field: {
              action: 'DEACTIVATE',
              targetFieldId: 'field-id',
              name: null,
              address: null,
              boundary: null,
              areaM2: null,
              createdFieldId: null,
              deactivationReason: 'Bán đất',
            },
            currentField: null,
            revisions: [],
          })
        if (path === '/me/fields')
          return Response.json(
            page([
              {
                customerId: 'customer-id',
                address: 'Ấp 1',
                status: 'ACTIVE',
                deactivatedAt: null,
                field: {
                  id: 'field-id',
                  name: 'Ruộng lúa A',
                  description: null,
                  referenceLatitude: null,
                  referenceLongitude: null,
                  boundary: null,
                  boundarySource: null,
                  areaHa: 0.6,
                  areaM2: 6000,
                  version: 1,
                },
              },
            ]),
          )
        if (/\/(comments|cancellation-requests|history|attachments|available)$/.test(path)) return Response.json([])
        return Response.json(page([]))
      }),
    )
    const session = makeSession('customer', {
      user: { id: 'customer-id', fullName: 'Trần Khách', roles: ['CUSTOMER'] },
      mode: 'api',
    })
    const route = '/customer/phieu-canh-dong/moi?hanhDong=DEACTIVATE_FIELD&canhDong=field-id'
    render(renderWorkspace(<Routes />, { portal: 'customer', route, session }))
    return requests
  }

  beforeEach(() => {
    installLocalStorage()
    installMatchMedia(true)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const paths = ['/tickets', '/tickets/ticket-id/actions']

  it('phiếu cánh đồng gửi thẳng thì tạo và gửi dùng chung một mã', async () => {
    const requests = visit()
    await userEvent.type(await screen.findByLabelText(/Lý do/), 'Bán đất')
    await userEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }))
    await waitFor(() => expect(requests.map(({ path }) => path)).toEqual(paths))
    expect(requests[0].requestId).toBe(requests[1].requestId)
  })

  it('phiếu cánh đồng lưu nháp rồi gửi thì dùng mã khác', async () => {
    const requests = visit()
    await userEvent.type(await screen.findByLabelText(/Lý do/), 'Bán đất')
    await userEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))
    await screen.findByRole('heading', { name: 'Sửa bản nháp' })
    await userEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }))
    await waitFor(() => expect(requests.map(({ path }) => path)).toEqual(paths))
    expect(requests[0].requestId).not.toBe(requests[1].requestId)
  })
})
