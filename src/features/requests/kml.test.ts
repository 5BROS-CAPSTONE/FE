import { describe, expect, it } from 'vitest'
import { parseKml, parsePoints } from './kml'

const kml = (coordinates: string) =>
  `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${coordinates}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`

describe('parseKml', () => {
  it('đọc ranh giới và bỏ đỉnh khép vùng bị lặp', () => {
    expect(
      parseKml(kml('106.95,10.79,0 106.953,10.79,0\n106.953,10.792,0 106.95,10.792,0 106.95,10.79,0'))[0].polygon,
    ).toEqual([
      [106.95, 10.79],
      [106.953, 10.79],
      [106.953, 10.792],
      [106.95, 10.792],
    ])
  })

  it('báo lỗi dễ hiểu khi file hỏng, thiếu vùng, sai tọa độ hoặc tự cắt', () => {
    expect(() => parseKml('không phải xml')).toThrow('định dạng KML')
    expect(() => parseKml('<kml xmlns="http://www.opengis.net/kml/2.2"/>')).toThrow('không có vùng')
    expect(() => parseKml(kml('abc,1 2,3 4,5'))).toThrow('Tọa độ')
    expect(() => parseKml(kml('106.95,10.79 106.953,10.792 106.953,10.79 106.95,10.792'))).toThrow('tự cắt')
  })

  it('file nhiều vùng thì liệt kê hết, vùng lỗi được đánh dấu riêng', () => {
    const area = (name: string, coordinates: string) =>
      `<Placemark><name>${name}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${coordinates}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`
    const areas = parseKml(
      `<kml xmlns="http://www.opengis.net/kml/2.2"><Document>${area('Lô A', '106.95,10.79 106.953,10.79 106.953,10.792')}${area('Lô B', '106.95,10.79 106.953,10.792 106.953,10.79 106.95,10.792')}</Document></kml>`,
    )
    expect(areas.map((item) => [item.name, !!item.problem])).toEqual([
      ['Lô A', false],
      ['Lô B', true],
    ])
  })
})

it('file quá 100 vùng thì không nhận', () => {
  const area =
    '<Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>106.95,10.79 106.953,10.79 106.953,10.792</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>'
  const file = (count: number) => `<kml xmlns="http://www.opengis.net/kml/2.2">${area.repeat(count)}</kml>`
  expect(parseKml(file(100))).toHaveLength(100)
  expect(() => parseKml(file(101))).toThrow('100')
})

describe('parsePoints', () => {
  it('đọc tọa độ dán vào và chỉ ra dòng sai', () => {
    expect(parsePoints('106.95, 10.79\n106.953 10.79\n\n106.953;10.792')).toHaveLength(3)
    expect(() => parsePoints('106.95, 10.79\nabc')).toThrow('Dòng 2')
    expect(() => parsePoints('106.95, 10.79')).toThrow('ít nhất 3 đỉnh')
  })
})
