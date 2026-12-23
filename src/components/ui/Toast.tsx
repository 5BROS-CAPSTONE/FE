import Icon from '@/components/ui/Icon'

export default function Toast({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div
      role="status"
      className="ui-toast fixed bottom-20 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-space-sm rounded-lg bg-inverse-surface px-space-md py-space-sm font-label-lg text-label-lg text-inverse-on-surface shadow-xl"
    >
      <Icon name="check_circle" size={18} />
      {message}
    </div>
  )
}
