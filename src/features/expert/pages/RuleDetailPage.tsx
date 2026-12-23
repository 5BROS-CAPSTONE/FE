import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { Facts } from '@/features/requests/components/TicketParts'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { OnBadge, PolicyHistory, RuleKindBadge } from '../components/PolicyBits'
import ToggleRuleDialog from '../components/ToggleRuleDialog'
import { expertPaths } from '../paths'
import { changesOf, conditionText, scopeText } from '../policyRules'
import { usePolicyWork } from '../usePolicyWork'

export default function RuleDetailPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { policy, profiles } = usePolicyWork()
  const [toggling, setToggling] = useState(false)
  const rule = policy.rules.find((item) => item.code === code)
  if (!rule)
    return <TicketNotFound backTo={expertPaths.rules} title="Không tìm thấy luật" text="Không có luật an toàn này" />
  const action = policy.actions.find((item) => item.id === rule.actionId)
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Luật an toàn', to: '/luat-an-toan' }, { label: rule.code }]}
        title={rule.name}
        subtitle={`${rule.code} · phiên bản v${rule.version}`}
        badge={<OnBadge on={rule.enabled} />}
        actions={
          <>
            <Button variant="outline" icon="science" onClick={() => navigate(expertPaths.tryRule(code))}>
              Chạy thử
            </Button>
            <Button icon="edit" onClick={() => navigate(expertPaths.editRule(code))}>
              Sửa luật
            </Button>
          </>
        }
      />
      <div className="ticket-layout">
        <Panel title="Nội dung luật">
          <div className="p-5">
            <Facts
              items={[
                ['Vi phạm khi', conditionText(rule)],
                ['Phạm vi', scopeText(rule, profiles)],
                ['Loại', <RuleKindBadge key="kind" kind={rule.kind} />],
                [
                  'Khi vi phạm',
                  rule.kind === 'HARD' ? 'Không bay, không ai duyệt khác được' : 'Hạ xuống bay có điều kiện',
                ],
                ['Câu hiển thị', rule.message],
                ...(rule.kind === 'SOFT'
                  ? ([['Hành động gợi ý', action && `${action.name}${action.active ? '' : ' (đã ngưng)'}`]] as [
                      string,
                      string,
                    ][])
                  : []),
              ]}
            />
          </div>
          <div className="border-t border-outline-variant p-5">
            <Button variant={rule.enabled ? 'danger-outline' : 'primary'} onClick={() => setToggling(true)}>
              {rule.enabled ? 'Tắt luật' : 'Bật luật'}
            </Button>
          </div>
        </Panel>
        <PolicyHistory changes={changesOf(policy, 'rule', code)} />
      </div>
      {toggling && <ToggleRuleDialog rule={rule} onClose={() => setToggling(false)} />}
    </>
  )
}
