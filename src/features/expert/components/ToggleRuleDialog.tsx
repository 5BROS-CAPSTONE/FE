import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { flightsInScope, toggleRule } from '../policyRules'
import type { SafetyRule } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

interface ToggleRuleDialogProps {
  rule: SafetyRule
  onClose: () => void
}

export default function ToggleRuleDialog({ rule, onClose }: ToggleRuleDialogProps) {
  const { data, drones, act } = usePolicyWork()
  const { open } = useDialogParam()
  const [reason, setReason] = useState('')
  const verb = rule.enabled ? 'Tắt' : 'Bật'
  return (
    <ActionDialog
      title={`${verb} luật ${rule.code}?`}
      description={rule.name}
      confirm={`${verb} luật`}
      extra={
        <Button
          variant="outline"
          icon="science"
          onClick={() => {
            onClose()
            open('thu', rule.code)
          }}
        >
          Chạy thử trước
        </Button>
      }
      danger={rule.enabled && rule.kind === 'HARD'}
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => toggleRule(draft, actor, drones, rule.code, reason),
          `Đã ${verb.toLowerCase()} luật ${rule.code}.`,
        )
      }
    >
      {rule.enabled && rule.kind === 'HARD' && (
        <Notice tone="error" className="">
          Đây là luật cứng. Tắt đi thì chuyến bay vi phạm luật này không còn bị chặn. Nên chạy thử trước.
        </Notice>
      )}
      <Field label={`Lý do ${verb.toLowerCase()}`} htmlFor="toggle-reason" required>
        <textarea
          id="toggle-reason"
          className={inputClass()}
          maxLength={500}
          placeholder="Bắt buộc, được lưu vào lịch sử thay đổi"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <FlightImpact flights={flightsInScope(data, drones, [rule])} />
    </ActionDialog>
  )
}
