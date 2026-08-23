import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { cn } from '#/lib/cn'
import { STATUS_META, STATUS_ORDER } from '#/lib/constants'
import { TaskCard } from './TaskCard'
import type { Task, TaskStatus } from '#/types/api'

interface KanbanBoardProps {
  tasks: Array<Task>
  onStatusChange: (id: number, status: TaskStatus) => void
}

function DraggableCard({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    data: { status: task.status },
  })

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        'cursor-grab touch-none active:cursor-grabbing',
        isDragging && 'opacity-40',
      )}
    >
      <TaskCard task={task} showStatus={false} asStatic />
    </div>
  )
}

function Column({
  status,
  tasks,
  isDraggingOverAny,
}: {
  status: TaskStatus
  tasks: Array<Task>
  isDraggingOverAny: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const meta = STATUS_META[status]

  return (
    <div className="flex min-w-64 flex-1 flex-col">
      <div className="mb-3 flex items-center gap-2 px-1">
        <span
          className={cn('h-2 w-2 rounded-full', meta.accentClassName)}
          aria-hidden
        />
        <h2 className="text-sm font-semibold text-content">{meta.label}</h2>
        <span className="rounded-full bg-surface-hover px-1.5 py-0.5 text-[11px] font-medium text-content-muted tabular-nums">
          {tasks.length}
        </span>
      </div>

      <div
        ref={setNodeRef}
        className={cn(
          'scrollbar-thin flex min-h-40 flex-1 flex-col gap-2.5 rounded-card bg-surface-sunken p-2.5 ring-1 transition-colors',
          isOver ? 'bg-brand-subtle ring-2 ring-brand' : 'ring-border',
          // Make every column read as a target while a drag is in flight.
          isDraggingOverAny && !isOver && 'ring-dashed ring-border-strong',
        )}
      >
        {tasks.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-content-subtle">
            {isDraggingOverAny ? 'Drop here' : 'Nothing here'}
          </p>
        ) : (
          tasks.map((task) => <DraggableCard key={task.id} task={task} />)
        )}
      </div>
    </div>
  )
}

/**
 * Four status columns with drag-and-drop between them. The drop fires a status
 * mutation that updates the cache optimistically, so the card lands instantly.
 */
export function KanbanBoard({ tasks, onStatusChange }: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)

  const sensors = useSensors(
    // A small distance threshold so a click still reads as a click, not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )

  const grouped = useMemo(() => {
    const buckets: Record<TaskStatus, Array<Task>> = {
      pending: [],
      in_progress: [],
      blocked: [],
      completed: [],
    }
    for (const task of tasks) buckets[task.status].push(task)
    return buckets
  }, [tasks])

  function onDragStart(event: DragStartEvent) {
    setActiveTask(tasks.find((task) => task.id === event.active.id) ?? null)
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveTask(null)
    if (!over) return

    const nextStatus = over.id as TaskStatus
    const currentStatus = active.data.current?.status as TaskStatus | undefined
    if (nextStatus === currentStatus) return

    onStatusChange(Number(active.id), nextStatus)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <div className="scrollbar-thin flex gap-4 overflow-x-auto pb-4">
        {STATUS_ORDER.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={grouped[status]}
            isDraggingOverAny={Boolean(activeTask)}
          />
        ))}
      </div>

      {/* Follows the cursor while dragging. */}
      <DragOverlay dropAnimation={null}>
        {activeTask && (
          <div className="w-72 rotate-2 opacity-95">
            <TaskCard task={activeTask} showStatus={false} asStatic />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
