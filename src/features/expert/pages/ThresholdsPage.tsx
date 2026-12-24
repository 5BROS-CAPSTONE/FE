import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import { missionTypeLabels } from '@/features/requests/labels'
import { OnBadge, ScoreScale } from '../components/PolicyBits'
import ThresholdFormDialog from '../components/ThresholdFormDialog'
import { isDefaultSet, scopeText, scoreText } from '../policyRules'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

export default function ThresholdsPage() {
  const dialog = useDialogParam()
  const { policy, profiles } = usePolicyWork()
  const code = dialog.get('sua')
  const edited = policy.thresholds.find((set) => set.code === code)
  return (
    <>
      <PageHeading
        title="Bộ ngưỡng quyết định"
        subtitle="Đổi điểm khả thi (0 đến 1) của DSS thành bay, bay có điều kiện hoặc không bay."
        actions={
          <Button icon="add" onClick={() => dialog.open('sua', 'moi')}>
            Thêm bộ ngưỡng
          </Button>
        }
      />
      <Notice>
        Mỗi chuyến dùng một bộ, ưu tiên theo thứ tự: khớp cả loại nhiệm vụ và dòng drone, khớp loại nhiệm vụ, khớp dòng
        drone, rồi mới tới bộ mặc định. Luật cứng luôn được xét trước.
      </Notice>
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        <DataTable
          label="Danh sách bộ ngưỡng"
          rows={policy.thresholds}
          keyOf={(set) => set.code}
          columns={[
            {
              label: 'Mã',
              cell: (set) => (
                <>
                  <Link {...dialog.link('sua', set.code)}>{set.code}</Link>
                  {isDefaultSet(set) && <small>Bộ mặc định</small>}
                </>
              ),
            },
            { label: 'Loại nhiệm vụ', cell: (set) => (set.type ? missionTypeLabels[set.type] : 'Mọi loại') },
            {
              label: 'UAV Profile',
              cell: (set) => (set.profileId ? scopeText({ type: '', profileId: set.profileId }, profiles) : 'Mọi dòng'),
            },
            {
              label: 'Thang điểm',
              cell: (set) => (
                <div className="min-w-32">
                  <ScoreScale {...set} />
                </div>
              ),
            },
            { label: 'Có điều kiện từ', cell: (set) => scoreText(set.degraded) },
            { label: 'Bay từ', cell: (set) => scoreText(set.fly) },
            { label: 'Phiên bản', cell: (set) => `v${set.version}` },
            { label: 'Tình trạng', cell: (set) => <OnBadge on={set.active} labels={['Đang dùng', 'Đã ngưng']} /> },
            {
              label: 'Thao tác',
              cell: (set) => <RowActions name={set.code} onEdit={() => dialog.open('sua', set.code)} />,
            },
          ]}
        />
      </div>
      {(edited || code === 'moi') && <ThresholdFormDialog key={`${code}-${edited?.version}`} set={edited} />}
    </>
  )
}
