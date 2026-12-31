import { useState } from 'react'
import { Field } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'

interface FilePickerProps {
  id: string
  label: string
  hint: string
  accept: string
  required?: boolean
  error?: string
  /** Tên các file đã chọn. */
  names: string[]
  onChange: (names: string[]) => void
  /** Các file vừa nhận, cho màn cần gửi nội dung file lên máy chủ. */
  onFiles?: (files: File[]) => void
  /** Câu lỗi khi không nhận file, null khi nhận được. */
  check: (file: File, names: string[]) => Promise<string | null>
  /** Hỏi khách trước khi nhận các file hợp lệ; chưa gọi `accept` thì file chưa được thêm. */
  confirm?: (names: string[], accept: () => void) => void
}

/** Chọn nhiều file: file sai thì báo lý do, file đúng vẫn được giữ. */
export default function FilePicker({
  id,
  label,
  hint,
  accept,
  required,
  error,
  names,
  onChange,
  onFiles,
  check,
  confirm = (_, accept) => accept(),
}: FilePickerProps) {
  const [problems, setProblems] = useState<string[]>([])
  const [checking, setChecking] = useState(false)

  const add = async (files: File[]) => {
    setChecking(true)
    const accepted = [...names]
    const refused: string[] = []
    const taken: File[] = []
    for (const file of files) {
      const problem = await check(file, accepted).catch(() => `${file.name}: không đọc được file.`)
      if (problem) refused.push(problem)
      else {
        accepted.push(file.name)
        taken.push(file)
      }
    }
    setChecking(false)
    setProblems([...new Set(refused)])
    if (!taken.length) return
    confirm(
      taken.map((file) => file.name),
      () => {
        onFiles?.(taken)
        onChange(accepted)
      },
    )
  }

  const shownError = problems.join(' ') || error
  return (
    <div className="space-y-2">
      <Field label={label} htmlFor={id} required={required} hint={hint} error={shownError}>
        <input
          id={id}
          type="file"
          multiple
          accept={accept}
          disabled={checking}
          // Ẩn dòng "Không có tệp nào được chọn" của trình duyệt, vì file đã chọn nằm ở danh sách bên dưới.
          className={`${inputClass(shownError)} py-2 !text-transparent file:text-on-surface`}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            // Bỏ file rồi chọn lại đúng file đó vẫn phải nhận.
            event.target.value = ''
            if (files.length) void add(files)
          }}
        />
      </Field>
      {names.length > 0 && (
        <ul aria-label={`File đã chọn cho ${label}`} className="space-y-2">
          {names.map((name) => (
            <li
              key={name}
              className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-low pl-3"
            >
              <Icon name="description" size={18} className="shrink-0 text-on-surface-variant" />
              <span className="min-w-0 flex-1 break-words text-sm">{name}</span>
              <button
                type="button"
                aria-label={`Bỏ file ${name}`}
                disabled={checking}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-surface-variant hover:text-error"
                onClick={() => {
                  setProblems([])
                  onChange(names.filter((item) => item !== name))
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
