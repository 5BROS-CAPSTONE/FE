import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import RowMenu, { type MenuItem } from '@/components/ui/RowMenu'

export interface Column<T> {
  label: string
  cell: (row: T) => ReactNode
}

interface DataTableProps<T> {
  label: string
  columns: Column<T>[]
  rows: T[]
  keyOf: (row: T, index: number) => string
  /** Có tên đơn vị (ví dụ "drone") thì chia trang và ghi tổng số ở chân bảng. */
  unit?: string
  /** Đổi bộ lọc thì về trang đầu. */
  resetKey?: string
  /** Bấm chỗ nào trên dòng cũng theo đường dẫn ở cột đầu. Dòng không được có nút khác. */
  linkedRows?: boolean
}

const pageSizes = [10, 20, 50]

/** Bảng nhiều cột; khung hẹp thì mỗi dòng thành một thẻ, tên cột đứng trước giá trị. */
export default function DataTable<T>({
  label,
  columns,
  rows,
  keyOf,
  unit,
  resetKey = '',
  linkedRows,
}: DataTableProps<T>) {
  const [size, setSize] = useState(pageSizes[0])
  const [position, setPosition] = useState({ page: 0, of: resetKey })
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const page = position.of === resetKey ? Math.min(position.page, pages - 1) : 0
  const go = (next: number) => setPosition({ page: next, of: resetKey })
  const start = unit ? page * size : 0
  const shown = unit ? rows.slice(start, start + size) : rows
  return (
    <div className="data-table" data-many={columns.length > 5 || undefined} data-linked={linkedRows}>
      <div className="data-table-scroll">
        <table aria-label={label}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.label} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, index) => (
              <tr key={keyOf(row, start + index)}>
                {columns.map((column) => (
                  <td key={column.label} data-label={column.label}>
                    <div>{column.cell(row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unit && rows.length > 0 && (
        <div className="data-table-foot">
          <span>
            Hiển thị {start + 1} - {start + shown.length} trong tổng số {rows.length} {unit}
          </span>
          <label>
            Số mục
            <select
              value={size}
              onChange={(event) => {
                setSize(Number(event.target.value))
                go(0)
              }}
            >
              {pageSizes.map((item) => (
                <option key={item} value={item}>
                  {item} / trang
                </option>
              ))}
            </select>
          </label>
          <span className="flex items-center gap-1">
            <button
              type="button"
              className="ui-icon-button"
              aria-label="Trang trước"
              disabled={page === 0}
              onClick={() => go(page - 1)}
            >
              <Icon name="chevron_left" size={20} />
            </button>
            <span aria-current="page">
              {page + 1}/{pages}
            </span>
            <button
              type="button"
              className="ui-icon-button"
              aria-label="Trang sau"
              disabled={page + 1 >= pages}
              onClick={() => go(page + 1)}
            >
              <Icon name="chevron_right" size={20} />
            </button>
          </span>
        </div>
      )}
    </div>
  )
}

interface RowActionsProps {
  /** Tên của dòng, ghép vào nhãn nút cho trình đọc màn hình. */
  name: string
  /** Bỏ trống khi bấm tên dòng đã mở được chi tiết. */
  view?: string
  /** Xem nhanh bằng hộp thoại thay vì mở trang chi tiết. */
  onView?: () => void
  onEdit?: () => void
  onRetire?: () => void
  /** Một thao tác riêng của danh sách. */
  extra?: { label: string; icon: string; onClick: () => void }
  menu?: MenuItem[]
}

/** Cột Thao tác giống nhau ở mọi danh sách: xem, sửa, ngưng hoặc menu ⋮. */
export function RowActions({ name, view, onView, onEdit, onRetire, extra, menu }: RowActionsProps) {
  return (
    <span className="row-actions">
      {view && (
        <Link to={view} className="ui-icon-button" title="Xem chi tiết" aria-label={`Xem chi tiết ${name}`}>
          <Icon name="visibility" size={18} />
        </Link>
      )}
      {onView && (
        <button
          type="button"
          className="ui-icon-button"
          title="Xem chi tiết"
          aria-label={`Xem chi tiết ${name}`}
          onClick={onView}
        >
          <Icon name="visibility" size={18} />
        </button>
      )}
      {onEdit && (
        <button
          type="button"
          className="ui-icon-button"
          title="Chỉnh sửa"
          aria-label={`Chỉnh sửa ${name}`}
          onClick={onEdit}
        >
          <Icon name="edit" size={18} />
        </button>
      )}
      {extra && (
        <button
          type="button"
          onClick={extra.onClick}
          className="ui-icon-button"
          title={extra.label}
          aria-label={`${extra.label} ${name}`}
        >
          <Icon name={extra.icon} size={18} />
        </button>
      )}
      {onRetire && (
        <button
          type="button"
          className="ui-icon-button text-error"
          title="Ngưng sử dụng"
          aria-label={`Ngưng sử dụng ${name}`}
          onClick={onRetire}
        >
          <Icon name="block" size={18} />
        </button>
      )}
      {!!menu?.length && <RowMenu items={menu} label={`Thao tác với ${name}`} />}
    </span>
  )
}
