import { beforeEach, describe, expect, it } from 'vitest'
import {
  activeConfig,
  activateDeployment,
  auditChanges,
  createDeployment,
  createMissionType,
  createModelVersion,
  deploymentStatus,
  listAuditEvents,
  listConfigVersions,
  listModels,
  missionTypeProblem,
  resetPreviewStore,
  setMissionTypeActive,
  simulateExpertReview,
  updateMissionType,
  type MissionTypeInput,
  saveConfigVersion,
  type OperatingConfig,
} from './adminPreview'

const missionType: MissionTypeInput = {
  code: 'KHAO_SAT',
  name: 'Khảo sát',
  description: '',
  requiredFields: ['cropType'],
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
    it('kiểm tra mã, chế độ xuất phát và thông số bay', () => {
      expect(missionTypeProblem(missionType)).toBeNull()
      expect(missionTypeProblem({ ...missionType, code: 'khao sat' })).toMatch(/IN HOA/)
      expect(missionTypeProblem({ ...missionType, departureModes: [] })).toMatch(/ít nhất một/)
      expect(missionTypeProblem({ ...missionType, defaultDepartureMode: 'FROM_STATION' })).toMatch(/mặc định/)
      expect(missionTypeProblem({ ...missionType, requiredFields: [] })).toBeNull()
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

  it('thiết lập vận hành: bản mới có hiệu lực ngay, bản cũ giữ nguyên số', async () => {
    await saveConfigVersion('Expert', config, 'Lần đầu')
    await saveConfigVersion('Expert', { ...config, weatherTtlMinutes: 45 }, 'Rút ngắn')
    const versions = await listConfigVersions()
    expect(versions.map((version) => [version.versionNo, version.values.weatherTtlMinutes])).toEqual([
      [2, 45],
      [1, config.weatherTtlMinutes],
    ])
    expect(activeConfig(versions)?.versionNo).toBe(2)
    await expect(saveConfigVersion('Expert', config, ' ')).rejects.toThrow(/lý do/)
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
    await saveConfigVersion('Expert', config, 'Lần đầu')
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
