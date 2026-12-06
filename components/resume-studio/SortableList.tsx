"use client"

import type { ReactNode } from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { GripVertical } from "lucide-react"

import { Button } from "@/components/ui/button"

type Props = {
  ids: string[]
  onMove: (from: number, to: number) => void
  /** `handle` is the drag grip. Reordering also works with the buttons the row draws itself. */
  renderRow: (id: string, index: number, handle: ReactNode) => ReactNode
}

function Row({ id, index, renderRow }: { id: string; index: number; renderRow: Props["renderRow"] }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition,
  }
  const handle = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      ref={setActivatorNodeRef}
      aria-label="Drag to reorder"
      className="cursor-grab touch-none"
      {...attributes}
      {...listeners}
    >
      <GripVertical aria-hidden />
    </Button>
  )
  return (
    <div ref={setNodeRef} style={style} data-dragging={isDragging || undefined} className="data-[dragging]:opacity-70">
      {renderRow(id, index, handle)}
    </div>
  )
}

/** A vertical list that can be reordered by dragging or with the keyboard. */
export function SortableList({ ids, onMove, renderRow }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from >= 0 && to >= 0) onMove(from, to)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {ids.map((id, index) => (
          <Row key={id} id={id} index={index} renderRow={renderRow} />
        ))}
      </SortableContext>
    </DndContext>
  )
}
