import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProfilePage from '@/auth/ProfilePage'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { useConsent } from '@/hooks/useConsent'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import DocumentPicker from './components/DocumentPicker'
import { emptyProposal } from './fieldTicketRules'
import { RequestsContext } from './requestsContext'
import { fieldConsent, fileConsent } from './ticketConsent'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const question = 'Bạn đồng ý cung cấp thông tin này?'
const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
const open = (route: string) => {
  render(renderWorkspace(<Router />, { portal: 'customer', route, user: customer }))
  return userEvent.setup()
}
const pdf = () => new File(['%PDF-1.7'], 'loi-vao.pdf', { type: 'application/pdf' })

// jsdom chưa có Blob.arrayBuffer như trình duyệt.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(this)
  })
}

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(() => vi.unstubAllGlobals())

describe('khi nào phải hỏi', () => {
  it('phiếu cánh đồng kể địa chỉ và vị trí; phiếu ngưng thì không hỏi', () => {
    const input = {
      title: 'Thêm ruộng',
      action: 'ADD_FIELD' as const,
      fieldId: null,
      proposal: { ...emptyProposal(), address: 'Ấp 3', polygon: [{ lat: 10, lng: 106 }] as never },
    }
    expect(fieldConsent(input, true)).toMatchObject({
      items: ['Địa chỉ cánh đồng: Ấp 3', 'Vị trí và ranh giới cánh đồng trên bản đồ'],
      kinds: ['FIELD_ADDRESS', 'FIELD_LOCATION'],
    })
    expect(fieldConsent({ ...input, action: 'DEACTIVATE_FIELD' }, true)).toBeNull()
    expect(fieldConsent({ ...input, proposal: emptyProposal() }, true)).toBeNull()
  })
})

describe('chọn file', () => {
  it('hỏi ngay khi chọn: không đồng ý thì file không được thêm, đồng ý thì mới thêm', async () => {
    const user = open('/customer/quan-ly-phieu/S8-022')
    const step = within(screen.getByRole('region', { name: 'Bước tiếp theo' }))
    await user.type(step.getByLabelText(/Nội dung bổ sung/), 'Vào từ QL51')
    await user.upload(step.getByLabelText(/Tài liệu gửi thêm/), pdf())
    expect((await screen.findByRole('dialog', { name: question })).textContent).toContain('loi-vao.pdf')
    await user.click(screen.getByRole('button', { name: 'Không đồng ý' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(step.queryByText('loi-vao.pdf')).toBeNull()
    expect(step.getByLabelText<HTMLTextAreaElement>(/Nội dung bổ sung/).value).toBe('Vào từ QL51')

    await user.upload(step.getByLabelText(/Tài liệu gửi thêm/), pdf())
    await user.click(await screen.findByRole('button', { name: 'Đồng ý và thêm file' }))
    expect(step.getByText('loi-vao.pdf')).toBeTruthy()
  })
})

it('Manager làm hộ khách thì không bị hỏi, file được thêm luôn', async () => {
  const onChange = vi.fn()
  render(
    renderWorkspace(
      <RequestsContext.Provider value={{ remote: false } as never}>
        <DocumentPicker id="tep" label="Giấy tờ đất" names={[]} onChange={onChange} />
      </RequestsContext.Provider>,
      { portal: 'staff', user: { roles: ['MANAGER'] } },
    ),
  )
  await userEvent.upload(screen.getByLabelText(/^Giấy tờ đất/), pdf())
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(['loi-vao.pdf']))
  expect(screen.queryByRole('dialog')).toBeNull()
})

describe('ghi nhật ký câu trả lời', () => {
  const run = vi.fn()
  function Asker() {
    const { ask, popup } = useConsent()
    return (
      <>
        <button type="button" onClick={() => ask(fileConsent(['so-do.pdf', 'cccd.jpg']), run)}>
          Gửi
        </button>
        {popup}
      </>
    )
  }
  const start = (answer: () => Response) => {
    run.mockClear()
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => answer())
    vi.stubGlobal('fetch', fetchMock)
    render(renderWorkspace(<Asker />, { portal: 'customer', user: { roles: ['CUSTOMER'] }, mode: 'api' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))
    return fetchMock
  }
  const sent = (mock: ReturnType<typeof start>) => {
    expect(mock.mock.calls[0][0]).toMatch(/\/me\/consents$/)
    return JSON.parse(String(mock.mock.calls[0][1].body))
  }

  it('đồng ý: ghi xong mới chạy tiếp, chỉ gửi loại thông tin chứ không gửi tên file', async () => {
    const mock = start(() => new Response(null, { status: 204 }))
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý và thêm file' }))
    expect(run).not.toHaveBeenCalled()
    await waitFor(() => expect(run).toHaveBeenCalledOnce())
    expect(sent(mock)).toEqual({ agreed: true, items: ['FILE'], fileCount: 2 })
  })

  it('không đồng ý: vẫn ghi lại và không chạy tiếp', async () => {
    const mock = start(() => new Response(null, { status: 204 }))
    fireEvent.click(screen.getByRole('button', { name: 'Không đồng ý' }))
    await waitFor(() => expect(sent(mock)).toMatchObject({ agreed: false }))
    expect(run).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ghi không được thì báo lỗi, chưa gửi gì và cho bấm lại', async () => {
    start(() => Response.json({ code: 'INTERNAL_ERROR' }, { status: 500 }))
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý và thêm file' }))
    expect((await screen.findByRole('alert')).textContent).toContain('chưa gửi gì')
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Đồng ý và thêm file' }).disabled).toBe(false)
  })
})

it('khách sửa hồ sơ: chưa đồng ý thì chưa gọi máy chủ', async () => {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response('{}'))
  vi.stubGlobal('fetch', fetchMock)
  render(
    renderWorkspace(<ProfilePage />, {
      portal: 'customer',
      user: { roles: ['CUSTOMER'], fullName: 'Khách', customerProfile: { displayName: 'HTX', phone: '0901234567' } },
      mode: 'api',
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Sửa hồ sơ' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  expect(screen.getByRole('dialog', { name: question }).textContent).toContain('0901234567')
  fireEvent.click(screen.getByRole('button', { name: 'Không đồng ý' }))
  const paths = () => fetchMock.mock.calls.map(([url]) => String(url).split('/api/v1')[1])
  await waitFor(() => expect(paths()).toEqual(['/me/consents']))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  fireEvent.click(screen.getByRole('button', { name: 'Đồng ý và lưu' }))
  await waitFor(() => expect(paths()).toEqual(['/me/consents', '/me/consents', '/auth/me']))
})
