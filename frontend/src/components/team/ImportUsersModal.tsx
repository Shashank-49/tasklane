import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Cloud, RefreshCw, UserPlus } from 'lucide-react'
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
  useToast,
} from '#/components/ui'
import { externalService } from '#/services/external'
import type { ImportPayload } from '#/services/external'
import { queryKeys } from '#/lib/queryKeys'
import type { ExternalUser } from '#/types/api'

const CANDIDATE_COUNT = 6

interface ImportUsersModalProps {
  open: boolean
  onClose: () => void
}

/**
 * The user-facing half of the external API integration: fetch candidate
 * profiles from the third-party directory (proxied, retried and normalised by
 * our backend) and turn one into a real, assignable Tasklane user.
 */
export function ImportUsersModal({ open, onClose }: ImportUsersModalProps) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [imported, setImported] = useState<Set<string>>(new Set())

  const candidates = useQuery({
    queryKey: queryKeys.external.users(CANDIDATE_COUNT),
    queryFn: () => externalService.listCandidates(CANDIDATE_COUNT),
    enabled: open,
    // These are throwaway suggestions; never reuse them across mounts.
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })

  const importUser = useMutation({
    mutationFn: (payload: ImportPayload) => externalService.import(payload),
    onSuccess: (result, payload) => {
      setImported((current) => new Set(current).add(payload.email))
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.all })
      toast.success(
        `${result.user.name} added to the team`,
        `Temporary password: ${result.generated_password}`,
      )
    },
    onError: (error: Error) =>
      toast.error('Could not import this person', error.message),
  })

  async function refresh() {
    setImported(new Set())
    await queryClient.fetchQuery({
      queryKey: queryKeys.external.users(CANDIDATE_COUNT),
      queryFn: () => externalService.listCandidates(CANDIDATE_COUNT, true),
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import from directory"
      description="Pull team members from the external staff directory."
      size="lg"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => void refresh()}
            isLoading={candidates.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Fetch new
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      {candidates.isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : candidates.isError ? (
        <ErrorState
          error={candidates.error}
          onRetry={() => void candidates.refetch()}
          title="The directory service is unavailable"
        />
      ) : candidates.data && candidates.data.items.length > 0 ? (
        <>
          <p className="mb-3 flex items-center gap-1.5 text-xs text-content-subtle">
            <Cloud className="h-3.5 w-3.5" aria-hidden />
            {candidates.data.items.length} profiles from{' '}
            <span className="font-medium text-content-muted">
              {candidates.data.source}
            </span>
            {candidates.data.cached && ' · served from cache'}
          </p>

          <ul className="space-y-2">
            {candidates.data.items.map((candidate) => (
              <CandidateRow
                key={candidate.external_id}
                candidate={candidate}
                isImported={imported.has(candidate.email)}
                isImporting={
                  importUser.isPending &&
                  importUser.variables.email === candidate.email
                }
                onImport={() =>
                  importUser.mutate({
                    name: candidate.name,
                    email: candidate.email,
                    avatar_url: candidate.avatar_url,
                    job_title: candidate.job_title,
                    role: 'member',
                  })
                }
              />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          icon={UserPlus}
          title="No profiles returned"
          description="The directory had nothing to offer. Try fetching again."
        />
      )}
    </Modal>
  )
}

function CandidateRow({
  candidate,
  isImported,
  isImporting,
  onImport,
}: {
  candidate: ExternalUser
  isImported: boolean
  isImporting: boolean
  onImport: () => void
}) {
  return (
    <li className="flex items-center gap-3 rounded-lg bg-surface-sunken p-3 ring-1 ring-border">
      <Avatar name={candidate.name} src={candidate.avatar_url} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-content">
          {candidate.name}
        </p>
        <p className="truncate text-xs text-content-muted">{candidate.email}</p>
        <p className="truncate text-[11px] text-content-subtle">
          {[candidate.job_title, candidate.location]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <Button
        size="sm"
        variant={isImported ? 'ghost' : 'secondary'}
        onClick={onImport}
        disabled={isImported}
        isLoading={isImporting}
        leftIcon={
          isImported ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <UserPlus className="h-3.5 w-3.5" />
          )
        }
      >
        {isImported ? 'Added' : 'Add'}
      </Button>
    </li>
  )
}
