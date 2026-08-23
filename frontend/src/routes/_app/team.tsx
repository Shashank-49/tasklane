import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CloudDownload,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { z } from 'zod'
import { PageHeader } from '#/components/layout/PageHeader'
import { ImportUsersModal } from '#/components/team/ImportUsersModal'
import { UserForm } from '#/components/team/UserForm'
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dropdown,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  Modal,
  Pagination,
  Select,
  Table,
} from '#/components/ui'
import type { Column } from '#/components/ui'
import { useUserMutations, useUsers } from '#/hooks/useUsers'
import { useAuth } from '#/hooks/useAuth'
import { useConfirm } from '#/hooks/useConfirm'
import { useDebounce } from '#/hooks/useDebounce'
import { ROLE_META, ROLE_OPTIONS } from '#/lib/constants'
import { formatDate } from '#/lib/format'
import type { User } from '#/types/api'

const searchSchema = z.object({
  search: z.string().optional(),
  role: z.enum(['admin', 'manager', 'member']).optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
})

export const Route = createFileRoute('/_app/team')({
  validateSearch: searchSchema,
  component: TeamPage,
})

function TeamPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { user: currentUser, can } = useAuth()

  const [searchText, setSearchText] = useState(search.search ?? '')
  const debouncedSearch = useDebounce(searchText, 300)

  const [isCreateOpen, setCreateOpen] = useState(false)
  const [isImportOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const confirmDelete = useConfirm<User>()

  const query = { ...search, search: debouncedSearch.trim() || undefined }
  const { data, isLoading, isError, error, refetch } = useUsers(query)
  const { createUser, updateUser, deleteUser } = useUserMutations()

  const updateSearch = (patch: Record<string, unknown>) => {
    void navigate({
      search: (previous) => ({ ...previous, ...patch }),
      replace: true,
    })
  }

  const canManage = can('manage:users')

  const columns: Array<Column<User>> = [
    {
      key: 'name',
      header: 'Name',
      render: (user) => (
        <div className="flex items-center gap-3">
          <Avatar name={user.name} src={user.avatar_url} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-content">
              {user.name}
              {user.id === currentUser?.id && (
                <span className="ml-1.5 text-xs font-normal text-content-subtle">
                  (you)
                </span>
              )}
            </p>
            <p className="truncate text-xs text-content-subtle">{user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'job_title',
      header: 'Job title',
      hideBelow: 'md',
      render: (user) => (
        <span className="text-sm text-content-muted">
          {user.job_title ?? '—'}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (user) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${ROLE_META[user.role].className}`}
        >
          {ROLE_META[user.role].label}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      hideBelow: 'lg',
      render: (user) => (
        <Badge tone={user.is_active ? 'success' : 'neutral'} size="sm">
          {user.is_active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: 'Joined',
      hideBelow: 'lg',
      render: (user) => (
        <span className="text-sm whitespace-nowrap text-content-muted">
          {formatDate(user.created_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (user) =>
        canManage ? (
          <Dropdown
            trigger={
              <IconButton label={`Actions for ${user.name}`} size="sm">
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
            }
            items={[
              {
                label: 'Edit',
                icon: <Pencil className="h-4 w-4" />,
                onSelect: () => setEditing(user),
              },
              ...(can('delete:users') && user.id !== currentUser?.id
                ? [
                    {
                      label: 'Remove',
                      icon: <Trash2 className="h-4 w-4" />,
                      tone: 'danger' as const,
                      onSelect: () => confirmDelete.ask(user),
                    },
                  ]
                : []),
            ]}
          />
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader
        title="Team"
        description={data ? `${data.meta.total} members` : 'Loading…'}
        action={
          canManage && (
            <>
              <Button
                variant="secondary"
                onClick={() => setImportOpen(true)}
                leftIcon={<CloudDownload className="h-4 w-4" />}
              >
                Import
              </Button>
              <Button
                onClick={() => setCreateOpen(true)}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add member
              </Button>
            </>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <Input
            containerClassName="sm:max-w-xs sm:flex-1"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value)
              updateSearch({ page: 1 })
            }}
            placeholder="Search by name or email…"
            aria-label="Search team members"
            leftIcon={<Search className="h-4 w-4" />}
          />
          <Select
            containerClassName="sm:w-40 sm:shrink-0"
            value={search.role ?? ''}
            onChange={(event) =>
              updateSearch({ role: event.target.value || undefined, page: 1 })
            }
            placeholder="All roles"
            options={ROLE_OPTIONS}
            aria-label="Filter by role"
          />
        </div>

        {isError ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : (
          <>
            <Table
              columns={columns}
              rows={data?.items ?? []}
              rowKey={(user) => user.id}
              isLoading={isLoading}
              emptyState={
                <EmptyState
                  icon={Users}
                  title="No team members found"
                  description={
                    search.search || search.role
                      ? 'Try a different search or role filter.'
                      : 'Add your first team member to start assigning work.'
                  }
                  action={
                    canManage && !search.search && !search.role ? (
                      <Button onClick={() => setCreateOpen(true)}>
                        Add member
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
            {data && data.meta.total > 0 && (
              <Pagination
                meta={data.meta}
                onPageChange={(page) => updateSearch({ page })}
                onLimitChange={(limit) => updateSearch({ limit, page: 1 })}
              />
            )}
          </>
        )}
      </Card>

      <Modal
        open={isCreateOpen}
        onClose={() => setCreateOpen(false)}
        title="Add team member"
        size="lg"
      >
        <UserForm
          onCancel={() => setCreateOpen(false)}
          isSubmitting={createUser.isPending}
          error={createUser.error}
          onSubmit={(payload) =>
            createUser.mutate(payload, {
              onSuccess: () => setCreateOpen(false),
            })
          }
        />
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.name ?? 'member'}`}
        size="lg"
      >
        {editing && (
          <UserForm
            user={editing}
            onCancel={() => setEditing(null)}
            isSubmitting={updateUser.isPending}
            error={updateUser.error}
            onSubmit={(payload) =>
              updateUser.mutate(
                { id: editing.id, payload },
                { onSuccess: () => setEditing(null) },
              )
            }
          />
        )}
      </Modal>

      <ImportUsersModal
        open={isImportOpen}
        onClose={() => setImportOpen(false)}
      />

      <ConfirmDialog
        open={confirmDelete.open}
        onCancel={confirmDelete.close}
        onConfirm={() => {
          if (confirmDelete.payload) {
            deleteUser.mutate(confirmDelete.payload.id, {
              onSuccess: confirmDelete.close,
            })
          }
        }}
        title="Remove this team member?"
        message={`${confirmDelete.payload?.name ?? 'This person'} will lose access immediately. Their tasks stay, but become unassigned.`}
        confirmLabel="Remove"
        isLoading={deleteUser.isPending}
      />
    </>
  )
}
