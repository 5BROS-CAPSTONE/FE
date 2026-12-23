import { Facts } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import { capabilityLabels } from '@/features/fleet/labels'
import type { ProfileSpecs } from '@/types'
import { numericFields, specGroups, specText } from '../profileFields'

/** Thông số một phiên bản; có `current` thì chỉ rõ mục nào khác bản hiện hành. */
export default function SpecFacts({ specs, current }: { specs: ProfileSpecs; current?: ProfileSpecs }) {
  const names = (value: ProfileSpecs) => value.capabilities.map((item) => capabilityLabels[item]).join(', ')
  const compare = (text: string, now: string | undefined) =>
    now !== undefined && now !== text ? (
      <>
        {text}
        <small className="block text-body-sm font-normal text-on-warning-container">Hiện hành: {now}</small>
      </>
    ) : (
      text
    )
  return (
    <div className="space-y-6">
      {specGroups.map((group) => (
        <section key={group.title}>
          <h3 className="mb-3 font-semibold">{group.title}</h3>
          <Facts
            columns={3}
            items={group.keys.map((key) => [
              numericFields[key].label,
              compare(specText(specs, key), current && specText(current, key)),
            ])}
          />
        </section>
      ))}
      <section>
        <h3 className="mb-3 font-semibold">Khả năng và nguồn thông số</h3>
        <Facts
          columns={3}
          items={[
            ['Làm được', compare(names(specs), current && names(current))],
            [
              'Nguồn thông số',
              specs.sourceUrl && (
                <a href={specs.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                  {specs.sourceUrl}
                </a>
              ),
            ],
            ['Ngày xem nguồn', specs.sourceDate && formatDay(specs.sourceDate)],
          ]}
        />
      </section>
    </div>
  )
}
