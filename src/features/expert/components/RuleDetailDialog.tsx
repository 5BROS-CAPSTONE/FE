import { useState } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { Facts } from '@/features/requests/components/TicketParts'
import { changesOf, conditionText, scopeText } from '../policyRules'
import type { SafetyRule } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'
import { OnBadge, PolicyHistory, RuleKindBadge } from './PolicyBits'
import ToggleRuleDialog from './ToggleRuleDialog'

export default function RuleDetailDialog({ rule }: { rule: SafetyRule }) {
  const { policy, profiles } = usePolicyWork()
  const { open, close } = useDialogParam()
  const [toggling, setToggling] = useState(false)
  const action = policy.actions.find((item) => item.id === rule.actionId)
  return (
    <>
      <Modal
        wide
        icon="gavel"
        tone="info"
        title={rule.name}
        description={`${rule.code} · phiên bản v${rule.version}`}
        onClose={close}
        footer={
          <>
            <Button variant={rule.enabled ? 'danger-outline' : 'outline'} onClick={() => setToggling(true)}>
              {rule.enabled ? 'Tắt luật' : 'Bật luật'}
            </Button>
            <Button variant="outline" icon="science" onClick={() => open('thu', rule.code)}>
              Chạy thử
            </Button>
            <Button icon="edit" onClick={() => open('sua', rule.code)}>
              Sửa luật
            </Button>
          </>
        }
      >
        <Facts
          items={[
            ['Loại', <RuleKindBadge key="kind" kind={rule.kind} />],
            ['Tình trạng', <OnBadge key="on" on={rule.enabled} />],
            ['Vi phạm khi', conditionText(rule)],
            ['Phạm vi', scopeText(rule, profiles)],
            ['Khi vi phạm', rule.kind === 'HARD' ? 'Không bay, không ai duyệt khác được' : 'Hạ xuống bay có điều kiện'],
            ...(rule.kind === 'SOFT'
              ? ([['Hành động gợi ý', action && `${action.name}${action.active ? '' : ' (đã ngưng)'}`]] as [
                  string,
                  string,
                ][])
              : []),
            ['Câu hiển thị', rule.message],
          ]}
        />
        <PolicyHistory changes={changesOf(policy, 'rule', rule.code)} />
      </Modal>
      {toggling && <ToggleRuleDialog rule={rule} onClose={() => setToggling(false)} />}
    </>
  )
}
