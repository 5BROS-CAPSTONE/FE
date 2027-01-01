import type { ReactNode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listenForChanges } from '@/auth/liveUpdates'
import { seedRequests } from '@/mocks/requests'
import { installLocalStorage, makeSession, renderWorkspace } from '@/test/dom'
import { ApiRequests } from './ApiRequests'
import { useRequests } from './requestsContext'

const page = (items: unknown[]) => ({ items, totalPages: 1 })
const ticket = (title: string) => ({
  id: 'ticket-id',
  code: 'NV-001',
  title,
  kind: 'MISSION_REQUEST',
  status: 'SUBMITTED',
  customerId: 'user-id',
  submittedAt: '2026-12-20T02:00:00Z',
  updatedAt: '2026-12-20T02:00:00Z',
  version: 1,
})
const notice = {
  id: 'notice-id',
  eventCode: 'ACCEPT',
  ticketId: null,
  createdAt: '2026-12-20T02:00:00Z',
  readAt: null,
}

let streams: { send: (text: string) => void; end: () => void; token: string | null; signal?: AbortSignal | null }[]
let title: string
let notices: object[]
let reads: number
/** Máy chủ giả: giữ đường nối mở để test tự gửi tin; `streamStatus` khác 200 là máy chủ không nhận nghe. */
let streamStatus: number
let ticketStatus: number
const encoder = new TextEncoder()

const flush = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const say = async (name: string) => {
  streams.at(-1)!.send(`event:${name}\ndata:x\n\n`)
  await flush()
}
const show = async (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
  await flush()
}

beforeEach(() => {
  installLocalStorage()
  vi.useFakeTimers()
  streams = []
  title = 'Tên cũ'
  notices = []
  reads = 0
  streamStatus = 200
  ticketStatus = 200
  vi.stubGlobal('fetch', async (input: string, options: RequestInit = {}) => {
    const path = new URL(input).pathname.slice('/api/v1'.length)
    if (path === '/me/events') {
      let controller!: ReadableStreamDefaultController
      const body = new ReadableStream({ start: (created) => void (controller = created) })
      options.signal?.addEventListener('abort', () => {
        try {
          controller.error(new DOMException('Aborted', 'AbortError'))
        } catch {
          // Đã đóng từ trước.
        }
      })
      streams.push({
        send: (text) => controller.enqueue(encoder.encode(text)),
        end: () => controller.close(),
        token: new Headers(options.headers).get('Authorization'),
        signal: options.signal,
      })
      return new Response(streamStatus === 200 ? body : null, { status: streamStatus })
    }
    if (path === '/tickets') {
      reads += 1
      return ticketStatus === 200 ? Response.json(page([ticket(title)])) : new Response(null, { status: ticketStatus })
    }
    if (path === '/me/notifications') return Response.json(page(notices))
    if (path === '/mission-types/available') return Response.json([])
    if (path.startsWith('/tickets/')) {
      return Response.json(path === '/tickets/ticket-id' ? { ticket: ticket(title), field: null, revisions: [] } : [])
    }
    return Response.json(page([]))
  })
})
afterEach(async () => {
  cleanup()
  await show('visible')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Probe() {
  const { data, gate } = useRequests()
  if (gate) return <p>{gate.problem || 'chờ'}</p>
  return (
    <>
      <p>{data.missionTickets.map((item) => item.title).join()}</p>
      <p>{data.notifications.length} thông báo</p>
    </>
  )
}
async function open(route = '/customer/quan-ly-phieu', extra?: ReactNode) {
  const session = makeSession('customer', { user: { id: 'user-id', roles: ['CUSTOMER'] }, mode: 'api' })
  const view = (more?: ReactNode) =>
    renderWorkspace(
      <ApiRequests session={session} viewer="CUSTOMER" seed={() => seedRequests('user-id', 'Khách')}>
        <Probe />
        {more}
      </ApiRequests>,
      { portal: 'customer', route, session },
    )
  const shown = render(view(extra))
  await flush()
  await say('ready')
  return { ...shown, show: (more?: ReactNode) => shown.rerender(view(more)) }
}

it('có tin thì trang tự hiện nội dung mới, nhiều tin sát nhau chỉ tải lại một lần', async () => {
  await open()
  expect(screen.getByText('Tên cũ')).toBeTruthy()
  expect(streams[0].token).toBe('Bearer test-token')
  title = 'Tên mới'
  notices = [notice]
  await say('tickets')
  await say('tickets')
  await flush(400)
  expect(screen.getByText('Tên mới')).toBeTruthy()
  expect(screen.getByText('1 thông báo')).toBeTruthy()
  expect(reads).toBe(2)
})

it('biết đang nghe được tin hay đã mất nối, và số liệu lấy lúc nào', async () => {
  function State() {
    const { live } = useRequests()
    return <p>{live && `${live.connected ? 'nối' : 'mất'} ${new Date(live.at).toISOString()}`}</p>
  }
  vi.setSystemTime('2027-01-01T03:00:00Z')
  await open(undefined, <State />)
  expect(screen.getByText('nối 2027-01-01T03:00:00.000Z')).toBeTruthy()
  vi.setSystemTime('2027-01-01T03:05:00Z')
  await say('tickets')
  await flush(400)
  expect(screen.getByText('nối 2027-01-01T03:05:00.400Z')).toBeTruthy()
  streamStatus = 503
  streams[0].end()
  await flush()
  expect(screen.getByText('mất 2027-01-01T03:05:00.400Z')).toBeTruthy()
})

it('tải ngầm bị lỗi thì giữ nguyên trang đang xem', async () => {
  await open()
  ticketStatus = 500
  await say('tickets')
  await flush(400)
  expect(reads).toBe(2)
  expect(screen.getByText('Tên cũ')).toBeTruthy()
})

it('đang ở form thì chỉ thông báo được cập nhật, phiếu giữ bản cũ để máy chủ còn phát hiện sửa trùng', async () => {
  await open('/customer/quan-ly-phieu/NV-001/sua')
  title = 'Tên mới'
  notices = [notice]
  await say('tickets')
  await flush(400)
  expect(screen.getByText('1 thông báo')).toBeTruthy()
  expect(screen.getByText('Tên cũ')).toBeTruthy()
})

it('đang mở hộp thoại thì chờ đóng rồi mới cập nhật', async () => {
  const view = await open(undefined, <div aria-modal="true" />)
  title = 'Tên mới'
  await say('tickets')
  await flush(5_000)
  expect(screen.getByText('Tên cũ')).toBeTruthy()
  view.show()
  await flush(1_000)
  expect(screen.getByText('Tên mới')).toBeTruthy()
})

it('mất nối thì nối lại và tải lại để không sót tin', async () => {
  const changed = vi.fn()
  const stop = listenForChanges('t', changed)
  await flush()
  await say('ready')
  streams[0].end()
  await flush()
  expect(changed).not.toHaveBeenCalled()
  await flush(2_000)
  expect(streams).toHaveLength(2)
  await say('ready')
  expect(changed).toHaveBeenCalledTimes(1)
  stop()
  expect(streams[1].signal?.aborted).toBe(true)
  await flush(120_000)
  expect(streams).toHaveLength(2)
})

it('đường nối im quá lâu thì bỏ và nối lại, còn nhịp thì giữ', async () => {
  const stop = listenForChanges('t', () => undefined)
  await flush()
  await say('ready')
  for (let beat = 0; beat < 4; beat += 1) {
    await flush(25_000)
    streams[0].send(':ping\n\n')
    await flush()
  }
  expect(streams).toHaveLength(1)
  await flush(62_000)
  expect(streams).toHaveLength(2)
  stop()
})

it('máy chủ không cho nghe thì vẫn báo tải lại mỗi 30 giây', async () => {
  streamStatus = 404
  const changed = vi.fn()
  const stop = listenForChanges('t', changed)
  await flush(29_000)
  expect(changed).not.toHaveBeenCalled()
  await flush(61_000)
  expect(changed).toHaveBeenCalledTimes(3)
  stop()
})

it('tab bị ẩn thì nhả đường nối, hiện lại thì nối và tải lại', async () => {
  const changed = vi.fn()
  const stop = listenForChanges('t', changed)
  await flush()
  await say('ready')
  await show('hidden')
  expect(streams[0].signal?.aborted).toBe(true)
  await flush(60_000)
  expect(streams).toHaveLength(1)
  await show('visible')
  await say('ready')
  expect(changed).toHaveBeenCalledTimes(1)
  stop()
})
