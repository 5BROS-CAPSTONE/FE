import { useNavigate, useSearchParams } from 'react-router-dom'
import { staffPaths } from '@/features/manager/paths'

type DialogName = 'xem' | 'sua' | 'thu'
const names = ['xem', 'sua', 'thu', 'deXuat']

/** Hộp thoại nằm trên địa chỉ cùng bộ lọc: gửi đường dẫn được, đóng lại vẫn giữ danh sách và vị trí cuộn. */
export function useDialogParam() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const proposal = params.get('deXuat')
  const withDialog = (name?: DialogName, value = '') => {
    const next = new URLSearchParams(params)
    names.forEach((item) => next.delete(item))
    if (name) next.set(name, value)
    return next
  }
  return {
    get: (name: DialogName) => params.get(name),
    /** Mã trường hợp rà soát đã đề xuất sửa, nếu mở từ đó. */
    proposal,
    link: (name: DialogName, value: string) => ({
      to: { search: withDialog(name, value).toString() },
      preventScrollReset: true,
    }),
    open: (name: DialogName, value: string) => setParams(withDialog(name, value), { preventScrollReset: true }),
    /** Mở từ một trường hợp rà soát thì đóng xong quay về đúng trường hợp đó. */
    close: () =>
      proposal
        ? navigate(staffPaths.override(proposal), { replace: true })
        : setParams(withDialog(), { replace: true, preventScrollReset: true }),
  }
}
