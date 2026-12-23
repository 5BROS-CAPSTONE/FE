import { NavLink } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import { customerNavigation } from './navigation'

/** Điện thoại: các mục chính nằm dưới đáy, vừa tầm ngón cái. Hồ sơ đã có ở ảnh đại diện phía trên. */
export default function CustomerBottomNav() {
  return (
    <nav aria-label="Điều hướng nhanh" className="customer-bottom-nav">
      {customerNavigation
        .filter((item) => item.to !== '/customer/ho-so')
        .map((item) => (
          <NavLink key={item.to} to={item.to} end={item.exact}>
            <Icon name={item.icon ?? 'folder_open'} size={20} />
            {item.label.replace(' của tôi', '')}
          </NavLink>
        ))}
    </nav>
  )
}
