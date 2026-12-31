import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import BackButton from '@/components/ui/BackButton'
import Icon from '@/components/ui/Icon'
import { usePortalPath } from '@/app/usePortalNavigation'

export interface Crumb {
  label: string
  to?: string
}

export interface PageHeadingProps {
  title: ReactNode
  subtitle?: ReactNode
  crumbs?: Crumb[]
  badge?: ReactNode
  actions?: ReactNode
  /** Thanh tiến độ, nằm hết chiều ngang giữa đường dẫn và tên trang. */
  steps?: ReactNode
  /** Mặc định lấy trang cha trong `crumbs`; trang trong menu không có cha nên không có nút Quay lại. */
  back?: string | (() => void)
  /** Ảnh nền ruộng cho trang chính của khách; bỏ trống thì tiêu đề trơn như thường. */
  scene?: 'mission' | 'field' | 'weather' | 'profile'
}

export default function PageHeading({ title, subtitle, crumbs, badge, actions, steps, back, scene }: PageHeadingProps) {
  const pathFor = usePortalPath()
  const parent = crumbs?.findLast((crumb) => crumb.to)?.to
  const backTo = back ?? (parent && pathFor(parent))
  return (
    <div
      className={`mb-5 flex flex-col justify-between gap-space-md md:flex-row ${
        scene ? `page-scene page-scene--${scene} md:items-center` : 'border-b border-outline-variant pb-4 md:items-end'
      }`}
    >
      {scene && (
        <img
          src={scene === 'field' || scene === 'profile' ? '/images/terraces-detail.webp' : '/images/terraces-hero.webp'}
          alt=""
        />
      )}
      <div className={`flex min-w-0 flex-col gap-1 ${steps ? 'flex-1' : ''}`}>
        {(crumbs || backTo) && (
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            {backTo && <BackButton to={backTo} />}
            {crumbs && (
              <nav
                aria-label="Đường dẫn"
                className="flex flex-wrap items-center gap-space-xs font-label-md text-label-md text-secondary"
              >
                {crumbs.map((c, i) => (
                  <span key={c.label} className="flex items-center gap-space-xs">
                    {i > 0 && <Icon name="chevron_right" size={14} />}
                    {i === crumbs.length - 1 ? (
                      <span className="font-semibold text-primary">{c.label}</span>
                    ) : c.to ? (
                      <Link to={pathFor(c.to)} className="hover:text-on-surface">
                        {c.label}
                      </Link>
                    ) : (
                      <span>{c.label}</span>
                    )}
                  </span>
                ))}
              </nav>
            )}
          </div>
        )}
        {steps}
        <div className="flex flex-wrap items-center gap-space-sm">
          <h1 className="text-headline-lg text-on-surface">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="font-body-md text-body-md text-on-surface-variant">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-space-sm whitespace-nowrap md:justify-end">{actions}</div>
      )}
    </div>
  )
}
