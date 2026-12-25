import {
  DragDropContext,
  Draggable,
  Droppable,
  type DroppableProps,
  type DropResult,
} from '@hello-pangea/dnd'
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { Token } from 'src/lib/totp/types'
import { TotpItem, type TotpItemProps } from './TotpItem'
import styles from './styles.module.css'

type ItemCallbacks = Pick<
  TotpItemProps,
  'onCopy' | 'onEdit' | 'onShowQr' | 'onShowTrades' | 'onNextCode' | 'onRemoveRequest'
>

export interface TotpListProps extends ItemCallbacks {
  tokens: Token[]
  /** Current time from useNow(). */
  now: number
  onMove: (from: number, to: number) => void
  /** Search results stay in their saved order and cannot be dragged. */
  reorder?: boolean
}

/**
 * Under React.StrictMode the list registers itself twice in the same frame, which
 * breaks dropping. Starting in "virtual" mode and switching after the first frame is
 * the workaround recommended by the library.
 */
function StrictModeDroppable({ children, ...props }: Omit<DroppableProps, 'mode'>): ReactElement {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEnabled(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <Droppable {...props} mode={enabled ? undefined : 'virtual'}>
      {children}
    </Droppable>
  )
}

/** The token list. Rows can be reordered by dragging the grip on the left (or by keyboard). */
export function TotpList({
  tokens,
  now,
  onMove,
  reorder = true,
  ...callbacks
}: TotpListProps): ReactElement {
  const handleDragEnd = useCallback(
    (result: DropResult): void => {
      const destination = result.destination
      if (!destination || destination.index === result.source.index) return
      onMove(result.source.index, destination.index)
    },
    [onMove]
  )

  if (!reorder) {
    return (
      <ul className={styles.list}>
        {tokens.map(token => (
          <li key={token.id} className={styles.row}>
            <TotpItem token={token} now={now} {...callbacks} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <StrictModeDroppable droppableId="tokens" direction="vertical">
        {provided => (
          <ul className={styles.list} ref={provided.innerRef} {...provided.droppableProps}>
            {tokens.map((token, index) => (
              <Draggable key={token.id} draggableId={token.id} index={index}>
                {(dragProvided, snapshot) => (
                  <li
                    ref={dragProvided.innerRef}
                    {...dragProvided.draggableProps}
                    className={styles.row}
                    data-dragging={snapshot.isDragging || undefined}
                  >
                    <TotpItem
                      token={token}
                      now={now}
                      dragHandleProps={dragProvided.dragHandleProps ?? undefined}
                      {...callbacks}
                    />
                  </li>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </ul>
        )}
      </StrictModeDroppable>
    </DragDropContext>
  )
}
