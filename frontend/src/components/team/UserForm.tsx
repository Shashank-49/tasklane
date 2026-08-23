import { useState } from 'react'
import { Button, Input, Select } from '#/components/ui'
import { ROLE_OPTIONS } from '#/lib/constants'
import { ApiError } from '#/services/apiClient'
import type { UserPayload } from '#/services/users'
import type { User, UserRole } from '#/types/api'

interface UserFormProps {
  user?: User
  onSubmit: (payload: UserPayload) => void
  onCancel: () => void
  isSubmitting?: boolean
  error?: unknown
}

export function UserForm({
  user,
  onSubmit,
  onCancel,
  isSubmitting,
  error,
}: UserFormProps) {
  const apiError = error instanceof ApiError ? error : null
  const isEditing = Boolean(user)

  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [jobTitle, setJobTitle] = useState(user?.job_title ?? '')
  const [role, setRole] = useState<UserRole>(user?.role ?? 'member')
  const [password, setPassword] = useState('')

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const payload: UserPayload = {
      name: name.trim(),
      email: email.trim(),
      role,
      job_title: jobTitle.trim() || null,
    }
    // On edit, only send a password when one was actually typed.
    if (password) payload.password = password
    onSubmit(payload)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Input
        label="Full name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        autoFocus
        error={apiError?.fieldError('name')}
      />
      <Input
        label="Email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        error={apiError?.fieldError('email')}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Job title"
          value={jobTitle}
          onChange={(event) => setJobTitle(event.target.value)}
          placeholder="e.g. Frontend Engineer"
        />
        <Select
          label="Role"
          value={role}
          onChange={(event) => setRole(event.target.value as UserRole)}
          options={ROLE_OPTIONS}
          hint="Admins manage everything; managers manage the team."
        />
      </div>
      <Input
        label={isEditing ? 'New password' : 'Password'}
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required={!isEditing}
        autoComplete="new-password"
        hint={
          isEditing
            ? 'Leave blank to keep the current password.'
            : 'At least 8 characters.'
        }
        error={apiError?.fieldError('password')}
      />

      {apiError && apiError.fieldErrors.length === 0 && (
        <div
          role="alert"
          className="rounded-lg bg-danger-subtle px-3 py-2.5 text-sm text-danger-content ring-1 ring-inset ring-danger-border"
        >
          {apiError.message}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEditing ? 'Save changes' : 'Add member'}
        </Button>
      </div>
    </form>
  )
}
