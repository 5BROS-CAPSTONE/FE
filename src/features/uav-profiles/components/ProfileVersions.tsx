import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { formatMoment } from '@/features/requests/dates'
import type { ProfileVersion, UavProfile } from '@/types'
import { specChanges } from '../profileFields'
import ProfileSpecDialog from './ProfileSpecDialog'

/** Các phiên bản từ mới đến cũ, mỗi bản ghi rõ đã đổi gì so với bản ngay trước. */
export default function ProfileVersions({ profile }: { profile: UavProfile }) {
  const [viewing, setViewing] = useState<ProfileVersion | null>(null)
  return (
    <section className="profile-block">
      <h3>Lịch sử phiên bản</h3>
      <ol className="version-timeline">
        {profile.versions.map((version, index) => {
          const before = profile.versions[index + 1]
          const current = version.version === profile.version
          return (
            <li key={version.version} data-current={current || undefined}>
              <div>
                <strong>v{version.version}</strong>
                {current ? (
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
              </div>
              {version.note && <p>{version.note}</p>}
              {before && (
                <ul>
                  {specChanges(before.specs, version.specs).map(({ label, from, to }) => (
                    <li key={label}>
                      {label}: {from} → <b>{to}</b>
                    </li>
                  ))}
                </ul>
              )}
              <small>
                {version.createdBy} · {formatMoment(version.createdAt)}
              </small>
            </li>
          )
        })}
      </ol>
      {viewing && <ProfileSpecDialog profile={profile} version={viewing} onClose={() => setViewing(null)} />}
    </section>
  )
}
