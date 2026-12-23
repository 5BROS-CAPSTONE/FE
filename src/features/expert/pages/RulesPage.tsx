import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ListFilters from '@/features/fleet/components/ListFilters'
import { useListParams } from '@/features/fleet/useListParams'
import { OnBadge, RuleKindBadge } from '../components/PolicyBits'
import ToggleRuleDialog from '../components/ToggleRuleDialog'
import { expertPaths } from '../paths'
import { conditionText, ruleKindLabels, scopeText } from '../policyRules'
import type { RuleKind, SafetyRule } from '../policyTypes'
import { usePolicyWork } from '../usePolicyWork'

export default function RulesPage() {
  const navigate = useNavigate()
  const { policy, profiles } = usePolicyWork()
  const { get, set, clear } = useListParams()
  const [toggling, setToggling] = useState<SafetyRule | null>(null)
  const [kind, state, search] = [get('loai'), get('tinhTrang'), get('tim')]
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
        subtitle={`${policy.rules.filter((rule) => rule.enabled).length}/${policy.rules.length} luật đang bật. Luật cứng thì chặn bay, luật cảnh báo thì bay có điều kiện.`}
        actions={
          <Button icon="add" onClick={() => navigate(expertPaths.newRule)}>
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
        <FleetRows head={['Luật', 'Phạm vi', 'Loại', 'Tình trạng']}>
          {rows.map((rule) => (
            <FleetRow
              key={rule.code}
              to={expertPaths.rule(rule.code)}
              icon={rule.kind === 'HARD' ? 'block' : 'warning'}
              title={rule.name}
              detail={`${rule.code} · ${conditionText(rule)}`}
              brief={[ruleKindLabels[rule.kind], scopeText(rule, profiles, '')].filter(Boolean).join(' · ')}
              field={scopeText(rule, profiles)}
              fact={<RuleKindBadge kind={rule.kind} />}
              status={<OnBadge on={rule.enabled} />}
              statusNote={`Phiên bản v${rule.version}`}
              menu={[
                { label: 'Sửa luật', onClick: () => navigate(expertPaths.editRule(rule.code)) },
                { label: 'Chạy thử', onClick: () => navigate(expertPaths.tryRule(rule.code)) },
                {
                  label: rule.enabled ? 'Tắt luật' : 'Bật luật',
                  danger: rule.enabled,
                  onClick: () => setToggling(rule),
                },
              ]}
            />
          ))}
        </FleetRows>
      ) : (
        <EmptyState icon="search_off" title="Không có luật nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả luật
          </Button>
        </EmptyState>
      )}
      {toggling && <ToggleRuleDialog rule={toggling} onClose={() => setToggling(null)} />}
    </>
  )
}
