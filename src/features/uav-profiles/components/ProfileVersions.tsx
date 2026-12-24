import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import Panel from '@/components/ui/Panel'
import { formatMoment } from '@/features/requests/dates'
import type { ProfileVersion, UavProfile } from '@/types'
import ProfileSpecDialog from './ProfileSpecDialog'

export default function ProfileVersions({ profile }: { profile: UavProfile }) {
  const [viewing, setViewing] = useState<ProfileVersion | null>(null)
  return (
    <Panel title="Lịch sử phiên bản" icon="history" aside={`${profile.versions.length} phiên bản`}>
      <DataTable
        label="Lịch sử phiên bản"
        rows={profile.versions}
        keyOf={(version) => String(version.version)}
        columns={[
          { label: 'Phiên bản', cell: (version) => <Badge>v{version.version}</Badge> },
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
      {viewing && <ProfileSpecDialog profile={profile} version={viewing} onClose={() => setViewing(null)} />}
    </Panel>
  )
}
