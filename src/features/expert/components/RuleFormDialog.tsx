import { useState } from 'react'
import ChoiceCards from '@/components/ui/ChoiceCards'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { openProposals } from '@/features/manager/reports'
import { missionTypeLabels } from '@/features/requests/labels'
import type { MissionType } from '@/features/requests/types'
import { ProposalNotice } from './PolicyBits'
import RuleGauge from './RuleGauge'
import {
  activeActions,
  amount,
  conditionText,
  evidenceText,
  flightsInScope,
  limitFieldLabels,
  operatorLabels,
  ruleErrors,
  ruleVariables,
  saveRule,
  type RuleInput,
} from '../policyRules'
import type { LimitField, RuleOperator, RuleVariable, SafetyRule } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { answerWith, usePolicyWork } from '../usePolicyWork'

const empty: RuleInput = {
  code: '',
  name: '',
  kind: 'SOFT',
  variable: 'WIND',
  operator: 'GT',
  limitField: 'maxWindMs',
  limit: NaN,
  type: '',
  profileId: '',
  actionId: '',
  message: '',
}

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))

/** Thêm hoặc sửa một luật. */
export default function RuleFormDialog({ rule }: { rule?: SafetyRule }) {
  const { proposal, close } = useDialogParam()
  const { data, policy, drones, activeProfiles, profiles, act } = usePolicyWork()
  const [input, setInput] = useState<RuleInput>(rule ?? empty)
  const [limit, setLimit] = useState(rule ? String(rule.limit) : '')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const values: RuleInput = { ...input, limit: limit.trim() ? Number(limit.replace(',', '.')) : NaN }
  const errors = submitted ? ruleErrors(policy, values, !rule) : {}
  const change = (patch: Partial<RuleInput>) => setInput((current) => ({ ...current, ...patch }))
  const { unit, fields, min, max } = ruleVariables[input.variable]
  const scope = input.type ? `type:${input.type}` : input.profileId ? `profile:${input.profileId}` : ''
  const usable = profiles.filter((item) => activeProfiles.includes(item) || item.id === rule?.profileId)
  const ready = !Number.isNaN(values.limit)
  const sampleLimit = input.limitField ? 'giới hạn của drone' : ready ? amount(values.limit, unit) : '…'

  const save = () => {
    setSubmitted(true)
    const count = Object.keys(ruleErrors(policy, values, !rule)).length
    if (count) return `Còn ${count} chỗ cần sửa, đã đánh dấu đỏ bên dưới.`
    return act(
      (draft, actor) => {
        const code = saveRule(draft, actor, drones, values, rule?.code ?? null, reason)
        answerWith(proposal, `Đã sửa luật ${code}.`)(draft, actor)
      },
      rule ? `Đã lưu ${rule.code} thành v${rule.version + 1}.` : `Đã tạo luật ${values.code}, đang tắt.`,
    )
  }
  return (
    <ActionDialog
      form
      icon={rule ? 'edit' : 'add'}
      title={rule ? `Sửa luật ${rule.code}` : 'Thêm luật an toàn'}
      description={
        rule
          ? `Lưu sẽ tạo phiên bản v${rule.version + 1}. Đánh giá cũ vẫn giữ kết quả theo luật lúc đó.`
          : 'Luật mới được lưu ở trạng thái tắt, để bạn chạy thử trước khi bật.'
      }
      confirm={rule ? `Lưu thành v${rule.version + 1}` : 'Lưu luật'}
      onClose={close}
      onConfirm={save}
    >
      <ProposalNotice item={openProposals(data).find((item) => item.code === proposal)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mã luật" htmlFor="rule-code" required hint={rule && 'Không sửa được'} error={errors.code}>
          <input
            id="rule-code"
            className={inputClass(errors.code)}
            maxLength={30}
            placeholder="HR-WIND-01"
            disabled={!!rule}
            value={input.code}
            onChange={(event) => change({ code: event.target.value.trim().toUpperCase() })}
          />
        </Field>
        <Field label="Tên luật" htmlFor="rule-name" required error={errors.name}>
          <input
            id="rule-name"
            className={inputClass(errors.name)}
            maxLength={100}
            placeholder="Ví dụ: Gió vượt giới hạn dòng drone"
            value={input.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </Field>
        <div className="sm:col-span-2">
          <ChoiceCards
            name="rule-kind"
            label="Loại luật"
            value={input.kind}
            onChange={(kind) => change({ kind })}
            options={[
              { value: 'HARD', label: 'Luật cứng', hint: 'Vi phạm thì không được bay', icon: 'block' },
              { value: 'SOFT', label: 'Luật cảnh báo', hint: 'Vi phạm thì bay có điều kiện', icon: 'warning' },
            ]}
          />
        </div>
        <div className="sm:col-span-2">
          <Field label="Phạm vi áp dụng" htmlFor="rule-scope">
            <Select
              id="rule-scope"
              value={scope}
              placeholder="Mọi chuyến bay"
              options={[
                ...options(missionTypeLabels).map(({ value, label }) => ({
                  value: `type:${value}`,
                  label: `Loại nhiệm vụ: ${label}`,
                })),
                ...usable.map(({ id, model }) => ({ value: `profile:${id}`, label: `Dòng drone: ${model}` })),
              ]}
              onChange={(value) => {
                const [group, id = ''] = value.split(':')
                change({
                  type: group === 'type' ? (id as MissionType) : '',
                  profileId: group === 'profile' ? id : '',
                })
              }}
            />
          </Field>
        </div>
      </div>
      <fieldset className="grid gap-4 rounded-lg border border-outline-variant bg-surface-container-low p-4 sm:grid-cols-2">
        <legend className="float-left font-semibold sm:col-span-2">Vi phạm khi nào</legend>
        <Field label="Số liệu cần xét" htmlFor="rule-variable" required>
          <Select
            id="rule-variable"
            value={input.variable}
            options={(Object.keys(ruleVariables) as RuleVariable[]).map((value) => ({
              value,
              label: `${ruleVariables[value].label} (${ruleVariables[value].unit})`,
            }))}
            onChange={(value) => {
              const variable = value as RuleVariable
              change({ variable, limitField: ruleVariables[variable].fields[0] ?? null })
              setLimit('')
            }}
          />
        </Field>
        <Field label="So sánh" htmlFor="rule-operator" required>
          <Select
            id="rule-operator"
            value={input.operator}
            options={options(operatorLabels)}
            onChange={(value) => change({ operator: value as RuleOperator })}
          />
        </Field>
        <Field label="Giới hạn lấy từ" htmlFor="rule-limit-field" required>
          <Select
            id="rule-limit-field"
            value={input.limitField ?? 'number'}
            options={[
              ...fields.map((value) => ({
                value: value as string,
                label: limitFieldLabels[value].replace(/^./, (first) => first.toUpperCase()),
              })),
              { value: 'number', label: 'Một số cố định' },
            ]}
            onChange={(value) => {
              change({ limitField: value === 'number' ? null : (value as LimitField) })
              setLimit('')
            }}
          />
        </Field>
        <Field
          label={input.limitField ? 'Phần trăm thông số' : 'Giới hạn'}
          htmlFor="rule-limit"
          required
          hint={input.limitField ? '100% là đúng bằng UAV Profile' : `Từ ${amount(min)} đến ${amount(max, unit)}`}
          error={errors.limit}
        >
          <NumberInput
            id="rule-limit"
            unit={input.limitField ? '%' : unit}
            value={limit}
            error={errors.limit}
            onChange={setLimit}
          />
        </Field>
        {ready && (
          <div className="grid gap-3 sm:col-span-2">
            <p className="text-body-md" aria-live="polite">
              Vi phạm khi: <strong className="font-semibold">{conditionText(values)}</strong>
            </p>
            {!ruleErrors(policy, values, !rule).limit && <RuleGauge rule={values} />}
          </div>
        )}
      </fieldset>
      <Field
        label="Câu hiển thị"
        htmlFor="rule-message"
        required
        hint={
          input.message.trim()
            ? `Ví dụ: ${evidenceText(input.message, `(số đo, ${unit})`, sampleLimit)}`
            : 'Viết {giá trị} và {giới hạn} ở chỗ cần điền số thật'
        }
        error={errors.message}
      >
        <input
          id="rule-message"
          className={inputClass(errors.message)}
          maxLength={200}
          placeholder="Gió {giá trị} vượt giới hạn {giới hạn}"
          value={input.message}
          onChange={(event) => change({ message: event.target.value })}
        />
      </Field>
      {input.kind === 'SOFT' && (
        <Field label="Hành động gợi ý" htmlFor="rule-action" hint="Không bắt buộc. DSS dùng để gợi ý hướng xử lý.">
          <Select
            id="rule-action"
            value={input.actionId}
            placeholder="Không gợi ý"
            options={policy.actions
              .filter((action) => action.id === rule?.actionId || activeActions(policy).includes(action))
              .map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(actionId) => change({ actionId })}
          />
        </Field>
      )}
      {rule && (
        <Field label="Lý do sửa" htmlFor="rule-reason" hint="Không bắt buộc">
          <textarea
            id="rule-reason"
            className={inputClass()}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      )}
      {rule?.enabled && <FlightImpact flights={flightsInScope(data, drones, [rule, input])} />}
    </ActionDialog>
  )
}
