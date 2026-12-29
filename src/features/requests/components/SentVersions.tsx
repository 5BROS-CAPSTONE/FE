import Panel from '@/components/ui/Panel'
import { formatMoment } from '../dates'
import { changedRows, type SentVersion } from '../sentVersions'
import { Facts } from './TicketParts'

/** Bản khách gửi đầu tiên và những ô đã đổi ở mỗi lần bổ sung. Mới gửi một lần thì không cần hiện. */
export default function SentVersions({ title, versions }: { title: string; versions: SentVersion[] }) {
  if (versions.length < 2) return null
  return (
    <Panel title={title}>
      <ol className="divide-y divide-outline-variant">
        {versions.map(({ at, rows }, index) => {
          const changes = index ? changedRows(versions[index - 1].rows, rows) : []
          return (
            <li key={index} className="space-y-3 p-5">
              <p className="text-body-md font-semibold">
                {index ? `Lần ${index + 1} · Bổ sung` : 'Lần 1 · Bản ban đầu'}
                <span className="ml-2 text-body-sm font-normal text-on-surface-variant">{formatMoment(at)}</span>
              </p>
              {!index ? (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-primary">Xem nội dung ban đầu</summary>
                  <div className="mt-4">
                    <Facts items={rows.map(({ label, value }) => [label, value])} />
                  </div>
                </details>
              ) : changes.length ? (
                <div className="overflow-x-auto">
                  <table className="compare-table !min-w-0 table-fixed break-words">
                    <thead>
                      <tr>
                        <th scope="col">Thông tin</th>
                        <th scope="col">Trước</th>
                        <th scope="col">Sau</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changes.map((change) => (
                        <tr key={change.label} data-changed>
                          <th scope="row">{change.label}</th>
                          <td>{change.before}</td>
                          <td>{change.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-body-sm text-on-surface-variant">
                  Không sửa ô nào, chỉ gửi nội dung bổ sung hoặc file.
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
