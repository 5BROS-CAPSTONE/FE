import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { RowActions } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { useListParams } from '@/features/fleet/useListParams'
import RuleDetailDialog from '../components/RuleDetailDialog'
import RuleFormDialog from '../components/RuleFormDialog'
import RuleGauge from '../components/RuleGauge'
import RuleTrialDialog from '../components/RuleTrialDialog'
import ToggleRuleDialog from '../components/ToggleRuleDialog'
import { conditionText, ruleKindLabels, scopeText } from '../policyRules'
import type { RuleKind, RuleVariable, SafetyRule } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

const kindNotes: Record<RuleKind, string> = {
  HARD: 'Vi phạm thì không được bay',
  SOFT: 'Vi phạm thì bay có điều kiện',
}
const variableIcons: Record<RuleVariable, string> = {
  WIND: 'air',
  SOC: 'battery_status_good',
  SOH: 'battery_profile',
  PAYLOAD: 'weight',
  DISTANCE: 'route',
  TEMPERATURE: 'device_thermostat',
}

export default function RulesPage() {
  const dialog = useDialogParam()
  const { policy } = usePolicyWork()
  const { get, set, clear } = useListParams()
  const [toggling, setToggling] = useState<SafetyRule | null>(null)
  const [kind, state, search] = [get('loai'), get('tinhTrang'), get('tim')]
  const ruleOf = (code: string | null) => policy.rules.find((rule) => rule.code === code)
  const [viewed, edited, tried] = [ruleOf(dialog.get('xem')), ruleOf(dialog.get('sua')), ruleOf(dialog.get('thu'))]
  const keyword = search.trim().toLocaleLowerCase('vi')
  const matching = policy.rules.filter(
    (rule) =>
      (!state || rule.enabled === (state === 'bat')) &&
      `${rule.code} ${rule.name}`.toLocaleLowerCase('vi').includes(keyword),
  )
  const rows = matching.filter((rule) => !kind || rule.kind === kind)
  return (
    <>
      <PageHeading
        title="Luật an toàn"
        subtitle={`${policy.rules.filter((rule) => rule.enabled).length}/${policy.rules.length} luật đang bật. Phần tô màu trên mỗi thanh là vùng vi phạm.`}
        actions={
          <Button icon="add" onClick={() => dialog.open('sua', 'moi')}>
            Thêm luật
          </Button>
        }
      />
      <ListFilters
        label="Lọc theo loại luật"
        chips={[
          { value: '' as const, label: 'Tất cả', count: matching.length },
          ...(Object.keys(ruleKindLabels) as RuleKind[]).map((value) => ({
            value,
            label: ruleKindLabels[value],
            count: matching.filter((rule) => rule.kind === value).length,
          })),
        ]}
        value={kind}
        onChip={(value) => set('loai', value)}
        search={search}
        placeholder="Tìm theo mã hoặc tên luật"
        onSearch={(value) => set('tim', value)}
      >
        <div className="sm:w-52">
          <Select
            id="rule-state"
            label="Tình trạng"
            value={state}
            placeholder="Bật và tắt"
            options={[
              { value: 'bat', label: 'Đang bật' },
              { value: 'tat', label: 'Đang tắt' },
            ]}
            onChange={(value) => set('tinhTrang', value)}
          />
        </div>
      </ListFilters>
      {rows.length ? (
        (Object.keys(ruleKindLabels) as RuleKind[]).map((value) => {
          const group = rows.filter((rule) => rule.kind === value)
          return (
            group.length > 0 && (
              <section key={value} className="policy-section" aria-labelledby={`rules-${value}`}>
                <h2 id={`rules-${value}`} data-kind={value}>
                  {ruleKindLabels[value]}
                  <small>{kindNotes[value]}</small>
                </h2>
                <div className="policy-grid">
                  {group.map((rule) => (
                    <RuleCard key={rule.code} rule={rule} onToggle={() => setToggling(rule)} />
                  ))}
                </div>
              </section>
            )
          )
        })
      ) : (
        <EmptyState icon="search_off" title="Không có luật nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả luật
          </Button>
        </EmptyState>
      )}
      {viewed && <RuleDetailDialog rule={viewed} />}
      {(edited || dialog.get('sua') === 'moi') && <RuleFormDialog key={dialog.get('sua')} rule={edited} />}
      {tried && <RuleTrialDialog key={tried.code} rule={tried} />}
      {toggling && <ToggleRuleDialog rule={toggling} onClose={() => setToggling(null)} />}
    </>
  )
}

function RuleCard({ rule, onToggle }: { rule: SafetyRule; onToggle: () => void }) {
  const dialog = useDialogParam()
  const { profiles } = usePolicyWork()
  return (
    <article className="policy-card" aria-label={rule.code} data-off={!rule.enabled || undefined}>
      <header>
        <span data-kind={rule.kind}>
          <Icon name={variableIcons[rule.variable]} size={22} />
        </span>
        <div>
          <h3>
            <Link {...dialog.link('xem', rule.code)}>{rule.name}</Link>
          </h3>
          <small>
            {rule.code} · v{rule.version}
          </small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={rule.enabled}
          aria-label={`${rule.enabled ? 'Tắt' : 'Bật'} luật ${rule.code}`}
          className="settings-switch settings-switch--small"
          onClick={onToggle}
        />
      </header>
      <p>{conditionText(rule)}</p>
      <RuleGauge rule={rule} />
      <footer>
        <span>{scopeText(rule, profiles)}</span>
        {!rule.enabled && <strong>Đang tắt</strong>}
        <RowActions
          name={rule.code}
          onEdit={() => dialog.open('sua', rule.code)}
          extra={{ label: 'Chạy thử', icon: 'science', onClick: () => dialog.open('thu', rule.code) }}
        />
      </footer>
    </article>
  )
}
