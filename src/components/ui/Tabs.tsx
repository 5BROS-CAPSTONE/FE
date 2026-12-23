interface TabsProps<T extends string> {
  label: string
  tabs: { value: T; label: string; count?: number }[]
  value: T
  onChange: (value: T) => void
}

export default function Tabs<T extends string>({ label, tabs, value, onChange }: TabsProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="ui-tabs">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-2 text-xs opacity-70">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}
