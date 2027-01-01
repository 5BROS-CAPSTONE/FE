import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { RowActions } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import { missionTypeLabels } from '@/features/requests/labels'
import type { MissionType } from '@/features/requests/types'
import { DecisionTag, ScoreScale } from '../components/PolicyBits'
import ThresholdFormDialog from '../components/ThresholdFormDialog'
import { decisionOf, isDefaultSet, scopeRank, scopeText, scoreText, thresholdFor } from '../policyRules'
import type { PolicyScope } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

const rankNotes = [
  '',
  'Khớp loại nhiệm vụ và dòng drone',
  'Khớp loại nhiệm vụ',
  'Khớp dòng drone',
  'Các chuyến còn lại',
]

export default function ThresholdsPage() {
  const dialog = useDialogParam()
  const { policy, profiles, activeProfiles } = usePolicyWork()
  const [flight, setFlight] = useState<PolicyScope>({ type: '', profileId: '' })
  const [score, setScore] = useState(0.5)
  const code = dialog.get('sua')
  const edited = policy.thresholds.find((set) => set.code === code)
  const used = thresholdFor(policy, flight.type || null, flight.profileId || undefined)
  const sets = policy.thresholds.toSorted((a, b) => scopeRank(a) - scopeRank(b))
  return (
    <>
      <PageHeading
        title="Bộ ngưỡng quyết định"
        subtitle="Đổi điểm khả thi (0 đến 1) của DSS thành bay, bay có điều kiện hoặc không bay."
        actions={
          <Button icon="add" onClick={() => dialog.open('sua', 'moi')}>
            Thêm bộ ngưỡng
          </Button>
        }
      />
      <section className="score-probe" aria-labelledby="probe-title">
        <h2 id="probe-title">Thử một chuyến bay</h2>
        <div>
          <Select
            id="probe-type"
            label="Loại nhiệm vụ của chuyến thử"
            value={flight.type}
            placeholder="Loại nhiệm vụ bất kỳ"
            options={Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))}
            onChange={(type) => setFlight((current) => ({ ...current, type: type as MissionType | '' }))}
          />
          <Select
            id="probe-profile"
            label="Dòng drone của chuyến thử"
            value={flight.profileId}
            placeholder="Dòng drone bất kỳ"
            options={activeProfiles.map(({ id, model }) => ({ value: id, label: model }))}
            onChange={(profileId) => setFlight((current) => ({ ...current, profileId }))}
          />
          <label>
            <span>Điểm khả thi</span>
            <input
              type="range"
              className="settings-range"
              style={{ '--fill': `${score * 100}%` } as CSSProperties}
              aria-valuetext={`${scoreText(score)} điểm`}
              min={0}
              max={1}
              step={0.01}
              value={score}
              onChange={(event) => setScore(Number(event.target.value))}
            />
            <output>{scoreText(score)}</output>
          </label>
        </div>
        <div>
          <p role="status">
            {used ? (
              <>
                Dùng bộ <strong>{used.code}</strong>, kết quả: <DecisionTag decision={decisionOf(used, score)} />
              </>
            ) : (
              'Không có bộ ngưỡng nào đang dùng cho chuyến này.'
            )}
          </p>
          <small>Chỉ tính theo điểm. Khi bay thật, luật cứng được xét trước.</small>
        </div>
      </section>

      <ol className="policy-list" aria-label="Danh sách bộ ngưỡng">
        {sets.map((set) => (
          <li key={set.code}>
            <article
              className="policy-card threshold-card"
              aria-label={set.code}
              data-off={!set.active || undefined}
              data-used={set === used || undefined}
            >
              <div>
                <h3>
                  <Link {...dialog.link('sua', set.code)}>
                    {isDefaultSet(set) ? 'Bộ mặc định' : scopeText(set, profiles)}
                  </Link>
                </h3>
                <small>
                  {set.code} · v{set.version}
                </small>
                <p>
                  Ưu tiên {scopeRank(set)}: {rankNotes[scopeRank(set)].toLowerCase()}
                </p>
              </div>
              <ScoreScale {...set} score={score} />
              <div>
                {set.active ? <DecisionTag decision={decisionOf(set, score)} /> : <strong>Đã ngưng</strong>}
                {set === used && <em>Đang áp dụng</em>}
              </div>
              <RowActions name={set.code} onEdit={() => dialog.open('sua', set.code)} />
            </article>
          </li>
        ))}
      </ol>
      {(edited || code === 'moi') && <ThresholdFormDialog key={`${code}-${edited?.version}`} set={edited} />}
    </>
  )
}
