import { ticketAction, ticketComment, type TicketCommand } from '@/features/requests/ticketClient'
import * as rules from './expertTickets'

export const returnToManager = (code: string, opinion: string): TicketCommand<void> => ({
  demo: (draft, actor) => rules.returnToManager(draft, actor, code, opinion),
  send: (client) => ticketAction(client, code, 'RETURN_TO_MANAGER', { content: opinion.trim() }),
})

export const noteAsExpert = (code: string, text: string): TicketCommand<void> => ({
  demo: (draft, actor) => rules.noteAsExpert(draft, actor, code, text),
  send: (client) => ticketComment(client, code, text, true),
})
