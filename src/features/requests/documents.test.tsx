import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { seedRequests } from '@/mocks/requests'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { ConfirmDialog, Conversation } from './components/TicketParts'
import { documentProblem } from './documentRules'
import { fieldTicketErrors, proposalFromField, saveFieldDraft, supplementFieldTicket } from './fieldTicketRules'
import type { FieldTicketInput } from './types'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
const open = (route: string) => {
  render(renderWorkspace(<Router />, { portal: 'customer', route, user: customer }))
  return userEvent.setup({ applyAccept: false })
}
const file = (name: string, content = '%PDF-1.7', type = 'application/pdf') => new File([content], name, { type })
const sized = (item: File, size: number) => Object.defineProperty(item, 'size', { value: size })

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

describe('kiểm tra file', () => {
  it('nhận PDF, JPG, PNG đúng nội dung', async () => {
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'a.png', {
      type: 'image/png',
    })
    const jpg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'a.jpg', { type: 'image/jpeg' })
    for (const item of [file('a.pdf'), png, jpg]) expect(await documentProblem(item, [])).toBeNull()
  })

  it('từ chối sai loại, đổi đuôi, trùng tên, quá nặng và quá số lượng', async () => {
    expect(await documentProblem(file('a.docx', 'x', 'application/msword'), [])).toContain('chỉ nhận PDF')
    expect(await documentProblem(file('gia.pdf', 'MZ khong phai pdf'), [])).toContain('không đúng loại')
    expect(await documentProblem(file('a.pdf'), ['a.pdf'])).toContain('trùng tên')
    expect(await documentProblem(sized(file('a.pdf'), 20_000_000), [])).toContain('phải dưới 20 MB')
    expect(await documentProblem(sized(file('a.pdf'), 19_999_999), [])).toBeNull()
    expect(await documentProblem(sized(file('a.jpg', 'x', 'image/jpeg'), 10_000_001), [])).toContain('tối đa 10 MB')
    const ten = Array.from({ length: 10 }, (_, index) => `${index}.pdf`)
    expect(await documentProblem(file('a.pdf'), ten)).toContain('tối đa 10 file')
  })
})

describe('giấy tờ đất', () => {
  const data = () => seedRequests('KH-0928', 'Nguyễn Văn An')
  const me = { customerId: 'KH-0928', name: 'Nguyễn Văn An', now: '2026-12-26T03:00:00.000Z' }

  it('sửa cánh đồng chỉ cần giấy tờ khi đổi ranh giới hoặc diện tích', () => {
    const field = data().fields.find((item) => item.id === 'CD-001')!
    const input = (patch: Partial<FieldTicketInput['proposal']>): FieldTicketInput => ({
      title: 'Sửa',
      action: 'EDIT_FIELD',
      fieldId: field.id,
      proposal: { ...proposalFromField(field), ...patch },
      attachments: [],
    })
    expect(fieldTicketErrors(input({ name: 'Tên mới' }), true, field)).toEqual({})
    const moved = { polygon: field.polygon.slice(0, -1) }
    expect(fieldTicketErrors(input(moved), true, field).attachments).toContain('giấy tờ đất')
    expect(fieldTicketErrors(input({ areaMode: 'AREA', areaHa: '9' }), true, field).attachments).toBeTruthy()
    expect(fieldTicketErrors({ ...input(moved), attachments: ['so-do.pdf'] }, true, field)).toEqual({})
  })

  it('phiếu ngưng không giữ giấy tờ; bổ sung nối thêm và không vượt 10 file', () => {
    const store = data()
    const code = saveFieldDraft(store, me, null, {
      title: 'Ngưng',
      action: 'DEACTIVATE_FIELD',
      fieldId: 'CD-001',
      proposal: proposalFromField(store.fields[0]),
      attachments: ['a.pdf'],
    })
    const ticket = store.fieldTickets.find((item) => item.code === code)!
    expect(ticket.attachments).toEqual([])
    Object.assign(ticket, { status: 'NEEDS_INFO', needPhase: 'pre', attachments: ['cu.pdf'] })
    const ten = Array.from({ length: 10 }, (_, index) => `${index}.pdf`)
    expect(() => supplementFieldTicket(store, me, code, 'Gửi thêm', ten)).toThrow('tối đa 10 file')
    supplementFieldTicket(store, me, code, 'Gửi thêm', ['moi.pdf'])
    expect(ticket.attachments).toEqual(['cu.pdf', 'moi.pdf'])
  })

  it('thêm cánh đồng: thiếu giấy tờ thì báo, chọn file thì gửi được và hiện trên phiếu', async () => {
    const user = open('/customer/phieu-canh-dong/moi?hanhDong=ADD_FIELD')
    await user.type(screen.getByLabelText(/Tên phiếu/), 'Thêm ruộng bờ kênh')
    await user.type(screen.getByLabelText(/Tên cánh đồng/), 'Ruộng bờ kênh')
    await user.click(screen.getByRole('radio', { name: /diện tích/i }))
    await user.type(screen.getByLabelText(/Diện tích/, { selector: 'input:not([type=radio])' }), '1.2')
    await user.click(screen.getByRole('button', { name: 'Gửi phiếu' }))
    expect(screen.getByText('Vui lòng đính kèm giấy tờ đất')).toBeTruthy()

    await user.upload(screen.getByLabelText(/^Giấy tờ đất/), [
      file('so-do.pdf'),
      file('nham.pdf'),
      file('bang.xlsx', 'x', 'application/vnd.ms-excel'),
    ])
    await user.click(await screen.findByRole('button', { name: 'Đồng ý và thêm file' }))
    expect(await screen.findByText(/bang.xlsx: chỉ nhận PDF/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Bỏ file nham.pdf' }))
    expect(screen.queryByText('nham.pdf')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Gửi phiếu' }))
    expect(screen.getByRole('heading', { name: 'Thêm ruộng bờ kênh' })).toBeTruthy()
    expect(screen.getByText('so-do.pdf')).toBeTruthy()
  })
})

describe('tài liệu phiếu nhiệm vụ', () => {
  it('gửi kèm khi bổ sung và hiện trên phiếu', async () => {
    const user = open('/customer/quan-ly-phieu/S8-022')
    const step = within(screen.getByRole('region', { name: 'Bước tiếp theo' }))
    await user.type(step.getByLabelText(/Nội dung bổ sung/), 'Vào từ QL51')
    await user.upload(step.getByLabelText(/Tài liệu gửi thêm/), file('loi-vao.pdf'))
    await user.click(await screen.findByRole('button', { name: 'Đồng ý và thêm file' }))
    expect(await step.findByText('loi-vao.pdf')).toBeTruthy()
    await user.click(step.getByRole('button', { name: 'Gửi bổ sung' }))
    expect(step.getByText('Đang chờ tiếp nhận')).toBeTruthy()
    expect(screen.getByText(/loi-vao\.pdf/)).toBeTruthy()
  })

  it('lưu nháp giữ file đã chọn', async () => {
    const user = open('/customer/quan-ly-phieu/moi')
    await user.selectOptions(screen.getByLabelText(/^Loại nhiệm vụ/), 'Tưới cây')
    await user.upload(screen.getByLabelText(/Tài liệu đính kèm/), file('so-do.pdf'))
    await user.click(await screen.findByRole('button', { name: 'Đồng ý và thêm file' }))
    await screen.findByText('so-do.pdf')
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByRole('heading', { name: 'Sửa bản nháp' })).toBeTruthy()
    expect(screen.getByText('so-do.pdf')).toBeTruthy()
  })
})

describe('khóa nút khi đang gửi', () => {
  it('bấm nhiều lần chỉ gửi một lần, lỗi thì mở lại nút', async () => {
    let answer: (problem: string | null) => void = () => {}
    const onConfirm = vi.fn(() => new Promise<string | null>((resolve) => (answer = resolve)))
    const onClose = vi.fn()
    render(<ConfirmDialog title="Tiếp nhận?" description="x" confirm="Tiếp nhận" {...{ onConfirm, onClose }} />)
    const button = screen.getByRole('button', { name: 'Tiếp nhận' }) as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(button)
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('Đang gửi…')
    await act(async () => answer('Phiếu đã đổi trạng thái'))
    expect(screen.getByRole('alert').textContent).toBe('Phiếu đã đổi trạng thái')
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    await act(async () => answer(null))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('mất kết nối thì báo gửi lại và giữ nội dung đã gõ', async () => {
    render(<Conversation messages={[]} onSend={() => Promise.reject(new Error('mất mạng'))} />)
    const box = screen.getByLabelText('Nội dung trao đổi') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'Khi nào bay?' } })
    fireEvent.submit(box.form!)
    expect(await screen.findByText('Chưa gửi được. Hãy thử lại.')).toBeTruthy()
    expect(box.value).toBe('Khi nào bay?')
  })
})
