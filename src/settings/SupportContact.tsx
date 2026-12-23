import { usePublicSettings } from './publicSettings'

/** Số điện thoại và email liên hệ của đơn vị; không hiện gì khi Admin chưa nhập. */
export default function SupportContact({ className }: { className?: string }) {
  const { contactPhone, contactEmail } = usePublicSettings().settings
  if (!contactPhone && !contactEmail) return null
  return (
    <p className={className}>
      Liên hệ:{' '}
      {contactPhone && (
        <a className="font-semibold underline" href={`tel:${contactPhone.replace(/[^+\d]/g, '')}`}>
          {contactPhone}
        </a>
      )}
      {contactPhone && contactEmail && ' · '}
      {contactEmail && (
        <a className="break-all font-semibold underline" href={`mailto:${contactEmail}`}>
          {contactEmail}
        </a>
      )}
    </p>
  )
}
