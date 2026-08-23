/** Types mirroring the FastAPI schemas. */

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'blocked'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type UserRole = 'admin' | 'manager' | 'member'
export type ActivityAction =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'assigned'
  | 'commented'
  | 'deleted'

export interface UserSummary {
  id: number
  name: string
  email: string
  avatar_url: string | null
  role: UserRole
}

export interface User extends UserSummary {
  job_title: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Task {
  id: number
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  assignee: UserSummary | null
  creator: UserSummary | null
  comment_count: number
}

export interface Comment {
  id: number
  task_id: number
  comment: string
  created_at: string
  updated_at: string
  user: UserSummary | null
}

export interface Activity {
  id: number
  task_id: number
  action: ActivityAction
  field: string | null
  old_value: string | null
  new_value: string | null
  created_at: string
  user: UserSummary | null
  task_title?: string | null
}

export interface PageMeta {
  page: number
  limit: number
  total: number
  total_pages: number
  has_next: boolean
  has_prev: boolean
}

export interface Page<T> {
  items: Array<T>
  meta: PageMeta
}

export interface StatusCounts {
  pending: number
  in_progress: number
  completed: number
  blocked: number
}

export interface PriorityCounts {
  low: number
  medium: number
  high: number
  urgent: number
}

export interface Dashboard {
  total_tasks: number
  by_status: StatusCounts
  by_priority: PriorityCounts
  overdue: number
  due_today: number
  due_this_week: number
  unassigned: number
  completed_this_week: number
  completion_rate: number
  total_users: number
  my_work: {
    total: number
    overdue: number
    due_today: number
    by_status: StatusCounts
  }
  recent_tasks: Array<Task>
  recent_activity: Array<Activity>
}

export interface AuthResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: User
}

export interface ExternalUser {
  external_id: string
  name: string
  email: string
  avatar_url: string | null
  location: string | null
  phone: string | null
  job_title: string | null
}

export interface ExternalUsersResponse {
  items: Array<ExternalUser>
  source: string
  cached: boolean
  fetched_at: string
}

export interface FieldError {
  field: string
  message: string
}

/** Query parameters accepted by GET /tasks. */
export interface TaskQuery {
  search?: string
  status?: Array<TaskStatus>
  priority?: Array<TaskPriority>
  assignee?: string
  overdue?: boolean
  sort_by?:
    'created_at' | 'updated_at' | 'due_date' | 'priority' | 'title' | 'status'
  sort_order?: 'asc' | 'desc'
  page?: number
  limit?: number
}
