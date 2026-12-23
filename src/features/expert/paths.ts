const root = '/staff'

export const expertPaths = {
  tickets: `${root}/nhiem-vu`,
  ticket: (code: string) => `${root}/nhiem-vu/${code}`,
  rules: `${root}/luat-an-toan`,
  newRule: `${root}/luat-an-toan/moi`,
  rule: (code: string) => `${root}/luat-an-toan/${code}`,
  /** `proposal` là mã trường hợp rà soát đã đề xuất sửa. */
  editRule: (code: string, proposal?: string) =>
    `${root}/luat-an-toan/${code}/sua${proposal ? `?deXuat=${proposal}` : ''}`,
  tryRule: (code: string) => `${root}/luat-an-toan/${code}/chay-thu`,
  thresholds: `${root}/bo-nguong`,
  newThreshold: `${root}/bo-nguong/moi`,
  threshold: (code: string, proposal?: string) => `${root}/bo-nguong/${code}${proposal ? `?deXuat=${proposal}` : ''}`,
  actions: `${root}/bay-co-dieu-kien`,
  action: (id: string) => `${root}/bay-co-dieu-kien?sua=${id}`,
}
