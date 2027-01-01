import CustomerPicker from '../components/CustomerPicker'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { formatArea, measurePolygon } from '@/features/operations/geometry'
import AreaEditor from '@/features/requests/components/AreaEditor'
import type { MapShape } from '@/features/requests/components/FieldMap'
import { FactRows } from '@/features/requests/components/TicketParts'
import { proposalFromField, proposedArea } from '@/features/requests/fieldTicketRules'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import type { FieldProposal, FieldRecord, FieldTicket } from '@/features/requests/types'
import { useSending } from '@/features/requests/useSending'
import BasisPicker from '../components/BasisPicker'
import {
  basisTickets,
  emptyFieldInput,
  flyingOver,
  plannedOver,
  ticketFits,
  type ChangeBasis,
  type FieldInput,
} from '../fieldRules'
import { saveField } from '../managerCommands'
import { staffPaths } from '../paths'

const areaSources = { KML: 'Ranh giới đã lưu', DRAW: 'Vẽ hoặc nhập tọa độ', AREA: 'Chỉ nhập diện tích' } as const

function initialInput(field: FieldRecord | undefined, ticket: FieldTicket | undefined): FieldInput {
  if (field)
    return {
      customerId: field.customerId,
      proposal: {
        ...proposalFromField(field),
        // Theo phiếu thì điền sẵn tên, địa chỉ khách đề xuất; ranh giới để Manager chủ động áp dụng.
        // Đã làm một lần rồi thì giữ số liệu hiện tại, không ghi đè bằng đề xuất ban đầu.
        ...(ticket &&
          !ticket.done &&
          !ticket.resultVersion && {
            name: ticket.proposal.name || field.name,
            address: ticket.proposal.address || field.address,
          }),
      },
      description: field.description ?? '',
      latitude: field.pin ? String(field.pin[1]) : '',
      longitude: field.pin ? String(field.pin[0]) : '',
    }
  const blank = emptyFieldInput(ticket?.customerId)
  return ticket ? { ...blank, proposal: { ...ticket.proposal } } : blank
}

export default function ManagerFieldFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data, userName } = useRequests()
  const field = data.fields.find((item) => item.id === id)
  const code = params.get('phieu')
  const ticket = data.fieldTickets.find((item) => item.code === code)
  if (id && !field?.active)
    return <TicketNotFound backTo={staffPaths.fields} text="Không có cánh đồng đang sử dụng này" />
  // Phiếu đã gửi kết quả hoặc không phải của mình thì không cho mở form theo phiếu đó.
  const usable =
    ticket && basisTickets(data, ticket.customerId, userName).includes(ticket) && ticketFits(ticket, field?.id ?? null)
  if (code && !usable)
    return <TicketNotFound backTo={staffPaths.fieldTickets} text="Phiếu này không còn chờ bạn thực hiện" />
  return <FieldForm key={`${id}-${code}`} field={field} ticket={ticket} />
}

function FieldForm({ field, ticket }: { field?: FieldRecord; ticket?: FieldTicket }) {
  const { data, userName, remote, act } = useRequests()
  const { sending, send } = useSending()
  const navigate = useNavigate()
  const [input, setInput] = useState(() => initialInput(field, ticket))
  const [basis, setBasis] = useState<ChangeBasis>({ ticketCode: ticket?.code ?? '', reason: '' })
  const [problem, setProblem] = useState('')
  const [areaError, setAreaError] = useState('')
  const { proposal } = input
  const preparing = !field && !!basis.ticketCode
  const area = proposedArea(proposal)
  const change = (patch: Partial<FieldInput>) => {
    setInput((current) => ({ ...current, ...patch }))
    setProblem('')
  }
  const propose = (patch: Partial<FieldProposal>) => {
    setInput((current) => ({ ...current, proposal: { ...current.proposal, ...patch } }))
    setProblem('')
    setAreaError('')
  }
  const flying = field && flyingOver(data, field.id)
  const planned = field ? plannedOver(data, field.id) : []
  const suggested = ticket?.proposal.polygon.length ? ticket.proposal : null
  const others = data.fields.filter(
    (item) => item.active && item.customerId === input.customerId && item.id !== field?.id,
  )
  const shapes: MapShape[] = [
    ...others.map((item) => ({
      id: item.id,
      label: item.name,
      polygon: item.polygon,
      pin: item.pin,
      tone: 'inactive' as const,
    })),
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
    ...(suggested && suggested.polygon !== proposal.polygon
      ? [{ id: 'suggested', label: 'Khách đề xuất', polygon: suggested.polygon, tone: 'proposal' as const }]
      : []),
  ]
  const back = () =>
    navigate(ticket ? staffPaths.fieldTicket(ticket.code) : field ? staffPaths.field(field.id) : staffPaths.fields)
  const save = () =>
    send(
      () =>
        act(
          saveField(field?.id ?? null, input, basis),
          preparing
            ? 'Đã lưu đề xuất. Hãy gửi kết quả cho khách.'
            : ticket
              ? 'Đã lưu cánh đồng. Hãy gửi kết quả cho khách.'
              : 'Đã lưu cánh đồng.',
          preparing ? () => navigate(staffPaths.fieldTicket(basis.ticketCode)) : back,
        ),
      (failure) => {
        if (!failure) return
        setProblem(failure)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      },
    )
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Cánh đồng', to: '/khu-vuc-canh-tac' },
          { label: field ? (remote ? field.name : field.id) : 'Thêm mới' },
        ]}
        title={preparing ? 'Chỉnh sửa đề xuất thêm cánh đồng' : field ? `Sửa ${field.name}` : 'Thêm cánh đồng'}
        subtitle={ticket ? `Thực hiện theo phiếu ${ticket.code} · ${ticket.title}` : undefined}
      />
      {problem && (
        <Notice tone="error" alert>
          {problem}
        </Notice>
      )}
      {flying && (
        <Notice tone="warning">
          Nhiệm vụ {flying.code} đang bay trên cánh đồng này nên chưa đổi được ranh giới và diện tích.
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (proposal.drawing) {
            setAreaError('Bấm điểm 1 để khép ranh giới trước khi lưu.')
            return
          }
          if (preparing && !proposal.address.trim()) {
            setProblem('Vui lòng nhập địa chỉ cánh đồng.')
            return
          }
          save()
        }}
      >
        <div className="min-w-0 space-y-5">
          <Panel title="1. Thông tin cánh đồng">
            <div className="space-y-5 p-5">
              <CustomerPicker
                id="field-owner"
                value={input.customerId}
                disabled={!!field || !!ticket}
                onChange={(customerId) => change({ customerId })}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tên cánh đồng" htmlFor="field-name" required>
                  <input
                    id="field-name"
                    placeholder="Ví dụ: Cánh đồng số 3"
                    className={inputClass()}
                    maxLength={160}
                    value={proposal.name}
                    onChange={(event) => propose({ name: event.target.value })}
                  />
                </Field>
                <Field label="Địa chỉ" htmlFor="field-address" required={preparing}>
                  <input
                    id="field-address"
                    className={inputClass()}
                    maxLength={500}
                    value={proposal.address}
                    onChange={(event) => propose({ address: event.target.value })}
                  />
                </Field>
              </div>
              {!preparing && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Vĩ độ tham chiếu"
                      htmlFor="field-latitude"
                      hint={
                        proposal.areaMode === 'AREA'
                          ? 'Để đánh dấu vị trí trên bản đồ.'
                          : 'Chỉ lưu khi chưa có ranh giới.'
                      }
                    >
                      <input
                        id="field-latitude"
                        inputMode="decimal"
                        placeholder="10.790000"
                        className={inputClass()}
                        value={input.latitude}
                        onChange={(event) => change({ latitude: event.target.value })}
                      />
                    </Field>
                    <Field label="Kinh độ tham chiếu" htmlFor="field-longitude">
                      <input
                        id="field-longitude"
                        inputMode="decimal"
                        placeholder="106.950000"
                        className={inputClass()}
                        value={input.longitude}
                        onChange={(event) => change({ longitude: event.target.value })}
                      />
                    </Field>
                  </div>
                  <Field label="Mô tả" htmlFor="field-description">
                    <textarea
                      id="field-description"
                      className={inputClass()}
                      maxLength={1000}
                      value={input.description}
                      onChange={(event) => change({ description: event.target.value })}
                    />
                  </Field>
                </>
              )}
            </div>
          </Panel>
          <Panel
            title="2. Khu vực"
            aside={
              suggested &&
              suggested.polygon !== proposal.polygon && (
                <Button
                  variant="outline"
                  icon="content_copy"
                  onClick={() =>
                    propose({
                      areaMode: suggested.areaMode,
                      polygon: suggested.polygon,
                      drawing: false,
                      kmlName: suggested.kmlName,
                      areaHa: '',
                    })
                  }
                >
                  Dùng ranh giới khách đề xuất
                </Button>
              )
            }
          >
            <div className="space-y-5 p-5">
              <AreaEditor
                proposal={proposal}
                shapes={shapes}
                error={areaError}
                onChange={propose}
                onError={setAreaError}
              />
            </div>
          </Panel>
        </div>
        <aside className="space-y-5 lg:sticky lg:top-24">
          <Panel title="Xem trước ranh giới">
            <div className="p-5">
              <FactRows
                items={[
                  ['Nguồn ranh giới', areaSources[proposal.areaMode]],
                  ['Số đỉnh', proposal.polygon.length || ''],
                  ['Diện tích', area === null ? '' : `${formatArea(area)} ha`],
                  [
                    'Chu vi',
                    !proposal.drawing && proposal.polygon.length >= 3
                      ? `${Math.round(measurePolygon(proposal.polygon).perimeter)} m`
                      : '',
                  ],
                ]}
              />
            </div>
          </Panel>
          <Panel title={preparing ? 'Phiếu đang xử lý' : 'Căn cứ thay đổi'}>
            <div className="space-y-4 p-5">
              <BasisPicker
                tickets={
                  ticket
                    ? [ticket]
                    : basisTickets(data, input.customerId, userName).filter((item) =>
                        ticketFits(item, field?.id ?? null),
                      )
                }
                value={basis}
                locked={!!ticket}
                onChange={(value) => {
                  setBasis(value)
                  setProblem('')
                }}
              />
              {planned.length > 0 && (
                <Notice tone="warning" className="">
                  {planned.length} nhiệm vụ chưa bay cần xem lại kế hoạch nếu ranh giới thay đổi:{' '}
                  {planned.map((item) => item.code).join(', ')}.
                </Notice>
              )}
              <div className="space-y-3">
                <Button type="submit" icon="save" className="w-full" disabled={sending}>
                  {sending ? 'Đang lưu…' : preparing ? 'Lưu đề xuất' : 'Lưu cánh đồng'}
                </Button>
                <Button variant="secondary" className="w-full" onClick={back}>
                  Hủy
                </Button>
              </div>
            </div>
          </Panel>
        </aside>
      </form>
    </>
  )
}
