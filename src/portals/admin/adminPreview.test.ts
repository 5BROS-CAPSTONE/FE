import { beforeEach, describe, expect, it } from 'vitest'
import {
  activateConfigVersion,
  activateDeployment,
  auditChanges,
  createConfigVersion,
  createDeployment,
  createMissionType,
  createModelVersion,
  deploymentStatus,
  listAuditEvents,
  listConfigVersions,
  listModels,
  missionTypeProblem,
  operatingConfigProblem,
  resetPreviewStore,
  setMissionTypeActive,
  simulateExpertReview,
  updateMissionType,
  type MissionTypeInput,
  type OperatingConfig,
} from './adminPreview'

const missionType: MissionTypeInput = {
  code: 'KHAO_SAT',
  name: 'Khảo sát',
  description: '',
  requiredFields: ['field'],
  departureModes: ['ON_SITE'],
  defaultDepartureMode: 'ON_SITE',
  operatingParameters: [{ key: '', label: 'Độ cao bay', unit: 'm', value: 5 }],
}

const config: OperatingConfig = {
  weatherTtlMinutes: 60,
  socTtlMinutes: 30,
  sohMaxAgeDays: 30,
  energyReservePercent: 20,
  chargeRatePercentPerMinute: 1,
  chargeTargetPercent: 100,
}

const allEvents = () => listAuditEvents({ search: '', entityType: '', actionCode: '', from: '', to: '' })

describe('adminPreview', () => {
  beforeEach(() => resetPreviewStore())

  describe('loại nhiệm vụ', () => {
    it('kiểm tra mã, chế độ xuất phát và trường cánh đồng bắt buộc', () => {
      expect(missionTypeProblem(missionType)).toBeNull()
      expect(missionTypeProblem({ ...missionType, code: 'khao sat' })).toMatch(/IN HOA/)
      expect(missionTypeProblem({ ...missionType, departureModes: [] })).toMatch(/ít nhất một/)
      expect(missionTypeProblem({ ...missionType, defaultDepartureMode: 'FROM_STATION' })).toMatch(/mặc định/)
      expect(missionTypeProblem({ ...missionType, requiredFields: [] })).toMatch(/cánh đồng/)
      expect(
        missionTypeProblem({
          ...missionType,
          operatingParameters: [{ key: '', label: 'Tốc độ', unit: '', value: Number.NaN }],
        }),
      ).toMatch(/giá trị số/)
    })

    it('không cho trùng mã và không cho đổi mã khi sửa', async () => {
      const created = await createMissionType('Admin', missionType)
      expect(created.operatingParameters[0].key).toBe('do_cao_bay')
      await expect(createMissionType('Admin', missionType)).rejects.toThrow(/đã tồn tại/)
      const updated = await updateMissionType(
        'Admin',
        created.id,
        { ...missionType, code: 'KHAC', name: 'Mới' },
        'Đổi tên',
      )
      expect(updated.code).toBe('KHAO_SAT')
      expect(updated.name).toBe('Mới')
    })

    it('ngưng sử dụng phải có lý do và được ghi nhật ký', async () => {
      const created = await createMissionType('Admin', missionType)
      await expect(setMissionTypeActive('Admin', created.id, false, ' ')).rejects.toThrow(/lý do/)
      await setMissionTypeActive('Admin', created.id, false, 'Tạm dừng dịch vụ')
      const [latest] = await allEvents()
      expect(latest).toMatchObject({ actionCode: 'DEACTIVATE', entityKey: 'KHAO_SAT', reason: 'Tạm dừng dịch vụ' })
      expect(auditChanges(latest)).toEqual([{ key: 'active', before: true, after: false }])
    })
  })

  describe('thiết lập vận hành', () => {
    it('từ chối giá trị không hợp lệ', () => {
      expect(operatingConfigProblem(config)).toBeNull()
      expect(operatingConfigProblem({ ...config, weatherTtlMinutes: 0 })).toMatch(/lớn hơn 0/)
      expect(operatingConfigProblem({ ...config, energyReservePercent: 120 })).toMatch(/100%/)
      expect(operatingConfigProblem({ ...config, sohMaxAgeDays: 1.5 })).toMatch(/số nguyên/)
    })

    it('bản mới là nháp; kích hoạt thì bản đang chạy bị thay thế', async () => {
      const first = await createConfigVersion('Admin', config, 'Lần đầu')
      await activateConfigVersion('Admin', first.id)
      const second = await createConfigVersion('Admin', { ...config, weatherTtlMinutes: 45 }, 'Rút ngắn TTL')
      expect(second.versionNo).toBe(2)
      expect(second.activatedAt).toBeUndefined()
      await activateConfigVersion('Admin', second.id)
      const versions = await listConfigVersions()
      expect(versions.filter((version) => version.activatedAt && !version.retiredAt).map((v) => v.versionNo)).toEqual([
        2,
      ])
      await expect(activateConfigVersion('Admin', first.id)).rejects.toThrow(/đã được kích hoạt/)
    })
  })

  describe('model', () => {
    it('chỉ kích hoạt được sau khi Expert rà soát, và thay bản cũ cùng phạm vi', async () => {
      const type = await createMissionType('Admin', missionType)
      const model = await createModelVersion('Admin', {
        modelCode: 'FEASIBILITY',
        versionNo: '1',
        integrationKey: 'feasibility-v1',
        description: '',
      })
      await expect(
        createModelVersion('Admin', { modelCode: 'FEASIBILITY', versionNo: '1', integrationKey: 'x', description: '' }),
      ).rejects.toThrow(/đã có/)
      const input = {
        modelVersionId: model.id,
        missionTypeId: type.id,
        uavProfileName: '',
        usageRole: 'FEASIBILITY_SCORE' as const,
        features: ['wind_speed', ' ', 'wind_speed'],
      }
      const first = await createDeployment('Admin', input)
      expect(first.features).toEqual(['wind_speed'])
      await expect(activateDeployment('Admin', first.id)).rejects.toThrow(/rà soát/)
      await simulateExpertReview(first.id)
      await activateDeployment('Admin', first.id)

      const second = await createDeployment('Admin', input)
      await simulateExpertReview(second.id)
      await activateDeployment('Admin', second.id)
      const { deployments } = await listModels()
      expect(deployments.map(deploymentStatus)).toEqual(['RETIRED', 'ACTIVE'])
    })

    it('không cấu hình cho loại nhiệm vụ đang ngưng', async () => {
      const type = await createMissionType('Admin', missionType)
      await setMissionTypeActive('Admin', type.id, false, 'Ngưng')
      const model = await createModelVersion('Admin', {
        modelCode: 'M',
        versionNo: '1',
        integrationKey: 'm',
        description: '',
      }).catch(() => null)
      expect(model).toBeNull()
      const valid = await createModelVersion('Admin', {
        modelCode: 'MODEL_A',
        versionNo: '1',
        integrationKey: 'm',
        description: '',
      })
      await expect(
        createDeployment('Admin', {
          modelVersionId: valid.id,
          missionTypeId: type.id,
          uavProfileName: '',
          usageRole: 'GO_NO_GO',
          features: ['wind_speed'],
        }),
      ).rejects.toThrow(/ngưng/)
    })
  })

  it('lọc nhật ký theo đối tượng và từ khoá', async () => {
    await createMissionType('Admin', missionType)
    await createConfigVersion('Admin', config, 'Lần đầu')
    const byType = await listAuditEvents({
      search: '',
      entityType: 'OPERATING_CONFIG',
      actionCode: '',
      from: '',
      to: '',
    })
    expect(byType.map((event) => event.entityKey)).toEqual(['v1'])
    const bySearch = await listAuditEvents({ search: 'khao', entityType: '', actionCode: '', from: '', to: '' })
    expect(bySearch.map((event) => event.entityType)).toEqual(['MISSION_TYPE'])
  })
})
