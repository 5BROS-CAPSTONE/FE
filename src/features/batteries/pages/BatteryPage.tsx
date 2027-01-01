import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import Skeleton from '@/components/ui/Skeleton'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { BatteryBadge } from '@/features/fleet/components/FleetBadges'
import { batteryStatus, currentSoh, editBatteryProblem } from '@/features/fleet/fleetRules'
import { sohSourceLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { formatDay, formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Battery } from '@/types'
import { needsReading, useBatteryFilter } from '../batteryFilter'
import BatteryWorkspace from '../components/BatteryWorkspace'
import RetireBatteryDialog from '../components/RetireBatteryDialog'
import SohReadingForm from '../components/SohReadingForm'
import { SohRing, SohTrend } from '../components/SohVisuals'

export default function BatteryPage() {
  const { code } = useParams()
  const { fleet, refreshing } = useFleetWork()
  if (!code) return <BatteryWorkspace />
  const battery = fleet.batteries.find((item) => item.code === code)
  if (!battery && !refreshing)
    return <TicketNotFound backTo={fleetPaths.batteries} title="Không tìm thấy pin" text="Không có pin này" />
  return (
    <BatteryWorkspace current={code}>
      {battery ? <BatterySheet key={code} battery={battery} /> : <Skeleton>Đang tải pin</Skeleton>}
    </BatteryWorkspace>
  )
}

function BatterySheet({ battery }: { battery: Battery }) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, flying, refreshing, getDrone, getProfile } = useFleetWork()
  const { query } = useBatteryFilter()
  const sheet = useRef<HTMLElement>(null)
  // Trên điện thoại khung này thay chỗ lưới, nên phải đưa về đầu khung.
  useEffect(() => {
    if (sheet.current && sheet.current.getBoundingClientRect().top < 0) sheet.current.scrollIntoView()
  }, [])
  const [dialog, setDialog] = useState<'retire' | 'edit' | null>(null)
  const [draft, setDraft] = useState<number | null>(null)
  const [saved, setSaved] = useState('')
  const retired = batteryStatus(battery) === 'retired'
  const editable = can('battery:update') && !retired
  const expired = needsReading(battery)
  const soh = currentSoh(battery)
  const problem = editBatteryProblem(fleet, battery, flying)
  const droneLink = (id: string) => {
    const name = getDrone(id)?.name ?? id
    return can('drone:read') ? <Link to={fleetPaths.drone(id, 'pin')}>{name}</Link> : name
  }
  return (
    <article ref={sheet} className="profile-sheet" aria-label={battery.code}>
      <header>
        <Button
          variant="secondary"
          icon="close"
          onClick={() => navigate({ pathname: fleetPaths.batteries, search: query }, { preventScrollReset: true })}
        >
          Đóng
        </Button>
        <div>
          <h2>{battery.code}</h2>
          <BatteryBadge battery={battery} />
          <p>
            {getProfile(battery.profileId)?.model} · {battery.capacityAh} Ah
          </p>
        </div>
        {editable && (
          <>
            <Button variant="danger-outline" onClick={() => setDialog('retire')}>
              Ngưng sử dụng
            </Button>
            <Button
              variant="outline"
              icon="edit"
              onClick={() => (problem ? setDialog('edit') : navigate(fleetPaths.editBattery(battery.code)))}
            >
              Chỉnh sửa
            </Button>
          </>
        )}
      </header>
      <div className="soh-hero">
        <div>
          <SohRing value={draft ?? soh.value} expired={expired} />
          <p>
            {draft === null ? (
              <>Đo ngày {formatDay(soh.date)}</>
            ) : (
              <>
                {soh.value}% → <b>{draft}%</b>
              </>
            )}
          </p>
          {expired && <strong>SoH quá hạn, cần đo lại</strong>}
        </div>
        {editable && (
          <section>
            <h3>Đo lại SoH</h3>
            {saved && (
              <Notice tone="success" className="">
                {saved}
              </Notice>
            )}
            <SohReadingForm battery={battery} onSaved={setSaved} onDraft={setDraft} />
          </section>
        )}
      </div>
      <section className="profile-row">
        <h3>Thông tin</h3>
        <dl className="profile-facts">
          <div>
            <dt>Drone đang gắn</dt>
            <dd>
              {battery.droneId ? (
                <>
                  {droneLink(battery.droneId)} · vị trí {battery.slot}
                </>
              ) : (
                'Chưa gắn'
              )}
            </dd>
          </div>
          <div>
            <dt>Ngày thêm</dt>
            <dd>{formatMoment(battery.addedAt)}</dd>
          </div>
          <div>
            <dt>Người thêm</dt>
            <dd>{battery.addedBy}</dd>
          </div>
          {retired && (
            <div>
              <dt>Ngày ngưng</dt>
              <dd>{battery.retiredAt ? formatMoment(battery.retiredAt) : 'Chưa có ngày'}</dd>
            </div>
          )}
        </dl>
      </section>
      {refreshing ? (
        <div className="profile-blocks">
          <Skeleton rows={2}>Đang tải lịch sử SoH</Skeleton>
          <Skeleton rows={2}>Đang tải lịch sử gắn</Skeleton>
        </div>
      ) : (
        <>
          {battery.soh.length > 1 && (
            <section className="profile-row">
              <h3>SoH theo thời gian</h3>
              <SohTrend readings={battery.soh} />
            </section>
          )}
          <div className="profile-blocks">
            <section className="profile-block">
              <h3>Lịch sử SoH</h3>
              <ul>
                {battery.soh.map((reading, index) => (
                  <li key={index}>
                    <div>
                      {formatDay(reading.date)}
                      <small>
                        {sohSourceLabels[reading.source]} · {reading.by}
                      </small>
                    </div>
                    <strong>{reading.value}%</strong>
                  </li>
                ))}
              </ul>
            </section>
            <section className="profile-block">
              <h3>Lịch sử gắn</h3>
              <ul>
                {battery.mounts.map((mount, index) => (
                  <li key={index}>
                    <div>
                      {droneLink(mount.droneId)} · vị trí {mount.slot}
                      <small>
                        Gắn {formatMoment(mount.from)} · {mount.by}
                      </small>
                      <small>
                        {mount.to ? `Tháo ${formatMoment(mount.to)} · ${mount.removedBy || '—'}` : 'Đang gắn'}
                      </small>
                      {mount.reason && <small>Lý do: {mount.reason}</small>}
                    </div>
                  </li>
                ))}
              </ul>
              {!battery.mounts.length && <p>Pin chưa gắn vào drone nào.</p>}
            </section>
          </div>
        </>
      )}
      {dialog === 'retire' && <RetireBatteryDialog battery={battery} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && (
        <BlockedDialog title={`Không thể sửa pin ${battery.code}`} onClose={() => setDialog(null)}>
          {problem}
        </BlockedDialog>
      )}
    </article>
  )
}
