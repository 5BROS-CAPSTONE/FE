import { Link } from 'react-router-dom'
import BrandMark from './BrandMark'

export default function Brand({
  to = '/',
  light = false,
  caption = 'CÔNG NGHỆ VUN TRỒNG TƯƠNG LAI',
}: {
  to?: string
  light?: boolean
  caption?: string
}) {
  return (
    <Link to={to} className={`brand ${light ? 'brand--light' : ''}`} aria-label="SmartDroneHub · Trang chủ">
      <BrandMark />
      <span>
        <strong>
          SmartDrone<span>Hub</span>
        </strong>
        <small>{caption}</small>
      </span>
    </Link>
  )
}
