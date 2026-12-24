import { useState, type ChangeEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Segmented from '@/components/ui/Segmented'
import { formatArea, measurePolygon, validatePolygon } from '@/features/operations/geometry'
import { proposedArea } from '../fieldTicketRules'
import { kmlMaxBytes, kmlMaxPlacemarks, parseKml, parsePoints, type KmlArea } from '../kml'
import type { AreaMode, FieldProposal } from '../types'
import FieldMap, { type MapShape } from './FieldMap'

const areaOptions = [
  { value: 'KML', label: 'Tải file KML', icon: 'upload_file' },
  { value: 'DRAW', label: 'Vẽ trên bản đồ', icon: 'draw' },
  { value: 'AREA', label: 'Nhập diện tích', icon: 'square_foot' },
] satisfies { value: AreaMode; label: string; icon: string }[]

const units = [
  { value: 'ha', label: 'ha' },
  { value: 'm2', label: 'm²' },
]
const messageOf = (failure: unknown, fallback: string) => (failure instanceof Error ? failure.message : fallback)

interface AreaEditorProps {
  proposal: FieldProposal
  /** Các hình đã có trên bản đồ, vẽ mờ để đối chiếu. */
  shapes: MapShape[]
  error?: string
  onChange: (patch: Partial<FieldProposal>) => void
  /** Lỗi đọc file KML, do form giữ chung với các lỗi khác. */
  onError: (message: string) => void
}

/** Nhập khu vực cánh đồng theo một trong ba cách: file KML, vẽ trên bản đồ, hoặc chỉ diện tích. */
export default function AreaEditor({ proposal, shapes, error, onChange, onError }: AreaEditorProps) {
  const [areas, setAreas] = useState<KmlArea[]>([])
  const [pasted, setPasted] = useState('')
  // Hệ thống lưu theo ha; m² chỉ là cách nhập.
  const [squareMeters, setSquareMeters] = useState<string | null>(null)

  const readKml = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (!file.name.toLowerCase().endsWith('.kml')) throw new Error('Chỉ nhận file có đuôi .kml.')
      if (file.size > kmlMaxBytes) throw new Error('File KML tối đa 5 MB.')
      const found = parseKml(await file.text())
      setAreas(found)
      // Nhiều vùng thì để người dùng tự chọn, không đoán thay.
      onChange({ polygon: found.length === 1 ? found[0].polygon : [], kmlName: file.name })
    } catch (failure) {
      setAreas([])
      onChange({ polygon: [], kmlName: '' })
      onError(messageOf(failure, 'Không đọc được file KML.'))
    }
  }

  const applyPasted = () => {
    try {
      onChange({ polygon: parsePoints(pasted) })
      setPasted('')
    } catch (failure) {
      onError(messageOf(failure, 'Không đọc được tọa độ.'))
    }
  }

  const area = proposedArea(proposal)
  const chosen = areas.findIndex((item) => item.polygon === proposal.polygon)
  const problem = proposal.polygon.length >= 3 ? validatePolygon(proposal.polygon) : null
  const drawing = proposal.areaMode === 'DRAW'
  return (
    <>
      <Field label="Khu vực" htmlFor="ticket-area-mode" required error={error}>
        <Segmented
          name="ticket-area-mode"
          label="Khu vực"
          options={areaOptions}
          value={proposal.areaMode}
          onChange={(areaMode) => {
            setAreas([])
            setSquareMeters(null)
            onChange(
              areaMode === 'AREA'
                ? { areaMode, polygon: [], kmlName: '' }
                : { areaMode, areaHa: '', ...(areaMode === 'KML' ? { polygon: [], kmlName: '' } : {}) },
            )
          }}
        />
      </Field>
      {proposal.areaMode === 'KML' && (
        <Field
          label="File KML"
          htmlFor="ticket-kml"
          hint={`Không nhận .kmz. Tối đa 5 MB và ${kmlMaxPlacemarks} placemark. File có nhiều vùng thì bạn chọn một vùng.`}
        >
          <input id="ticket-kml" type="file" accept=".kml" className={inputClass()} onChange={readKml} />
        </Field>
      )}
      {proposal.areaMode === 'KML' && areas.length > 1 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">File có {areas.length} vùng, chọn một</h3>
          <div role="radiogroup" aria-label="Vùng trong file KML" className="pick-list">
            {areas.map((item, index) => {
              const size = measurePolygon(item.polygon)
              return (
                <label key={index}>
                  <input
                    type="radio"
                    name="ticket-kml-area"
                    checked={chosen === index}
                    disabled={!!item.problem}
                    onChange={() => onChange({ polygon: item.polygon })}
                  />
                  <span className="min-w-0 flex-1">
                    <strong>{item.name}</strong>
                    <small>
                      {item.problem ||
                        `${item.polygon.length} đỉnh · ${formatArea(size.area)} ha · chu vi ${Math.round(size.perimeter)} m`}
                    </small>
                  </span>
                  {item.problem && <Badge tone="danger">Không dùng được</Badge>}
                </label>
              )
            })}
          </div>
        </div>
      )}
      {proposal.areaMode === 'KML' && areas[chosen]?.warning && (
        <p className="text-body-sm text-warning">{areas[chosen].warning}</p>
      )}
      {proposal.areaMode === 'AREA' ? (
        <Field label="Diện tích" htmlFor="ticket-area" hint="Dùng khi bạn chưa có ranh giới chính xác.">
          <div className="flex gap-3">
            <div className="min-w-0 flex-1">
              <NumberInput
                id="ticket-area"
                value={squareMeters ?? proposal.areaHa}
                unit={squareMeters === null ? 'ha' : 'm²'}
                onChange={(value) => {
                  if (squareMeters === null) return onChange({ areaHa: value })
                  setSquareMeters(value)
                  const meters = Number(value.replace(',', '.'))
                  onChange({ areaHa: value.trim() && Number.isFinite(meters) ? String(meters / 10_000) : '' })
                }}
              />
            </div>
            <div className="w-24" role="group" aria-label="Đơn vị diện tích">
              <Select
                id="ticket-area-unit"
                value={squareMeters === null ? 'ha' : 'm2'}
                options={units}
                onChange={(unit) =>
                  setSquareMeters(unit === 'ha' ? null : area === null ? '' : String(Math.round(area * 10_000)))
                }
              />
            </div>
          </div>
        </Field>
      ) : (
        <>
          <FieldMap
            title={drawing ? 'Bấm lên bản đồ để đặt các đỉnh ranh giới' : 'Ranh giới lấy từ file KML'}
            shapes={
              !drawing && proposal.polygon.length
                ? [...shapes, { id: 'kml', label: 'Ranh giới từ KML', polygon: proposal.polygon, tone: 'proposal' }]
                : shapes
            }
            draft={drawing ? proposal.polygon : []}
            onAddPoint={drawing ? (point) => onChange({ polygon: [...proposal.polygon, point] }) : undefined}
          />
          <div className="flex flex-wrap items-center gap-3">
            {drawing && (
              <>
                <Button
                  variant="outline"
                  icon="undo"
                  disabled={!proposal.polygon.length}
                  onClick={() => onChange({ polygon: proposal.polygon.slice(0, -1) })}
                >
                  Bỏ đỉnh cuối
                </Button>
                <Button
                  variant="outline"
                  icon="draw"
                  disabled={!proposal.polygon.length}
                  onClick={() => onChange({ polygon: [] })}
                >
                  Vẽ lại
                </Button>
              </>
            )}
            <p role="status" className="text-body-sm text-on-surface-variant">
              {proposal.polygon.length} đỉnh ·{' '}
              {area === null
                ? 'cần ít nhất 3 đỉnh'
                : `khoảng ${formatArea(area)} ha · chu vi ${Math.round(measurePolygon(proposal.polygon).perimeter)} m`}
              {proposal.kmlName && !drawing && ` · ${proposal.kmlName}`}
            </p>
          </div>
          {problem && !error && (
            <p role="alert" className="text-body-sm text-error">
              {problem}
            </p>
          )}
          {drawing && (
            <details className="rounded-lg border border-outline-variant px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold">Dán tọa độ có sẵn</summary>
              <div className="mt-3 space-y-3">
                <Field label="Tọa độ các đỉnh" htmlFor="ticket-points" hint="Mỗi dòng một đỉnh: kinh độ, vĩ độ.">
                  <textarea
                    id="ticket-points"
                    className={inputClass()}
                    placeholder={'106.950000, 10.790000\n106.953000, 10.790000'}
                    value={pasted}
                    onChange={(event) => setPasted(event.target.value)}
                  />
                </Field>
                <Button variant="outline" disabled={!pasted.trim()} onClick={applyPasted}>
                  Dùng tọa độ này
                </Button>
              </div>
            </details>
          )}
        </>
      )}
    </>
  )
}
