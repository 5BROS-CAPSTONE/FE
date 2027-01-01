type Tone = 'green' | 'amber' | 'blue' | 'red'

/** Chú thích màu của biểu đồ. */
const ChartLegend = ({ items }: { items: readonly { tone: Tone; label: string }[] }) => (
  <ul className="stock-legend" aria-hidden="true">
    {items.map(({ tone, label }) => (
      <li key={label}>
        <i data-tone={tone} />
        {label}
      </li>
    ))}
  </ul>
)

export default ChartLegend
