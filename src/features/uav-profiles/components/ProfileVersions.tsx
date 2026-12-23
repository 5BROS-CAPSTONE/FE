import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Panel from '@/components/ui/Panel'
import { formatMoment } from '@/features/requests/dates'
import type { ProfileVersion, UavProfile } from '@/types'
import SpecFacts from './SpecFacts'

export default function ProfileVersions({ profile }: { profile: UavProfile }) {
  const [viewing, setViewing] = useState<ProfileVersion | null>(null)
  return (
    <Panel title="Lịch sử phiên bản" aside={`${profile.versions.length} phiên bản`}>
      <ul className="divide-y divide-outline-variant">
        {profile.versions.map((version) => (
          <li key={version.version} className="flex items-start justify-between gap-3 px-5 py-4">
            <span className="min-w-0">
              <strong className="block font-semibold">Phiên bản v{version.version}</strong>
              <span className="block text-body-sm">{version.note}</span>
              <small className="block text-body-sm text-on-surface-variant">
                {version.createdBy} · {formatMoment(version.createdAt)}
              </small>
            </span>
            {version.version === profile.version ? (
              <Badge tone="success">Hiện hành</Badge>
            ) : (
              <Button
                variant="outline"
                aria-label={`Xem phiên bản v${version.version}`}
                onClick={() => setViewing(version)}
              >
                Xem
              </Button>
            )}
          </li>
        ))}
      </ul>
      {viewing && (
        <Modal
          tone="info"
          title={`${profile.model}, phiên bản v${viewing.version}`}
          description={`${viewing.note} · ${viewing.createdBy} · ${formatMoment(viewing.createdAt)}`}
          onClose={() => setViewing(null)}
          footer={<Button onClick={() => setViewing(null)}>Đóng</Button>}
        >
          <SpecFacts specs={viewing.specs} current={profile} />
        </Modal>
      )}
    </Panel>
  )
}
