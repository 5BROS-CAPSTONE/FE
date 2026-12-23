import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import type { LandingPoint, Station } from '@/features/requests/types'
import StationMap from '../components/StationMap'
import { staffPaths } from '../paths'
import {
  emptyStation,
  pointUseLabels,
  positionOf,
  saveStation,
  stationErrors,
  stationInput,
  stationLogs,
  type PointInput,
  type StationErrors,
  type StationInput,
} from '../stationRules'

export default function StationFormPage() {
  const { id } = useParams()
  const { data } = useRequests()
  const station = data.stations.find((item) => item.id === id)
  if (id && !station) return <TicketNotFound backTo={staffPaths.stations} text="Không có trạm này" />
  return <StationForm key={id} station={station} />
}

type TextKey = Exclude<keyof StationInput, 'points'>

function StationForm({ station }: { station?: Station }) {
  const { data, run } = useRequests()
  const navigate = useNavigate()
  const [input, setInput] = useState(() => (station ? stationInput(station) : emptyStation()))
  const [errors, setErrors] = useState<StationErrors>({})
  const [problem, setProblem] = useState('')
  const affected = station ? stationLogs(data, station.id) : []
  const position = positionOf(input)
  const radiusKm = Number(input.radiusKm) || 0
  const mark = position && [{ id: 'station', label: input.name || 'Trạm mới', position, radiusKm, active: true }]
  const back = () => navigate(station ? staffPaths.station(station.id) : staffPaths.stations)
  const set = (key: TextKey, value: string) => {
    setInput((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }
  const setPoint = (index: number, patch: Partial<PointInput>) => {
    setInput((current) => ({
      ...current,
      points: current.points.map((point, at) => (at === index ? { ...point, ...patch } : point)),
    }))
    setErrors((current) => ({ ...current, points: undefined, [`point-${index}`]: undefined }))
  }
  const addPoint = () =>
    setInput((current) => ({
      ...current,
      points: [
        ...current.points,
        {
          code: `P${Math.max(0, ...current.points.map((point) => Number(point.code.slice(1)) || 0)) + 1}`,
          name: '',
          latitude: current.latitude,
          longitude: current.longitude,
          use: 'BOTH',
          active: true,
        },
      ],
    }))
  const removePoint = (index: number) => {
    setInput((current) => ({ ...current, points: current.points.filter((_, at) => at !== index) }))
    setErrors({})
  }
  const save = () => {
    const found = stationErrors(data, station?.id ?? null, input)
    setErrors(found)
    const count = Object.keys(found).length
    const result = count
      ? null
      : run((draft, actor) => saveStation(draft, actor, station?.id ?? null, input), 'Đã lưu trạm.')
    if (result?.ok) return navigate(staffPaths.station(result.value))
    setProblem(result ? result.error : `Còn ${count} chỗ cần sửa, đã đánh dấu đỏ bên dưới.`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const text = (key: TextKey, label: string, options: { required?: boolean; placeholder?: string } = {}) => (
    <Field label={label} htmlFor={`station-${key}`} required={options.required} error={errors[key]}>
      <input
        id={`station-${key}`}
        className={inputClass(errors[key])}
        maxLength={200}
        placeholder={options.placeholder}
        value={input[key]}
        onChange={(event) => set(key, event.target.value)}
      />
    </Field>
  )
  const number = (key: TextKey, label: string, unit: string, required?: boolean) => (
    <Field label={label} htmlFor={`station-${key}`} required={required} error={errors[key]}>
      <NumberInput id={`station-${key}`} unit={unit} value={input[key]} onChange={(value) => set(key, value)} />
    </Field>
  )
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Trạm drone', to: '/tram-drone' }, { label: station ? station.id : 'Thêm mới' }]}
        title={station ? `Sửa ${station.name}` : 'Thêm trạm'}
      />
      {problem && (
        <Notice tone="error" alert>
          {problem}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <div className="min-w-0 space-y-5">
          <Panel title="1. Thông tin trạm">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {text('name', 'Tên trạm', { required: true })}
              {text('address', 'Địa chỉ')}
              {text('latitude', 'Vĩ độ', { required: true, placeholder: '10.790000' })}
              {text('longitude', 'Kinh độ', { required: true, placeholder: '106.950000' })}
              {number('radiusKm', 'Bán kính phục vụ', 'km', true)}
              {number('capacity', 'Sức chứa', 'drone', true)}
              {number('chargePorts', 'Số cổng sạc', 'cổng')}
              {text('hours', 'Giờ hoạt động', { placeholder: '06:00–18:00' })}
              {text('contact', 'Người phụ trách')}
              {text('phone', 'Điện thoại')}
              <div className="sm:col-span-2">
                <Field label="Ghi chú" htmlFor="station-note">
                  <textarea
                    id="station-note"
                    className={inputClass()}
                    maxLength={500}
                    value={input.note}
                    onChange={(event) => set('note', event.target.value)}
                  />
                </Field>
              </div>
            </div>
          </Panel>
          <Panel title="2. Điểm hạ cánh" aside="Cách trạm không quá 500 m">
            <div className="space-y-5 p-5">
              {errors.points && (
                <Notice tone="error" className="">
                  {errors.points}
                </Notice>
              )}
              {input.points.map((point, index) => (
                <fieldset key={point.code} className="space-y-3 rounded-lg border border-outline-variant p-4">
                  <legend className="px-1 text-sm font-semibold">Điểm {point.code}</legend>
                  {errors[`point-${index}`] && (
                    <p role="alert" className="text-body-sm text-error">
                      {errors[`point-${index}`]}
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tên điểm" htmlFor={`point-name-${index}`} required>
                      <input
                        id={`point-name-${index}`}
                        className={inputClass()}
                        maxLength={100}
                        value={point.name}
                        onChange={(event) => setPoint(index, { name: event.target.value })}
                      />
                    </Field>
                    <Field label="Dùng để" htmlFor={`point-use-${index}`}>
                      <Select
                        id={`point-use-${index}`}
                        value={point.use}
                        options={Object.entries(pointUseLabels).map(([value, label]) => ({ value, label }))}
                        onChange={(use) => setPoint(index, { use: use as LandingPoint['use'] })}
                      />
                    </Field>
                    <Field label="Vĩ độ" htmlFor={`point-lat-${index}`} required>
                      <input
                        id={`point-lat-${index}`}
                        inputMode="decimal"
                        className={inputClass()}
                        value={point.latitude}
                        onChange={(event) => setPoint(index, { latitude: event.target.value })}
                      />
                    </Field>
                    <Field label="Kinh độ" htmlFor={`point-lon-${index}`} required>
                      <input
                        id={`point-lon-${index}`}
                        inputMode="decimal"
                        className={inputClass()}
                        value={point.longitude}
                        onChange={(event) => setPoint(index, { longitude: event.target.value })}
                      />
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex min-h-11 items-center gap-2 text-body-md">
                      <input
                        type="checkbox"
                        checked={point.active}
                        onChange={(event) => setPoint(index, { active: event.target.checked })}
                      />
                      Đang hoạt động
                    </label>
                    {input.points.length > 1 && (
                      <Button
                        variant="danger-outline"
                        aria-label={`Xóa điểm ${point.code}`}
                        onClick={() => removePoint(index)}
                      >
                        Xóa điểm
                      </Button>
                    )}
                  </div>
                </fieldset>
              ))}
              <Button variant="outline" icon="add_location_alt" onClick={addPoint}>
                Thêm điểm hạ cánh
              </Button>
            </div>
          </Panel>
        </div>
        <aside className="space-y-5 lg:sticky lg:top-24">
          <Panel title="Xem trước vị trí">
            <div className="space-y-3 p-5">
              {mark ? (
                <>
                  {radiusKm > 0 && <StationMap title={`Bán kính phục vụ ${radiusKm} km`} stations={mark} />}
                  <StationMap
                    title="Trạm và các điểm hạ cánh"
                    closeUp
                    stations={mark}
                    points={input.points.flatMap((point) => {
                      const at = positionOf(point)
                      return at ? [{ id: point.code, label: point.code, position: at, active: point.active }] : []
                    })}
                  />
                </>
              ) : (
                <p className="text-body-sm text-on-surface-variant">Nhập vĩ độ và kinh độ để thấy trạm trên bản đồ.</p>
              )}
            </div>
          </Panel>
          <Panel title="Lưu trạm">
            <div className="space-y-3 p-5">
              {affected.length > 0 && (
                <Notice tone="warning" className="">
                  {affected.length} chuyến bay đang dùng trạm này. Đổi vị trí, bán kính hoặc điểm hạ cánh thì cần xem
                  lại kế hoạch: {affected.map(({ ticket }) => ticket.code).join(', ')}.
                </Notice>
              )}
              <Button type="submit" icon="save" className="w-full">
                Lưu trạm
              </Button>
              <Button variant="secondary" className="w-full" onClick={back}>
                Hủy
              </Button>
            </div>
          </Panel>
        </aside>
      </form>
    </>
  )
}
