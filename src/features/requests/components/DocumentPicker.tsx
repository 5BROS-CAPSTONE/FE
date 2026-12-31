import { useAuth } from '@/auth/authContext'
import FilePicker from '@/components/ui/FilePicker'
import { useConsent } from '@/hooks/useConsent'
import { useRequests } from '../requestsContext'
import { documentAccept, documentHint, documentProblem } from '../documentRules'
import { fileConsent } from '../ticketConsent'

interface DocumentPickerProps {
  id: string
  label: string
  note?: string
  required?: boolean
  error?: string
  names: string[]
  /** File đã gửi trước đó: tính vào giới hạn nhưng không bỏ được nữa. */
  sent?: string[]
  onChange: (names: string[]) => void
  onFiles?: (files: File[]) => void
}

/** Khách chọn file xong thì phải đồng ý, file mới được thêm vào phiếu. Nhân viên làm hộ khách thì không hỏi. */
export default function DocumentPicker({ note, sent = [], ...rest }: DocumentPickerProps) {
  const { remote } = useRequests()
  const { session } = useAuth()
  const { ask, popup } = useConsent()
  const isCustomer = session?.user.roles.includes('CUSTOMER')
  return (
    <>
      <FilePicker
        {...rest}
        accept={documentAccept}
        hint={[note, documentHint(remote)].filter(Boolean).join(' ')}
        check={(file, names) => documentProblem(file, [...sent, ...names], remote)}
        confirm={(names, accept) => ask(isCustomer ? fileConsent(names) : null, accept)}
      />
      {popup}
    </>
  )
}
