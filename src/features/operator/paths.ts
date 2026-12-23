export const operatorPaths = {
  flights: '/staff/chuyen-bay',
  flight: (code: string, number: number) => `/staff/chuyen-bay/${code}/${number}`,
}
