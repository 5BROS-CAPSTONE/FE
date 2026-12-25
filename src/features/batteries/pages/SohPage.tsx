import { recordSoh } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { currentSoh, sohRowErrors, type SohRow } from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { formatDay, vnDate } from '@/features/requests/dates'
import { RuleError } from '@/features/requests/ticketRules'
import type { SohSource } from '@/types'
import { readSohFile, sohTemplate } from '../sohFile'

type Mode = 'manual' | 'file'

export default function SohPage() {
  const [mode, setMode] = useState<Mode>('manual')
  const [saved, setSaved] = useState('')
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Pin', to: '/pin' }, { label: 'Cập nhật SoH' }]}
        title="Cập nhật SoH"
        subtitle="SoH là sức khỏe của pin so với lúc mới. Mỗi lần lưu thêm một bản đo, không ghi đè bản cũ."
      />
      <div className="mx-auto max-w-3xl">
        <div className="mb-5">
          <Segmented
            name="soh-mode"
            label="Cách nhập"
            value={mode}
            onChange={(value) => {
              setMode(value)
              setSaved('')
            }}
            options={[
              { value: 'manual', label: 'Nhập tay', icon: 'edit' },
              { value: 'file', label: 'Nhập từ file', icon: 'upload_file' },
            ]}
          />
        </div>
        {saved && <Notice tone="success">{saved}</Notice>}
        {mode === 'manual' ? <ManualForm onSaved={setSaved} /> : <FileForm onSaved={setSaved} />}
      </div>
    </>
  )
}

/** Lưu bản đo rồi báo các chuyến bay có SoH hiện hành thay đổi. */
function useSaveSoh(onSaved: (message: string) => void) {
  const { requests, getDrone, act, remote } = useFleetWork()
  return (rows: SohRow[], source: SohSource, done: string, original?: File) => {
    onSaved('')
    return act(
      recordSoh(rows, source, original),
      'Đã lưu SoH.',
      (draft, actor, droneIds) => {
        for (const id of droneIds)
          reviewFlights(draft, actor, [id], `SoH pin của ${getDrone(id)?.name ?? id} vừa thay đổi.`)
      },
      (droneIds) => {
        const flights = remote ? 0 : plannedFlights(requests, droneIds).length
        onSaved(flights ? `${done} SoH thay đổi nên ${flights} chuyến bay cần Manager xem lại.` : done)
      },
    )
  }
}

function ManualForm({ onSaved }: { onSaved: (message: string) => void }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { fleet, requests, getProfile } = useFleetWork()
  const save = useSaveSoh(onSaved)
  const batteries = fleet.batteries.filter((battery) => !battery.retired && !battery.retiredAt)
  const [code, setCode] = useState(() => batteries.find((item) => item.code === params.get('pin'))?.code ?? '')
  const [value, setValue] = useState('')
  const [date, setDate] = useState(() => vnDate(new Date()))
  const [error, setError] = useState('')
  const battery = batteries.find((item) => item.code === code)
  const amount = value.trim() ? Number(value.replace(',', '.')) : NaN
  const changes = !!battery?.droneId && !Number.isNaN(amount) && amount !== currentSoh(battery).value
  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        if (!code) return setError('Vui lòng chọn pin')
        const problem = await save(
          [{ line: 1, serial: code, value: amount, date }],
          'MANUAL',
          `Đã lưu SoH ${amount}% cho ${code}.`,
        )
        setError(problem ?? '')
        if (!problem) setValue('')
      }}
    >
      <Panel title="Bản đo mới">
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          {error && (
            <Notice tone="error" alert className="sm:col-span-2">
              {error}
            </Notice>
          )}
          <div className="sm:col-span-2">
            <Field label="Pin" htmlFor="soh-battery" required>
              <Select
                id="soh-battery"
                value={code}
                placeholder="Chọn pin"
                onChange={setCode}
                options={batteries.map((item) => ({
                  value: item.code,
                  label: `${item.code} (${getProfile(item.profileId)?.model} · SoH: ${currentSoh(item).value}% · ${formatDay(currentSoh(item).date)})`,
                }))}
              />
            </Field>
          </div>
          <Field label="SoH (%)" htmlFor="soh-value" required hint="Giá trị hợp lệ từ 0 đến 100">
            <NumberInput id="soh-value" unit="%" value={value} onChange={setValue} />
          </Field>
          <Field label="Ngày đo" htmlFor="soh-date" required hint="Không ở tương lai">
            <input
              id="soh-date"
              type="date"
              className={inputClass()}
              max={vnDate(new Date())}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          {changes && battery.droneId && date >= currentSoh(battery).date && (
            <div className="sm:col-span-2">
              <FlightImpact
                target={'/drones/' + battery.droneId}
                flights={plannedFlights(requests, [battery.droneId])}
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-outline-variant p-5">
          <Button variant="secondary" onClick={() => navigate(fleetPaths.batteries)}>
            Về danh sách pin
          </Button>
          <Button type="submit" icon="save">
            Lưu bản đo
          </Button>
        </div>
      </Panel>
    </form>
  )
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([sohTemplate], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'mau-soh.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function FileForm({ onSaved }: { onSaved: (message: string) => void }) {
  const { fleet } = useFleetWork()
  const save = useSaveSoh(onSaved)
  const [file, setFile] = useState<{ original: File; name: string; rows: SohRow[] } | null>(null)
  const [error, setError] = useState('')
  const errors = file ? sohRowErrors(fleet, file.rows, vnDate(new Date())) : []
  const choose = async (chosen: File | undefined) => {
    if (!chosen) return
    onSaved('')
    setError('')
    setFile(null)
    try {
      setFile({ original: chosen, name: chosen.name, rows: await readSohFile(chosen) })
    } catch (failure) {
      setError(failure instanceof RuleError ? failure.message : 'Không đọc được file này. Hãy lưu lại rồi thử lần nữa.')
    }
  }
  return (
    <Panel
      title="File SoH"
      aside={
        <button type="button" className="font-semibold text-primary underline" onClick={downloadTemplate}>
          Tải file mẫu
        </button>
      }
    >
      <div className="space-y-4 p-5">
        {error && (
          <Notice tone="error" alert className="">
            {error}
          </Notice>
        )}
        <Field
          label="Chọn file .xlsx hoặc .csv"
          htmlFor="soh-file"
          required
          hint="Các cột yêu cầu: serial, SoH %, ngày đo"
        >
          <input
            id="soh-file"
            type="file"
            accept=".xlsx,.csv"
            className={`${inputClass()} py-2`}
            // Sửa file xong chọn lại đúng tên cũ vẫn phải đọc lại.
            onClick={(event) => {
              event.currentTarget.value = ''
            }}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
        </Field>
        {file && errors.length > 0 && (
          <>
            <Notice tone="error" alert className="">
              {file.name}: tổng {file.rows.length} dòng · {errors.length} dòng lỗi. Không lưu dòng nào, sửa file rồi
              chọn lại.
            </Notice>
            <div className="overflow-hidden rounded-lg border border-outline-variant">
              <DataTable
                label="Dòng lỗi"
                unit="dòng lỗi"
                rows={errors}
                keyOf={(item) => String(item.line)}
                columns={[
                  { label: 'Số dòng', cell: (item) => item.line },
                  { label: 'Serial', cell: (item) => item.serial },
                  { label: 'Lý do', cell: (item) => item.reason },
                ]}
              />
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" icon="delete" onClick={() => setFile(null)}>
                Xóa file
              </Button>
            </div>
          </>
        )}
        {file && !errors.length && (
          <>
            <Notice tone="success" className="">
              {file.name} có {file.rows.length} dòng, không có lỗi.
            </Notice>
            <div className="overflow-hidden rounded-lg border border-outline-variant">
              <DataTable
                label="Bản đo trong file"
                unit="bản đo"
                rows={file.rows}
                keyOf={(row) => String(row.line)}
                columns={[
                  { label: 'Số dòng', cell: (row) => row.line },
                  { label: 'Serial', cell: (row) => row.serial },
                  { label: 'SoH (%)', cell: (row) => `${row.value}%` },
                  { label: 'Ngày đo', cell: (row) => formatDay(row.date) },
                ]}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setFile(null)}>
                Xóa file
              </Button>
              <Button
                icon="save"
                onClick={async () => {
                  const problem = await save(
                    file.rows,
                    'IMPORT',
                    `Đã lưu ${file.rows.length} bản đo từ ${file.name}.`,
                    file.original,
                  )
                  setError(problem ?? '')
                  if (!problem) setFile(null)
                }}
              >
                Lưu {file.rows.length} bản đo
              </Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
