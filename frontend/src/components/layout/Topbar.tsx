import { LogOut, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Avatar, Dropdown, IconButton } from '#/components/ui'
import { ROLE_LABELS } from '#/lib/constants'
import { useAuth } from '#/hooks/useAuth'
import { ThemeToggle } from './ThemeToggle'

interface TopbarProps {
  onOpenNav: () => void
  onToggleSidebar: () => void
  isSidebarCollapsed: boolean
}

export function Topbar({
  onOpenNav,
  onToggleSidebar,
  isSidebarCollapsed,
}: TopbarProps) {
  const { user, logout } = useAuth()

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur-sm sm:px-6">
      {/* Mobile: opens the drawer. Desktop: collapses the sidebar to icons. */}
      <IconButton
        label="Open navigation"
        onClick={onOpenNav}
        className="lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </IconButton>
      <IconButton
        label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={onToggleSidebar}
        className="hidden lg:inline-flex"
      >
        {isSidebarCollapsed ? (
          <PanelLeftOpen className="h-4.5 w-4.5" />
        ) : (
          <PanelLeftClose className="h-4.5 w-4.5" />
        )}
      </IconButton>

      <div className="ml-auto flex items-center gap-1.5">
        <ThemeToggle />
        {user && (
          <Dropdown
            trigger={
              <button className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-surface-hover">
                <Avatar name={user.name} src={user.avatar_url} size="sm" />
                <span className="hidden text-left sm:block">
                  <span className="block text-sm leading-tight font-medium text-content">
                    {user.name}
                  </span>
                  <span className="block text-[11px] leading-tight text-content-subtle">
                    {ROLE_LABELS[user.role]}
                  </span>
                </span>
              </button>
            }
            items={[
              {
                label: 'Sign out',
                icon: <LogOut className="h-4 w-4" />,
                onSelect: logout,
                tone: 'danger',
              },
            ]}
          />
        )}
      </div>
    </header>
  )
}
