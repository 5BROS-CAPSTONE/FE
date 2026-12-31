import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import FieldShape from '@/components/brand/FieldShape'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import Panel from '@/components/ui/Panel'
import ActionCard from '@/features/requests/components/ActionCard'
import FieldMap from '@/features/requests/components/FieldMap'
import TicketRow from '@/features/requests/components/TicketRow'
import FlightList from '@/features/requests/components/FlightList'
import { requestPaths } from '@/features/requests/paths'
import { useRequests } from '@/features/requests/requestsContext'
import { ticketItems } from '@/features/requests/ticketItems'
import { ownFields } from '@/features/requests/ticketRules'
import { upcomingFlights } from '@/features/requests/upcomingFlights'
import HomeWeather from '@/features/weather/HomeWeather'

export default function CustomerHomePage() {
  const { session } = useAuth()
  const { data, customerId } = useRequests()
  const navigate = useNavigate()
  const fields = ownFields(data, customerId).filter((field) => field.active)
  const area = fields.reduce((sum, field) => sum + field.areaHa, 0)
  const items = ticketItems(data, customerId)
  const inGroup = (group: string) => items.filter((item) => item.group === group)
  const action = inGroup('action')
  const working = inGroup('working')
  const drafts = inGroup('draft')
  const doneMissions = inGroup('done').filter((item) => item.kind === 'mission')
  const flights = upcomingFlights(data, customerId)
  const steps = [
    { title: 'Thêm cánh đồng', note: 'Gửi vị trí và ranh giới để đội vận hành xác minh.', done: fields.length > 0 },
    { title: 'Tạo phiếu nhiệm vụ', note: 'Chọn việc cần làm, ngày và ca bay.', done: false },
    { title: 'Theo dõi tiến độ', note: 'Mọi thay đổi của phiếu đều hiện ở trang này.', done: false },
  ]
  return (
    <>
      {/* Ảnh và số liệu là một khối, không để thẻ nổi đè lên ảnh. */}
      <div className="home-cover">
        <section className="home-cover-photo">
          <img src="/images/terraces-hero.webp" alt="" />
          <div className="min-w-0">
            <h1>Xin chào, {session?.user.fullName}</h1>
            <p>
              {action.length
                ? `Bạn có ${action.length} việc cần xử lý.`
                : 'Mọi phiếu đều ổn, bạn chưa cần làm gì thêm.'}
            </p>
          </div>
          <Link to={requestPaths.newMissionTicket()} className="site-button site-button--lime">
            <Icon name="add" size={20} />
            Tạo nhiệm vụ mới
          </Link>
        </section>
        <section className="home-cover-metrics" aria-label="Số liệu nhanh">
          <MetricCard label="Cần bạn xử lý" value={action.length} to="#home-action" />
          <MetricCard label="Đang xử lý" value={working.length} to="#home-working" />
          <MetricCard
            label="Nhiệm vụ đã kết thúc"
            value={doneMissions.length}
            to={`${requestPaths.missionTickets}?nhom=done`}
          />
          <MetricCard label="Diện tích đang sử dụng" value={`${area.toFixed(1)} ha`} to={requestPaths.fields} />
        </section>
      </div>
      <div className="space-y-5">
        <div id="home-action">
          {action.length > 0 && (
            <section aria-labelledby="home-action-title">
              <h2 id="home-action-title" className="mb-3 text-title-lg">
                Cần bạn xử lý
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {action.map((item) => (
                  <ActionCard key={item.code} item={item} />
                ))}
              </div>
            </section>
          )}
          {!items.length && (
            <Panel title="Bắt đầu với 3 bước">
              <ol className="home-steps">
                {steps.map((step, index) => (
                  <li key={step.title} data-done={step.done || undefined}>
                    <span aria-hidden="true">{step.done ? <Icon name="check" size={20} /> : index + 1}</span>
                    <div>
                      <strong>
                        {step.title}
                        {step.done && <span className="sr-only"> (đã xong)</span>}
                      </strong>
                      <p>{step.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
        </div>
        <HomeWeather fields={fields} />
        {/* Hai khung cùng hàng cao bằng nhau để không hở khoảng trống ở cột ngắn hơn. */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div id="home-working" className="min-w-0">
            <Panel
              title="Đang xử lý"
              className="h-full"
              aside={<Link to={requestPaths.missionTickets}>Xem tất cả</Link>}
            >
              {working.length ? (
                <div className="ticket-rows">
                  {working.map((item) => (
                    <TicketRow key={item.code} item={item} compact />
                  ))}
                </div>
              ) : (
                <p className="p-5 text-sm text-on-surface-variant">Chưa có phiếu nào đang được xử lý.</p>
              )}
            </Panel>
          </div>
          <Panel
            title="Lịch bay sắp tới"
            className="h-full"
            aside={flights.length > 3 && <Link to={requestPaths.missionTickets}>Xem tất cả</Link>}
          >
            {flights.length ? (
              <FlightList flights={flights.slice(0, 3)} />
            ) : (
              <p className="p-5 text-sm text-on-surface-variant">Chưa có nhiệm vụ nào từ hôm nay trở đi.</p>
            )}
          </Panel>
        </div>
        {drafts.length > 0 && (
          <Panel title="Bản nháp chưa gửi">
            <div className="ticket-rows">
              {drafts.map((item) => (
                <TicketRow key={item.code} item={item} compact />
              ))}
            </div>
          </Panel>
        )}
        <Panel title="Cánh đồng của tôi" aside={<Link to={requestPaths.fields}>Xem tất cả</Link>}>
          <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {fields.length > 0 && (
              <FieldMap
                title="Vị trí các cánh đồng đang sử dụng"
                shapes={fields.map((field) => ({
                  id: field.id,
                  label: field.name,
                  polygon: field.polygon,
                  pin: field.pin,
                }))}
              />
            )}
            <div className="flex min-w-0 flex-col justify-between gap-4">
              {fields.length ? (
                <ul className="divide-y divide-outline-variant">
                  {fields.slice(0, 5).map((field) => (
                    <li key={field.id} className="flex items-center gap-3 py-3 text-sm">
                      <FieldShape polygon={field.polygon} />
                      <span className="min-w-0 flex-1 font-medium">{field.name}</span>
                      <span className="shrink-0 text-on-surface-variant">{field.areaHa.toFixed(1)} ha</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-on-surface-variant">Bạn chưa có cánh đồng nào đang sử dụng.</p>
              )}
              <Button
                variant="outline"
                icon="add"
                className="w-full"
                onClick={() => navigate(requestPaths.newFieldTicket('ADD_FIELD'))}
              >
                Thêm cánh đồng
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
