import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { isGroup, navigationFor, type NavCounts, type NavGroup, type NavLeaf } from '@/app/navigation'
import Icon from '@/components/ui/Icon'
import { useAuth } from '@/auth/authContext'
import { loginPath, portalInfo, type Portal } from '@/auth/model'
import Brand from '@/components/brand/Brand'

const brandCaptions: Record<Portal, string> = {
  admin: 'ADMINISTRATION',
  staff: 'OPERATIONS WORKSPACE',
  customer: 'KHÔNG GIAN KHÁCH HÀNG',
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-space-sm px-space-md py-space-sm rounded-lg font-label-lg text-label-lg transition-colors ${
    isActive
      ? 'bg-primary-fixed text-on-primary-fixed font-semibold'
      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
  }`

const workText = (count: number) => (count ? `${count} việc cần xử lý` : undefined)

/** Số việc; trình đọc màn hình nghe qua mô tả của mục nên ở đây chỉ để nhìn. */
function Count({ value }: { value: number }) {
  return value > 0 ? (
    <span aria-hidden="true" className="workspace-nav-count">
      {value > 99 ? '99+' : value}
    </span>
  ) : null
}

function LeafLink({ item, rail, count = 0 }: { item: NavLeaf; rail?: boolean; count?: number }) {
  return (
    <NavLink
      to={item.to}
      end={item.exact}
      className={navClass}
      title={rail ? item.label : undefined}
      aria-description={workText(count)}
    >
      {item.icon && <Icon name={item.icon} />}
      <span className={rail ? 'sr-only' : 'flex-1'}>{item.label}</span>
      {item.tag && !rail && (
        <span className="rounded bg-tertiary-fixed px-1.5 py-0.5 font-label-sm text-label-sm uppercase text-on-tertiary-fixed">
          {item.tag}
        </span>
      )}
      <Count value={count} />
    </NavLink>
  )
}

interface GroupProps {
  group: NavGroup
  rail: boolean
  counts: NavCounts
  onExpand: () => void
}

function Group({ group, rail, counts, onExpand }: GroupProps) {
  const { pathname } = useLocation()
  const containsActive = group.children.some((c) => pathname.startsWith(c.to))
  const [open, setOpen] = useState(true)
  const total = group.children.reduce((sum, child) => sum + (counts[child.to] ?? 0), 0)
  // Thu gọn thì không đủ chỗ cho mục con: bấm vào nhóm sẽ mở thanh bên ra với nhóm đó.
  if (rail)
    return (
      <button
        type="button"
        aria-label={`Mở nhóm ${group.label}`}
        title={group.label}
        aria-description={workText(total)}
        onClick={() => {
          setOpen(true)
          onExpand()
        }}
        className={`grid min-h-11 place-items-center rounded-lg hover:bg-surface-container-low ${
          containsActive ? 'bg-primary-fixed text-on-primary-fixed' : 'text-on-surface-variant'
        }`}
      >
        <Icon name={group.icon} />
        <Count value={total} />
      </button>
    )
  return (
    <div className="mt-space-xs flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-description={open ? undefined : workText(total)}
        className={`flex items-center justify-between rounded-lg px-space-md py-space-sm font-title-sm text-title-sm hover:bg-surface-container-low ${
          containsActive ? 'text-on-surface' : 'text-on-surface-variant'
        }`}
      >
        <span className="flex items-center gap-space-sm">
          <Icon name={group.icon} />
          {group.label}
        </span>
        <span className="flex items-center gap-2">
          {/* Nhóm đang mở thì số đã nằm ở từng mục con. */}
          {!open && <Count value={total} />}
          <Icon name={open ? 'expand_less' : 'expand_more'} size={18} className="text-on-surface-variant" />
        </span>
      </button>
      {open && (
        <div
          className={`mt-0.5 flex flex-col gap-space-xs ${group.children.some((child) => child.icon) ? 'pl-4' : 'pl-8'}`}
        >
          {group.children.map((child) => (
            <LeafLink key={child.to} item={child} count={counts[child.to]} />
          ))}
        </div>
      )}
    </div>
  )
}

interface SidebarProps {
  portal: Portal
  /** Thu gọn, chỉ hiện biểu tượng. */
  rail: boolean
  counts: NavCounts
  onExpand: () => void
  onNavigate: () => void
}

export default function Sidebar({ portal, rail, counts, onExpand, onNavigate }: SidebarProps) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)
  const navigation = navigationFor(portal, session)
  const signOut = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    const completion = logout()
    navigate(loginPath(portal), { replace: true })
    await completion
  }
  return (
    <>
      <div className="workspace-brand">
        <Brand to={`/${portal}`} caption={brandCaptions[portal]} />
      </div>
      {!rail && <div className="workspace-nav-label">{portalInfo[portal].label}</div>}
      {/* Close the mobile drawer after picking a link */}
      <nav
        className="flex flex-1 flex-col gap-space-xs overflow-y-auto px-space-sm py-space-sm"
        onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate()}
      >
        {navigation.map((item) =>
          isGroup(item) ? (
            <Group key={item.label} group={item} rail={rail} counts={counts} onExpand={onExpand} />
          ) : (
            <LeafLink key={item.to} item={item} rail={rail} count={counts[item.to]} />
          ),
        )}
      </nav>
      {!rail && (
        <div className="workspace-sidebar-note">
          <Icon name={portal === 'admin' ? 'verified_user' : 'eco'} size={22} />
          <p>
            {portal === 'admin' ? 'Quản trị với sự an tâm.' : 'Công nghệ vun trồng tương lai.'}
            <small>SMARTDRONEHUB / 5BROS</small>
          </p>
        </div>
      )}
      <div className="workspace-sidebar-exit">
        <button
          type="button"
          disabled={loggingOut}
          onClick={signOut}
          title={rail ? 'Đăng xuất' : undefined}
          className={`flex min-h-11 w-full items-center gap-3 ${rail ? 'justify-center' : ''} rounded-lg px-3 py-2 text-sm font-semibold`}
        >
          <Icon name="logout" size={20} />
          <span className={rail ? 'sr-only' : ''}>{loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
        </button>
      </div>
    </>
  )
}
