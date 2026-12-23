import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import { OnBadge, ScoreScale } from '../components/PolicyBits'
import { expertPaths } from '../paths'
import { isDefaultSet, scopeText, scoreText, thresholdText } from '../policyRules'
import { usePolicyWork } from '../usePolicyWork'

export default function ThresholdsPage() {
  const navigate = useNavigate()
  const { policy, profiles } = usePolicyWork()
  return (
    <>
      <PageHeading
        title="Bộ ngưỡng quyết định"
        subtitle="Đổi điểm khả thi (0 đến 1) của DSS thành bay, bay có điều kiện hoặc không bay."
        actions={
          <Button icon="add" onClick={() => navigate(expertPaths.newThreshold)}>
            Thêm bộ ngưỡng
          </Button>
        }
      />
      <Notice>
        Mỗi chuyến dùng một bộ, ưu tiên theo thứ tự: khớp cả loại nhiệm vụ và dòng drone, khớp loại nhiệm vụ, khớp dòng
        drone, rồi mới tới bộ mặc định. Luật cứng luôn được xét trước.
      </Notice>
      <FleetRows head={['Áp dụng cho', 'Thang điểm', 'Có điều kiện / Bay', 'Tình trạng']}>
        {policy.thresholds.map((set) => (
          <FleetRow
            key={set.code}
            to={expertPaths.threshold(set.code)}
            icon="linear_scale"
            title={scopeText(set, profiles, 'Mặc định cho mọi chuyến')}
            detail={set.code}
            brief={thresholdText(set)}
            field={<ScoreScale {...set} />}
            fact={`${scoreText(set.degraded)} / ${scoreText(set.fly)}`}
            status={<OnBadge on={set.active} labels={['Đang dùng', 'Đã ngưng']} />}
            statusNote={`Phiên bản v${set.version}${isDefaultSet(set) ? ', bộ mặc định' : ''}`}
          />
        ))}
      </FleetRows>
    </>
  )
}
