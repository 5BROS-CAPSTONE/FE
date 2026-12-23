import { termRows } from '../termRows'
import type { FieldRecord, MissionTerms } from '../types'
import { Facts } from './TicketParts'

export default function MissionTermsFacts({ terms, fields }: { terms: MissionTerms; fields: FieldRecord[] }) {
  return <Facts items={termRows(terms, fields)} />
}
