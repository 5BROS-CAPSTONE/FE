import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '@/hooks/useMotion'
import type { DroneModel } from '../droneModel'
import { poseLabels, type DronePose, type StageSlot } from '../dronePose'

interface DroneStageProps {
  /** Đổi giá trị này thì mô hình xoay vào lại, dùng khi chuyển sang drone khác. */
  id: string
  pose: DronePose
  slots: StageSlot[]
  selected?: number | null
  /** Không có thì nhãn pin chỉ để xem. */
  onPick?: (slot: number) => void
  /** Thay cho câu tả trạng thái, dùng khi chưa có drone thật. */
  label?: string
  children?: ReactNode
}

/** Máy không có WebGL thì bỏ mô hình; bộ pin bên dưới vẫn đủ để làm việc. */
const canDraw = typeof WebGL2RenderingContext !== 'undefined'

/** Mô hình drone 3D: kéo để xoay, bấm vào pin để chọn. Thư viện 3D chỉ tải khi mở màn này. */
export default function DroneStage({ id, pose, slots, selected = null, onPick, label, children }: DroneStageProps) {
  const reduced = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [model, setModel] = useState<DroneModel | null>(null)
  const [failed, setFailed] = useState(!canDraw)

  useEffect(() => {
    if (!canDraw) return
    let live = true
    let made: DroneModel | undefined
    import('../droneModel')
      .then(({ createDroneModel }) => {
        const box = host.current
        if (!live || !box) return
        made = createDroneModel(box, reduced, (slot, x, y) => {
          const label = box.querySelector<HTMLElement>(`[data-slot="${slot}"]`)
          if (label) label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
        })
        setModel(made)
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
      made?.dispose()
      setModel(null)
    }
  }, [reduced])

  useEffect(() => {
    model?.set({ key: id, pose, slots, selected, onPick: (slot) => onPick?.(slot) })
  })

  return (
    <div className="drone-stage" data-pose={pose}>
      <div ref={host} className="drone-canvas" data-ready={!!model || undefined}>
        {model &&
          slots.map(({ slot, filled, soh, note }) => {
            const text = note ?? (filled ? (soh == null ? 'Pin' : `${soh}%`) : 'Trống')
            const name = `Vị trí ${slot}: ${note ?? (filled ? `pin ${soh == null ? 'chưa có SoH' : `${soh}%`}` : 'chưa có pin')}`
            if (pose === 'retired') return null
            return onPick ? (
              <button
                key={slot}
                type="button"
                data-slot={slot}
                data-empty={!filled || undefined}
                aria-label={name}
                aria-pressed={selected === slot}
                onClick={() => onPick(slot)}
              >
                {text}
              </button>
            ) : (
              <span key={slot} data-slot={slot} data-empty={!filled || undefined} aria-label={name}>
                {text}
              </span>
            )
          })}
      </div>
      {children}
      <p className="drone-caption">
        {failed ? (
          'Trình duyệt này không hiện được hình 3D.'
        ) : !model ? (
          'Đang tải hình 3D…'
        ) : (
          <>
            <b>{label ?? poseLabels[pose]}</b> Kéo để xoay. Hình minh họa chung.
          </>
        )}
      </p>
    </div>
  )
}
