import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import Icon from '@/components/ui/Icon'
import { alwaysRequired } from './missionTypeText'

function Row({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon name={icon} size={20} className="mt-0.5 shrink-0 text-on-surface-variant" />
      <div className="min-w-0 flex-1">
        <dt className="mb-1 text-label-sm text-on-surface-variant">{title}</dt>
        <dd className="flex flex-wrap gap-1.5">{children}</dd>
      </div>
    </div>
  )
}

const none = (text: string) => <span className="text-body-md text-on-surface-variant">{text}</span>

export default function MissionTypeCard({
  title,
  code,
  active,
  description,
  required,
  modes,
  parameters,
  capabilities,
  actions,
}: {
  title: string
  code: string
  active: boolean
  description: string
  required: string[]
  modes: { label: string; preferred: boolean }[]
  parameters: string[]
  capabilities: string[]
  actions?: ReactNode
}) {
  return (
    <article className="flex flex-col rounded-xl border border-outline-variant bg-surface-container-lowest p-5 transition-shadow hover:shadow-md">
      <div className="mb-4 flex items-start gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            active ? 'bg-primary-fixed text-on-primary-fixed' : 'bg-surface-container text-on-surface-variant'
          }`}
        >
          <Icon name="flight_takeoff" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-title-lg text-on-surface">{title}</h2>
          <p className="break-words font-mono text-label-sm text-on-surface-variant">{code}</p>
        </div>
        <Badge tone={active ? 'success' : 'danger'}>{active ? 'Đang dùng' : 'Ngưng sử dụng'}</Badge>
      </div>
      {description && <p className="mb-4 break-words text-body-md text-on-surface-variant">{description}</p>}
      <dl className="grid flex-1 content-start gap-4">
        <Row icon="assignment" title="Khách phải khai">
          {[...alwaysRequired, ...required].map((label) => (
            <Badge key={label}>{label}</Badge>
          ))}
        </Row>
        <Row icon="location_on" title="Nơi xuất phát">
          {modes.length
            ? modes.map(({ label, preferred }) => (
                <Badge key={label} tone={preferred ? 'success' : 'muted'}>
                  {label}
                  {preferred ? ' · mặc định' : ''}
                </Badge>
              ))
            : none('Chưa chọn')}
        </Row>
        <Row icon="tune" title="Thông số bay">
          {parameters.length
            ? parameters.map((text) => (
                <Badge key={text} tone="info">
                  {text}
                </Badge>
              ))
            : none('Chưa khai báo')}
        </Row>
        <Row icon="flight" title="Drone cần làm được">
          {capabilities.length
            ? capabilities.map((label) => (
                <Badge key={label} tone="info">
                  {label}
                </Badge>
              ))
            : none('Expert chưa chọn')}
        </Row>
      </dl>
      {actions && <div className="mt-5 flex flex-wrap gap-2 border-t border-outline-variant pt-4">{actions}</div>}
    </article>
  )
}
