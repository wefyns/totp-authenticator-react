import clsx from 'clsx'
import type { CSSProperties, ReactElement } from 'react'
import styles from './styles.module.css'

export interface CountdownRingProps {
  /** Time left in the current step, in milliseconds. */
  remainingMs: number
  /** Full step length, in milliseconds. */
  totalMs: number
  size?: number
  strokeWidth?: number
  className?: string
  style?: CSSProperties
}

/**
 * Ring that empties as the current code expires, with the seconds left next to it.
 * Turns red for the last five seconds.
 */
export function CountdownRing({
  remainingMs,
  totalMs,
  size = 28,
  strokeWidth = 3,
  className,
  style,
}: CountdownRingProps): ReactElement {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const fraction = Math.min(Math.max(remainingMs / totalMs, 0), 1)
  const seconds = Math.max(1, Math.ceil(remainingMs / 1000))
  const center = size / 2

  return (
    <span
      className={clsx(styles.wrapper, className)}
      style={style}
      role="timer"
      aria-label={`${seconds} second${seconds === 1 ? '' : 's'} left`}
    >
      <svg
        className={styles.ring}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        data-urgent={remainingMs <= 5000 || undefined}
      >
        <circle
          className={styles.track}
          cx={center}
          cy={center}
          r={radius}
          strokeWidth={strokeWidth}
        />
        <circle
          className={styles.progress}
          cx={center}
          cy={center}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
        />
      </svg>
      <span className={styles.seconds} aria-hidden="true">
        {seconds}
        <span className={styles.unit}>s</span>
      </span>
    </span>
  )
}
