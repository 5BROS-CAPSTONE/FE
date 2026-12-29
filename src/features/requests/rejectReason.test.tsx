import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const reason = 'Khu vực đang có gió mạnh'
const Routes = () => useRoutes([customerRoute])

function open(kind: 'MISSION_REQUEST' | 'FIELD_REQUEST', status: 'REJECTED' | 'CANCELLED') {
  const mission = kind === 'MISSION_REQUEST'
  const ticket = {
    id: 'ticket-id',
    code: 'PH-001',
    title: 'Phiếu thử',
    kind,
    status,
    customerId: 'customer-id',
    assignedManagerId: null,
    currentAssigneeId: null,
    acceptedAt: null,
    submittedAt: '2026-01-05T02:00:00Z',
    version: 1,
    fieldId: 'field-id',
    fieldName: 'Ruộng lúa A',
    fieldAction: mission ? null : 'ADD',
    updatedAt: '2026-01-05T02:00:00Z',
    resolutionReason: reason,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const path = new URL(input).pathname.slice('/api/v1'.length)
      if (path === '/tickets') return Response.json({ items: [ticket], totalPages: 1 })
      if (path === '/tickets/ticket-id')
        return Response.json({ ticket, mission: null, field: null, currentField: null, revisions: [] })
      if (/\/(comments|cancellation-requests|history|attachments|available)$/.test(path)) return Response.json([])
      return Response.json({ items: [], totalPages: 1 })
    }),
  )
  const session = makeSession('customer', {
    user: { id: 'customer-id', fullName: 'Trần Khách', roles: ['CUSTOMER'] },
    mode: 'api',
  })
  const route = `/customer/${mission ? 'quan-ly-phieu' : 'phieu-canh-dong'}/PH-001`
  render(renderWorkspace(<Routes />, { portal: 'customer', route, session }))
}

describe('khách xem lý do phiếu bị từ chối', () => {
  beforeEach(() => {
    installLocalStorage()
    installMatchMedia(true)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it.each(['MISSION_REQUEST', 'FIELD_REQUEST'] as const)('%s: lý do nằm trong thẻ Phiếu đã kết thúc', async (kind) => {
    open(kind, 'REJECTED')
    const heading = await screen.findByRole('heading', { name: 'Phiếu đã kết thúc' })
    const card = within(heading.closest('section')!)
    expect(card.getByText('Lý do từ chối:').parentElement?.textContent).toBe(`Lý do từ chối: ${reason}`)
    expect(screen.getAllByText(new RegExp(reason))).toHaveLength(1)
  })

  it.each(['MISSION_REQUEST', 'FIELD_REQUEST'] as const)('%s: phiếu bị hủy vẫn ghi là lý do hủy', async (kind) => {
    open(kind, 'CANCELLED')
    expect(await screen.findByText('Lý do hủy:')).toBeTruthy()
    expect(screen.getAllByText(new RegExp(reason))).toHaveLength(1)
    expect(screen.queryByText('Lý do từ chối:')).toBeNull()
  })
})
