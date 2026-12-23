import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { expertPaths } from '../paths'
import { flightsInScope, toggleRule } from '../policyRules'
import type { SafetyRule } from '../policyTypes'
import { usePolicyWork } from '../usePolicyWork'

interface ToggleRuleDialogProps {
  rule: SafetyRule
  /** Đang ở màn chạy thử thì không gợi ý chạy thử nữa. */
  tried?: boolean
  onClose: () => void
}

export default function ToggleRuleDialog({ rule, tried, onClose }: ToggleRuleDialogProps) {
  const { data, drones, act } = usePolicyWork()
  const [reason, setReason] = useState('')
  const verb = rule.enabled ? 'Tắt' : 'Bật'
  return (
    <ActionDialog
      title={`${verb} luật ${rule.code}?`}
      description={
        tried ? (
          rule.name
        ) : (
          <>
            {rule.name}. Chưa chắc thì{' '}
            <Link to={expertPaths.tryRule(rule.code)} className="font-semibold text-primary underline">
              chạy thử trên dữ liệu cũ
            </Link>{' '}
            trước.
          </>
        )
      }
      confirm={`${verb} luật`}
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
          Đây là luật cứng. Tắt đi thì chuyến bay vi phạm luật này không còn bị chặn.
        </Notice>
      )}
      <Field label={`Lý do ${verb.toLowerCase()}`} htmlFor="toggle-reason" required>
        <textarea
          id="toggle-reason"
          className={inputClass()}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <FlightImpact flights={flightsInScope(data, drones, [rule])} />
    </ActionDialog>
  )
}
