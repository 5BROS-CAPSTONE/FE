import Button from './Button'
import Modal from './Modal'

/** Trùng ConsentRequest.Item bên BE. Nhật ký chỉ lưu loại thông tin, không lưu nội dung. */
export type ConsentKind = 'FILE' | 'FIELD_ADDRESS' | 'FIELD_LOCATION' | 'FULL_NAME' | 'DISPLAY_NAME' | 'PHONE'

export interface ConsentRequest {
  /** Từng loại thông tin sắp gửi, để khách biết đúng mình đang đưa gì. */
  items: string[]
  kinds: ConsentKind[]
  fileCount?: number
  purpose: string
  viewers: string
  /** Chữ trên nút đồng ý, nói rõ việc xảy ra sau khi bấm. */
  confirm: string
}

interface ConsentDialogProps {
  request: ConsentRequest
  busy?: boolean
  error?: string
  onAgree: () => void
  onDecline: () => void
}

/** Hỏi khách trước khi gửi file hoặc thông tin cá nhân. Đóng hộp thoại cũng là không đồng ý. */
export default function ConsentDialog({ request, busy, error, onAgree, onDecline }: ConsentDialogProps) {
  return (
    <Modal
      title="Bạn đồng ý cung cấp thông tin này?"
      description="Thông tin dưới đây có thể chứa dữ liệu cá nhân của bạn."
      tone="info"
      icon="privacy_tip"
      keepOpen
      onClose={onDecline}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onDecline}>
            Không đồng ý
          </Button>
          <Button icon="check" disabled={busy} onClick={onAgree}>
            {busy ? 'Đang ghi nhận…' : request.confirm}
          </Button>
        </>
      }
    >
      <dl className="space-y-4 text-sm">
        <div>
          <dt className="text-on-surface-variant">Thông tin gửi đi</dt>
          <dd className="mt-1">
            <ul className="list-disc space-y-1 pl-5 font-medium">
              {request.items.map((item) => (
                <li key={item} className="break-words">
                  {item}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Dùng để</dt>
          <dd className="mt-1 font-medium">{request.purpose}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Người xem được</dt>
          <dd className="mt-1 font-medium">{request.viewers}</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm text-on-surface-variant">
        Nếu bạn không đồng ý, thông tin chưa được gửi và nội dung đã nhập vẫn còn trên màn hình.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error">
          {error}
        </p>
      )}
    </Modal>
  )
}
