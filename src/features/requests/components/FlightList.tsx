import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { requestPaths } from '../paths'
import type { UpcomingFlight } from '../upcomingFlights'

export default function FlightList({ flights }: { flights: UpcomingFlight[] }) {
  return (
    <ul className="flight-list">
      {flights.map((flight) => {
        const [, month, day] = flight.date.split('-')
        return (
          <li key={flight.to ?? flight.code}>
            <Link to={flight.to ?? requestPaths.missionTicket(flight.code)}>
              <time dateTime={flight.date}>
                <strong>{day}</strong>
                Tháng {Number(month)}
              </time>
              <span className="min-w-0">
                <span className="flight-title">
                  <strong>{flight.title}</strong>
                  <Badge tone={flight.state.tone}>{flight.state.label}</Badge>
                </span>
                <small>{flight.fieldName}</small>
                <small>{flight.shift}</small>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
