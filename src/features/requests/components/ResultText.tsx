import { Badge } from '@/components/ui/Badge'
import type { MissionResult } from '../types'

/** Nội dung một lần gửi kết quả, khách và Manager xem như nhau. */
export default function ResultText({ result }: { result: MissionResult }) {
  return (
    <>
      {result.level && (
        <p className="mb-2">
          <Badge tone={result.reason ? 'warning' : 'success'}>{result.level}</Badge>
        </p>
      )}
      <p className="whitespace-pre-line break-words text-body-md">{result.text}</p>
      {result.reason && (
        <p className="mt-1 whitespace-pre-line break-words text-body-md">Lý do chưa hoàn tất: {result.reason}</p>
      )}
    </>
  )
}
