import { useState } from 'react'
import { apiRequest, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import { useRequests } from '@/features/requests/requestsContext'
import type { CustomerOption } from '@/features/requests/ticketApi'
import { customerContact } from '../common'

interface Props {
  id: string
  value: string
  disabled: boolean
  onChange: (id: string) => void
}

export default function CustomerPicker({ id, value, disabled, onChange }: Props) {
  const { session } = useAuth()
  const { data, remote } = useRequests()
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [verified, setVerified] = useState('')
  const [busy, setBusy] = useState(false)
  const lookup = async () => {
    const digits = phone.replace(/[ .-]/g, '')
    if (!/^[0-9]{9,15}$/.test(digits)) return setMessage('Nhập đủ số điện thoại từ 9 đến 15 chữ số.')
    setBusy(true)
    try {
      const matches = await apiRequest<CustomerOption[]>('/tickets/customers/search', session?.accessToken ?? '', {
        method: 'POST',
        body: JSON.stringify({ phone: digits }),
      })
      if (matches.length !== 1 || !data.customers.some((item) => item.id === matches[0].id))
        return setMessage(
          matches.length > 1
            ? 'Nhiều khách dùng chung số. Kiểm tra lại thông tin khách.'
            : 'Chưa tìm thấy khách đang hoạt động. Hãy tải lại danh sách.',
        )
      setVerified(matches[0].id)
      onChange(matches[0].id)
      setPhone('')
      setMessage('Đã chọn khách theo số điện thoại.')
    } catch (error) {
      setMessage(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const available = !remote || data.customers.some((item) => item.selectable)
  const customers = data.customers.filter(
    (item) => !remote || item.selectable === true || (disabled && value === item.id),
  )
  const labels = customers.map((item) => customerContact(data, item.id))
  const duplicates = new Set(labels.filter((label, index) => labels.indexOf(label) !== index))
  const options = customers.map((item, index) => ({
    value: item.id,
    label: labels[index] + (remote && duplicates.has(labels[index]) ? ' · Trùng thông tin' : ''),
  }))
  return (
    <div className="space-y-3">
      {!available && (
        <p role="alert">Chưa tải được danh sách khách đang hoạt động hoặc chưa có khách. Tải lại trước khi chọn.</p>
      )}
      <Field
        label={id === 'ticket-owner' ? 'Lập phiếu thay cho' : 'Khách sở hữu'}
        htmlFor={id}
        required
        hint={disabled ? 'Không đổi khách đã chọn.' : 'Kiểm tra tên và 4 số cuối điện thoại trước khi lưu.'}
      >
        <Select
          id={id}
          value={value}
          placeholder="Chọn khách hàng"
          disabled={disabled || busy}
          options={options}
          onChange={(id) => {
            if (remote && id !== verified && duplicates.has(customerContact(data, id))) {
              onChange('')
              setMessage('Tên và số cuối trùng nhau. Vui lòng tìm bằng số điện thoại đầy đủ.')
              return
            }
            setMessage('')
            onChange(id)
          }}
        />
      </Field>
      {remote && !disabled && (
        <Field label="Tìm bằng số điện thoại đầy đủ" htmlFor={id + '-phone'}>
          <div className="flex gap-2">
            <input
              id={id + '-phone'}
              type="tel"
              autoComplete="off"
              className={inputClass()}
              value={phone}
              disabled={busy}
              onChange={(event) => {
                setPhone(event.target.value)
                setMessage('')
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void lookup()
                }
              }}
            />
            <button type="button" className="text-primary" disabled={busy} onClick={() => void lookup()}>
              Tìm
            </button>
          </div>
          <p role="status">{message}</p>
        </Field>
      )}
    </div>
  )
}
