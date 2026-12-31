import type { ConsentRequest } from '@/components/ui/ConsentDialog'
import type { FieldTicketInput } from './types'

/** Khớp với quyền xem phiếu bên BE: bản nháp là của riêng khách cho tới khi gửi. */
const viewers = 'Bạn. Sau khi gửi phiếu: Manager, quản trị viên và nhân viên được giao xử lý phiếu'

/** Hỏi ngay khi khách vừa chọn file, trước khi file được thêm vào phiếu. */
export const fileConsent = (names: string[]): ConsentRequest => ({
  items: names.map((name) => `File ${name}`),
  kinds: ['FILE'],
  fileCount: names.length,
  purpose: 'Xem xét và xử lý phiếu của bạn',
  viewers,
  confirm: 'Đồng ý và thêm file',
})

/** Địa chỉ và vị trí ruộng trên phiếu cánh đồng; giấy tờ đã hỏi lúc chọn file. */
export function fieldConsent({ action, proposal }: FieldTicketInput, submit: boolean): ConsentRequest | null {
  const address = proposal.address.trim()
  const located = proposal.polygon.length > 0
  if (action === 'DEACTIVATE_FIELD' || (!address && !located)) return null
  return {
    items: [
      ...(address ? [`Địa chỉ cánh đồng: ${address}`] : []),
      ...(located ? ['Vị trí và ranh giới cánh đồng trên bản đồ'] : []),
    ],
    kinds: [...(address ? (['FIELD_ADDRESS'] as const) : []), ...(located ? (['FIELD_LOCATION'] as const) : [])],
    purpose: 'Xác minh và cập nhật cánh đồng của bạn',
    viewers,
    confirm: submit ? 'Đồng ý và gửi' : 'Đồng ý và lưu nháp',
  }
}
