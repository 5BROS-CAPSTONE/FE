import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import type { NavCounts } from '@/app/navigation'
import Header from '@/components/layout/Header'
import Sidebar from '@/components/layout/Sidebar'
import Icon from '@/components/ui/Icon'
import Toast from '@/components/ui/Toast'
import { useFleet } from '@/store/fleetContext'
import type { Portal } from '@/auth/model'
import { useAuth } from '@/auth/authContext'
import PageTransition from '@/motion/PageTransition'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useStoredFlag } from '@/hooks/useStoredFlag'
import MaintenanceNotice from '@/settings/MaintenanceNotice'

const documentTitles: Record<Portal, string> = {
  admin: 'Quản trị hệ thống',
  staff: 'Không gian vận hành',
  customer: 'Không gian khách hàng',
}

const noCounts: NavCounts = {}

interface AppLayoutProps {
  portal: Portal
  /** Thông báo của kho dữ liệu riêng của cổng; bỏ trống thì dùng của đội bay. */
  toast?: string | null
  note?: string
  headerActions?: ReactNode
  bottomNav?: ReactNode
  /** Số việc cần làm hiện cạnh từng mục trên thanh bên. */
  counts?: NavCounts
}

/** Khung dùng chung cho mọi cổng: thanh bên, thanh trên và vùng nội dung. */
export default function AppLayout({
  portal,
  toast,
  note = 'Dữ liệu nghiệp vụ trong không gian này là dữ liệu trải nghiệm.',
  headerActions,
  bottomNav,
  counts = noCounts,
}: AppLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [collapsed, setCollapsed] = useStoredFlag('smartdronehub-sidebar-collapsed')
  /** Máy tính: thanh bên thu lại chỉ còn biểu tượng. Điện thoại vẫn dùng ngăn kéo như cũ. */
  const rail = desktop && collapsed
  const drawerRef = useRef<HTMLElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)
  const fleet = useFleet()
  const { session } = useAuth()
  const [wasDesktop, setWasDesktop] = useState(desktop)
  if (desktop !== wasDesktop) {
    setWasDesktop(desktop)
    if (desktop) setMenuOpen(false)
  }
  useEffect(() => {
    document.title = `${documentTitles[portal]} · SmartDroneHub`
  }, [portal])
  useEffect(() => {
    if (desktop || !menuOpen) return
    const previous = openerRef.current ?? (document.activeElement as HTMLElement | null)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuOpen(false)
      }
      if (event.key !== 'Tab') return
      const items = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])') ?? [],
      ).filter((item) => item.getClientRects().length)
      if (!items.length) return
      event.preventDefault()
      const index = items.indexOf(document.activeElement as HTMLElement)
      items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [menuOpen, desktop])

  return (
    <div className={`workspace workspace--${portal} min-h-screen bg-surface`}>
      {menuOpen && (
        <button
          type="button"
          aria-label="Đóng menu"
          tabIndex={-1}
          className="fixed inset-0 z-40 bg-inverse-surface/40 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        id="workspace-navigation"
        ref={drawerRef}
        inert={!desktop && !menuOpen}
        aria-hidden={!desktop && !menuOpen}
        data-rail={rail || undefined}
        role={desktop ? 'complementary' : 'dialog'}
        aria-label="Điều hướng không gian làm việc"
        aria-modal={!desktop && menuOpen ? true : undefined}
        className={`workspace-sidebar fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-[transform,width] duration-200 lg:translate-x-0 ${rail ? 'lg:w-20' : ''} ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="drawer-topbar">
          <span>Không gian làm việc</span>
          <button type="button" aria-label="Đóng điều hướng" onClick={() => setMenuOpen(false)}>
            <Icon name="close" />
          </button>
        </div>
        <Sidebar
          portal={portal}
          rail={rail}
          counts={counts}
          onExpand={() => setCollapsed(false)}
          onNavigate={() => setMenuOpen(false)}
        />
      </aside>

      <div
        className={`min-w-0 transition-[padding] duration-200 ${rail ? 'lg:pl-20' : 'lg:pl-64'}`}
        inert={!desktop && menuOpen}
      >
        <Header
          portal={portal}
          actions={headerActions}
          menuOpen={menuOpen}
          rail={rail}
          onToggleRail={() => setCollapsed(!rail)}
          onOpenMenu={(button) => {
            openerRef.current = button
            setMenuOpen(true)
          }}
        />
        <main className="min-h-screen w-full px-space-md pb-space-lg pt-20 md:px-space-lg md:pt-24">
          <div className="workspace-demo-note">
            <span className="rounded bg-secondary-container px-1.5 py-0.5 font-semibold">
              {session?.mode === 'demo' ? 'Đăng nhập demo' : 'Đã kết nối tài khoản'}
            </span>
            {note}
          </div>
          <MaintenanceNotice />
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
        {bottomNav}
      </div>

      <Toast message={toast === undefined ? fleet.toast : toast} />
    </div>
  )
}
