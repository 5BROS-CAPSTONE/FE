import { useState } from 'react'
import { errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Icon from '@/components/ui/Icon'
import { downloadFile } from '../ticketClient'
import type { FieldTicket, MissionTicket } from '../types'

type Document = NonNullable<MissionTicket['documents']>[number]

/** File khách gửi kèm phiếu. Phiếu lấy từ máy chủ thì bấm vào tên để tải về. */
export default function TicketFiles({ ticket }: { ticket: FieldTicket | MissionTicket }) {
  const { session } = useAuth()
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  if (!ticket.documents) return ticket.attachments?.join('\n') || 'Không có'
  if (!ticket.documents.length) return 'Không có'
  const download = async (file: Document) => {
    setBusy(file.id)
    setProblem('')
    try {
      const url = URL.createObjectURL(await downloadFile(session?.accessToken ?? '', file.ticketId, file.id))
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setProblem(errorMessage(error))
    }
    setBusy('')
  }
  return (
    <>
      <ul className="space-y-1">
        {ticket.documents.map((file) => (
          <li key={file.id}>
            <button
              type="button"
              disabled={!!busy}
              className="inline-flex min-h-11 items-center gap-2 text-left text-primary underline underline-offset-4"
              onClick={() => void download(file)}
            >
              <Icon name="download" size={18} />
              {busy === file.id ? 'Đang tải…' : file.name}
            </button>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="text-sm text-error">
          {problem}
        </p>
      )}
    </>
  )
}
