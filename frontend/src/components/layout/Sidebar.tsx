import { Link } from '@tanstack/react-router'
import { KanbanSquare, LayoutDashboard, ListTodo, Users, X } from 'lucide-react'
import { cn } from '#/lib/cn'
import { IconButton } from '#/components/ui'
import type { LucideIcon } from 'lucide-react'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

const NAV_ITEMS: Array<NavItem> = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/board', label: 'Board', icon: KanbanSquare },
  { to: '/team', label: 'Team', icon: Users },
]

interface NavLinksProps {
  onNavigate?: () => void
  isCollapsed?: boolean
}

function NavLinks({ onNavigate, isCollapsed }: NavLinksProps) {
  return (
    <nav className={cn('flex flex-col gap-0.5', isCollapsed ? 'px-2' : 'px-3')}>
      {NAV_ITEMS.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          // `exact` on the dashboard so it isn't active for every child route.
          activeOptions={{ exact: item.to === '/' }}
          // Collapsed links are icon-only, so they need their own accessible
          // name plus a native tooltip on hover.
          title={isCollapsed ? item.label : undefined}
          aria-label={isCollapsed ? item.label : undefined}
          className={cn(
            'group flex items-center rounded-lg py-2 text-sm font-medium text-content-muted transition-colors hover:bg-surface-hover hover:text-content',
            isCollapsed ? 'justify-center px-2' : 'gap-3 px-3',
          )}
          activeProps={{
            className:
              'bg-brand-subtle text-brand-content hover:bg-brand-subtle',
          }}
        >
          <item.icon className="h-4.5 w-4.5 shrink-0" aria-hidden />
          {!isCollapsed && item.label}
        </Link>
      ))}
    </nav>
  )
}

function Brand({ isCollapsed }: { isCollapsed?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-center py-5',
        isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-6',
      )}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
        T
      </div>
      {!isCollapsed && (
        <div className="leading-tight">
          <p className="text-sm font-semibold text-content">Tasklane</p>
          <p className="text-[11px] text-content-subtle">Internal Tools</p>
        </div>
      )}
    </div>
  )
}

/**
 * Desktop sidebar. `sticky top-0 h-screen` keeps it pinned in the viewport
 * while the main column scrolls underneath it.
 */
export function Sidebar({ isCollapsed }: { isCollapsed: boolean }) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 ease-out lg:flex',
        isCollapsed ? 'w-16' : 'w-60',
      )}
    >
      <Brand isCollapsed={isCollapsed} />
      <NavLinks isCollapsed={isCollapsed} />
    </aside>
  )
}

interface MobileSidebarProps {
  open: boolean
  onClose: () => void
}

export function MobileSidebar({ open, onClose }: MobileSidebarProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="fixed inset-0 bg-black/40"
        onClick={onClose}
        aria-hidden
      />
      <aside className="relative flex h-full w-64 flex-col border-r border-border bg-surface shadow-overlay">
        <div className="flex items-center justify-between pr-3">
          <Brand />
          <IconButton label="Close navigation" onClick={onClose}>
            <X className="h-4.5 w-4.5" />
          </IconButton>
        </div>
        <NavLinks onNavigate={onClose} />
      </aside>
    </div>
  )
}
