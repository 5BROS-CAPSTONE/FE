import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import Modal from '@/components/ui/Modal'
import Panel from '@/components/ui/Panel'
import { formatMoment } from '@/features/requests/dates'
import type { ProfileVersion, UavProfile } from '@/types'
import SpecFacts from './SpecFacts'

export default function ProfileVersions({ profile }: { profile: UavProfile }) {
  const [viewing, setViewing] = useState<ProfileVersion | null>(null)
  return (
    <Panel title="Lịch sử phiên bản" aside={`${profile.versions.length} phiên bản`}>
      <DataTable
        label="Lịch sử phiên bản"
        rows={profile.versions}
        keyOf={(version) => String(version.version)}
        columns={[
          { label: 'Phiên bản', cell: (version) => <strong className="font-semibold">v{version.version}</strong> },
          { label: 'Ngày tạo', cell: (version) => formatMoment(version.createdAt) },
          { label: 'Người tạo', cell: (version) => version.createdBy },
          { label: 'Lý do sửa', cell: (version) => version.note || '—' },
          {
            label: 'Thao tác',
            cell: (version) =>
              version.version === profile.version ? (
                <Badge tone="success">Hiện hành</Badge>
              ) : (
                <Button
                  variant="outline"
                  aria-label={`Xem phiên bản v${version.version}`}
                  onClick={() => setViewing(version)}
                >
                  Xem
                </Button>
              ),
          },
        ]}
      />
      {viewing && (
        <Modal
          tone="info"
          title={`Thông số ${profile.model} – phiên bản v${viewing.version}`}
          description={`Tạo ngày ${formatMoment(viewing.createdAt)} · Người tạo: ${viewing.createdBy} · Lý do: ${viewing.note || '—'}`}
          onClose={() => setViewing(null)}
          footer={<Button onClick={() => setViewing(null)}>Đóng</Button>}
        >
          <SpecFacts specs={viewing.specs} current={profile} />
        </Modal>
      )}
    </Panel>
  )
}
