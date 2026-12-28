import { useState } from 'react'

import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Segmented from '@/components/ui/Segmented'
import { formatArea, measurePolygon, validatePolygon } from '@/features/operations/geometry'
import { parsePoints } from '../kml'
import { proposedArea } from '../fieldTicketRules'

import type { AreaMode, FieldProposal } from '../types'
import FieldMap, { type MapShape } from './FieldMap'

const areaOptions = [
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
  onError: (message: string) => void
}

export default function AreaEditor({ proposal, shapes, error, onChange, onError }: AreaEditorProps) {
  const [pasted, setPasted] = useState('')
  // Hệ thống lưu theo ha; m² chỉ là cách nhập.
  const [squareMeters, setSquareMeters] = useState<string | null>(null)

  const applyPasted = () => {
    try {
      onChange({ polygon: parsePoints(pasted) })
      setPasted('')
    } catch (failure) {
      onError(messageOf(failure, 'Không đọc được tọa độ.'))
    }
  }

  const area = proposedArea(proposal)

  const problem = proposal.polygon.length >= 3 ? validatePolygon(proposal.polygon) : null
  return (
    <>
      <Field label="Khu vực" htmlFor="ticket-area-mode" required error={error}>
        <Segmented
          name="ticket-area-mode"
          label="Khu vực"
          options={areaOptions}
          value={proposal.areaMode === 'KML' ? 'DRAW' : proposal.areaMode}
          onChange={(areaMode) => {
            setSquareMeters(null)
            onChange(areaMode === 'AREA' ? { areaMode, polygon: [], kmlName: '' } : { areaMode, areaHa: '' })
          }}
        />
      </Field>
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
            title="Bấm lên bản đồ để đặt các đỉnh ranh giới"
            shapes={shapes}
            draft={proposal.polygon}
            onAddPoint={(point) => onChange({ polygon: [...proposal.polygon, point] })}
          />
          <div className="flex flex-wrap items-center gap-3">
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
            <p role="status" className="text-body-sm text-on-surface-variant">
              {proposal.polygon.length} đỉnh ·{' '}
              {area === null
                ? 'cần ít nhất 3 đỉnh'
                : `khoảng ${formatArea(area)} ha · chu vi ${Math.round(measurePolygon(proposal.polygon).perimeter)} m`}
            </p>
          </div>
          {problem && !error && (
            <p role="alert" className="text-body-sm text-error">
              {problem}
            </p>
          )}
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
        </>
      )}
    </>
  )
}
