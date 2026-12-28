import { describe, expect, it } from 'vitest'
import { missionTypeOption } from './missionTypes'

const option = (code: string, requiredFields: string[]) =>
  missionTypeOption({ id: 'm1', code, name: 'Tên Admin đặt', description: null, requiredFields })

describe('loại nhiệm vụ Admin khai báo', () => {
  it('tưới cây có sẵn ô lượng nước, nhận ra qua mã hoặc ô bắt buộc', () => {
    expect(option('TUOI_CAY', ['cropType', 'purpose', 'waterVolumeL'])).toMatchObject({
      kind: 'IRRIGATE',
      extraKeys: [],
    })
    expect(option('CHAM_CAY', ['waterVolumeL']).kind).toBe('IRRIGATE')
    expect(option('PHUN_BAO_VE_THUC_VAT', ['sprayVolumeL']).kind).toBe('SPRAY')
  })

  it('ô ngoài phần có sẵn thì hiện thêm, kể cả khối lượng phân', () => {
    expect(option('KHAO_SAT', ['purpose', 'fertilizerMassKg'])).toMatchObject({
      kind: 'SURVEY',
      extraKeys: ['fertilizerMassKg'],
    })
  })
})
