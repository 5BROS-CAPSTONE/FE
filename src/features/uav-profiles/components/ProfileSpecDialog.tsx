import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { formatMoment } from '@/features/requests/dates'
import type { ProfileVersion, UavProfile } from '@/types'
import SpecFacts from './SpecFacts'

interface ProfileSpecDialogProps {
  profile: UavProfile
  version: ProfileVersion
  onClose: () => void
  /** Mở trang chi tiết, dùng khi xem nhanh từ danh sách. */
  onOpen?: () => void
}

/** Thông số của một phiên bản; phiên bản cũ thì chỉ rõ mục khác bản hiện hành. */
export default function ProfileSpecDialog({ profile, version, onClose, onOpen }: ProfileSpecDialogProps) {
  return (
    <Modal
      wide
      tone="info"
      title={`Thông số ${profile.model} – phiên bản v${version.version}`}
      description={`Tạo ngày ${formatMoment(version.createdAt)} · Người tạo: ${version.createdBy} · Lý do: ${version.note || '—'}`}
      onClose={onClose}
      footer={
        <>
          {onOpen && (
            <Button variant="outline" onClick={onOpen}>
              Mở trang chi tiết
            </Button>
          )}
          <Button onClick={onClose}>Đóng</Button>
        </>
      }
    >
      <SpecFacts specs={version.specs} current={version.version === profile.version ? undefined : profile} />
    </Modal>
  )
}
