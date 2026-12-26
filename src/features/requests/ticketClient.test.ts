import { afterEach, expect, it, vi } from 'vitest'
import { emptyProposal } from './fieldTicketRules'
import { emptyTerms } from './missionTicketRules'
import type { TicketSummary } from './ticketApi'
import { fieldBody, missionBody, syncFiles, type TicketClient } from './ticketClient'

afterEach(() => vi.unstubAllGlobals())

const terms = {
  ...emptyTerms(),
  typeId: 'type-id',
  fieldId: 'field-id',
  date: '2027-01-11',
  shift: 'MORNING' as const,
  crop: 'Lúa',
  purpose: 'Trừ rầy',
  sprayVolumeL: '12,5',
  summary: 'Phun trừ rầy',
}

it('đổi ngày và ca theo giờ Việt Nam sang giờ máy chủ', () => {
  const body = missionBody(terms, 2)
  expect(body.requestedStartAt).toBe('2027-01-10T23:00:00.000Z')
  expect(body.requestedEndAt).toBe('2027-01-11T04:00:00.000Z')
  expect(body.parameters).toMatchObject({ cropType: 'Lúa', sprayVolumeL: 12.5, targetArea: '2 ha' })
})

it('đề xuất thay đổi giữ lại thông số FE không hiện', () => {
  expect(missionBody(terms, 2, { photoResolution: '4K' }).parameters).toMatchObject({ photoResolution: '4K' })
})

it('diện tích không đổi thì gửi đúng số gốc của máy chủ', () => {
  const current = {
    id: 'field-id',
    name: 'A',
    description: null,
    referenceLatitude: null,
    referenceLongitude: null,
    boundary: null,
    boundarySource: 'NONE' as const,
    areaHa: 1.23,
    areaM2: 12_345.678,
    version: 1,
  }
  const input = (areaHa: string) => ({
    title: 'x',
    action: 'EDIT_FIELD' as const,
    fieldId: 'field-id',
    proposal: { ...emptyProposal(), name: 'A', areaMode: 'AREA' as const, areaHa },
  })
  expect(fieldBody(input('1.23'), current).declaredAreaM2).toBe(12_345.678)
  expect(fieldBody(input('1,5'), current).declaredAreaM2).toBe(15_000)
})

it('gửi lại sau lỗi thì không tải file lên lần hai', async () => {
  const server = vi.fn(async () => Response.json({ id: 'file-id', fileName: 'so-do.pdf' }))
  vi.stubGlobal('fetch', server)
  const client = { token: 'token' } as TicketClient
  const ticket = { id: 'ticket-id', version: 3 } as TicketSummary
  const file = new File(['%PDF'], 'so-do.pdf', { type: 'application/pdf' })
  await syncFiles(client, ticket, [], ['so-do.pdf'], [file], true)
  expect(server).toHaveBeenCalledTimes(1)
  expect(server.mock.calls[0]).toEqual([
    expect.stringContaining('/tickets/ticket-id/attachments?version=3&fileName=so-do.pdf'),
    expect.objectContaining({ body: file }),
  ])
  const sent = [{ id: 'file-id', fileName: 'so-do.pdf', sizeBytes: 4, uploadedAt: '', removed: false }]
  await syncFiles(client, ticket, sent, ['so-do.pdf'], [file], true)
  expect(server).toHaveBeenCalledTimes(1)
})
