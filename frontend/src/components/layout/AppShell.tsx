import { useState } from 'react'
import { useSidebar } from '#/hooks/useSidebar'
import { MobileSidebar, Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import type { ReactNode } from 'react'

/** Sidebar + topbar frame shared by every authenticated page. */
export function AppShell({ children }: { children: ReactNode }) {
  const [navOpen, setNavOpen] = useState(false)
  const { isCollapsed, toggleCollapsed } = useSidebar()

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar isCollapsed={isCollapsed} />
      <MobileSidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onOpenNav={() => setNavOpen(true)}
          onToggleSidebar={toggleCollapsed}
          isSidebarCollapsed={isCollapsed}
        />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
