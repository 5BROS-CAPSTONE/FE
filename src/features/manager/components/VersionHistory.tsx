import Panel from '@/components/ui/Panel'
import { formatMoment } from '@/features/requests/dates'
import type { FlightLog } from '@/features/requests/types'

/** Các phiên bản kế hoạch trước, chưa sửa lần nào thì không hiện. */
export default function VersionHistory({ history }: { history: FlightLog['history'] }) {
  if (!history.length) return null
  return (
    <Panel title="Các phiên bản trước">
      <ul className="divide-y divide-outline-variant">
        {history.map((version) => (
          <li key={version.version} className="px-5 py-4">
            <strong className="font-semibold">Phiên bản {version.version}</strong>
            <p className="mt-1 text-body-sm">{version.text}</p>
            <p className="mt-1 text-body-sm text-on-surface-variant">
              Đổi lúc {formatMoment(version.at)}. Lý do: {version.reason}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
