import { answerProposal, openProposals } from '@/features/manager/reports'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf, type Actor } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { useFleet } from '@/store/fleetContext'

/** Chính sách nhìn cùng đội drone, để biết chuyến bay nào nằm trong phạm vi. */
export function usePolicyWork() {
  const { data, run } = useRequests()
  const { drones, profiles } = useFleet()
  return {
    data,
    policy: data.policy,
    drones,
    profiles,
    activeProfiles: profiles.filter((profile) => profile.status === 'active'),
    /** Trả câu lỗi, hoặc null khi xong. */
    act: (action: (draft: RequestsData, actor: Actor) => void, success: string) => problemOf(run(action, success)),
  }
}

/** Sửa chính sách theo một đề xuất thì lưu xong coi như đã trả lời đề xuất đó. */
export function answerWith(proposal: string | null, note: string) {
  return (draft: RequestsData, actor: Actor) => {
    if (proposal && openProposals(draft).some((item) => item.code === proposal))
      answerProposal(draft, actor, proposal, true, note)
  }
}
