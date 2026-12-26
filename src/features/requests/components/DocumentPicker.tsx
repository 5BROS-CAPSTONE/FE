import FilePicker from '@/components/ui/FilePicker'
import { documentAccept, documentHint, documentProblem } from '../documentRules'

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
}

export default function DocumentPicker({ note, sent = [], ...rest }: DocumentPickerProps) {
  return (
    <FilePicker
      {...rest}
      accept={documentAccept}
      hint={[note, documentHint()].filter(Boolean).join(' ')}
      check={(file, names) => documentProblem(file, [...sent, ...names])}
    />
  )
}
