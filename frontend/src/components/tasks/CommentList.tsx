import { useState } from 'react'
import { MessageSquare, Trash2 } from 'lucide-react'
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  SkeletonText,
  Textarea,
  useToast,
} from '#/components/ui'
import { formatRelative } from '#/lib/format'
import { useAuth } from '#/hooks/useAuth'
import { useConfirm } from '#/hooks/useConfirm'
import type { Comment } from '#/types/api'

interface CommentListProps {
  comments: Array<Comment>
  isLoading?: boolean
  onAdd: (comment: string) => void
  onDelete: (id: number) => void
  isPosting?: boolean
  isDeleting?: boolean
}

export function CommentList({
  comments,
  isLoading,
  onAdd,
  onDelete,
  isPosting,
  isDeleting,
}: CommentListProps) {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm<number>()
  const [draft, setDraft] = useState('')

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) {
      toast.error('Write something first')
      return
    }
    onAdd(text)
    setDraft('')
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="space-y-2">
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a note or comment…"
          rows={3}
          aria-label="New comment"
          maxLength={5000}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            isLoading={isPosting}
            disabled={!draft.trim()}
          >
            Post comment
          </Button>
        </div>
      </form>

      {isLoading ? (
        <SkeletonText lines={4} />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Start the conversation — notes here are visible to the whole team."
        />
      ) : (
        <ul className="space-y-4">
          {comments.map((comment) => {
            const canDelete =
              user?.id === comment.user?.id || user?.role === 'admin'
            return (
              <li key={comment.id} className="flex gap-3">
                <Avatar
                  name={comment.user?.name ?? 'Unknown'}
                  src={comment.user?.avatar_url}
                  size="sm"
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-content">
                      {comment.user?.name ?? 'Unknown user'}
                    </span>
                    <span className="text-xs text-content-subtle">
                      {formatRelative(comment.created_at)}
                    </span>
                    {canDelete && (
                      <IconButton
                        label="Delete comment"
                        size="sm"
                        className="ml-auto"
                        onClick={() => confirm.ask(comment.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-content-muted">
                    {comment.comment}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirm.open}
        onCancel={confirm.close}
        onConfirm={() => {
          if (confirm.payload !== null) onDelete(confirm.payload)
          confirm.close()
        }}
        title="Delete this comment?"
        message="This cannot be undone."
        confirmLabel="Delete"
        isLoading={isDeleting}
      />
    </div>
  )
}
