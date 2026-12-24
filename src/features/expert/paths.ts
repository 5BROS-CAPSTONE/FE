const root = '/staff'

export const expertPaths = {
  tickets: `${root}/nhiem-vu`,
  ticket: (code: string) => `${root}/nhiem-vu/${code}`,
  rules: `${root}/luat-an-toan`,
  /** Chi tiết, sửa và chạy thử là hộp thoại mở trên danh sách. */
  rule: (code: string) => `${root}/luat-an-toan?xem=${code}`,
  /** `proposal` là mã trường hợp rà soát đã đề xuất sửa. */
  editRule: (code: string, proposal?: string) =>
    `${root}/luat-an-toan?sua=${code}${proposal ? `&deXuat=${proposal}` : ''}`,
  thresholds: `${root}/bo-nguong`,
  threshold: (code: string, proposal?: string) =>
    `${root}/bo-nguong?sua=${code}${proposal ? `&deXuat=${proposal}` : ''}`,
  actions: `${root}/bay-co-dieu-kien`,
}
