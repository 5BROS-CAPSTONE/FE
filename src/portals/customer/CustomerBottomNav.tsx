import { NavLink } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import { customerWeatherPath } from '@/features/weather/paths'
import { customerNavigation } from './navigation'

/** Hồ sơ đã có ở ảnh đại diện phía trên; Thời tiết nằm trong menu ☰, thêm vào đây thì chữ dính nhau. */
const elsewhere = ['/customer/ho-so', customerWeatherPath]

/** Điện thoại: các mục chính nằm dưới đáy, vừa tầm ngón cái. */
export default function CustomerBottomNav() {
  return (
    <nav aria-label="Điều hướng nhanh" className="customer-bottom-nav">
      {customerNavigation
        .filter((item) => !elsewhere.includes(item.to))
        .map((item) => (
          <NavLink key={item.to} to={item.to} end={item.exact}>
            <Icon name={item.icon ?? 'folder_open'} size={20} />
            {item.label.replace(' của tôi', '')}
          </NavLink>
        ))}
    </nav>
  )
}
