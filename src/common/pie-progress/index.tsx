import { CSSProperties } from 'react'
import styles from './styles.module.css'

interface PieProgressProps {
  progress: number // 0 to 1
  size?: number
  color?: string
  backgroundColor?: string
  style?: CSSProperties
}

export const PieProgress = ({
  progress,
  size = 24,
  color = '#1a73e8',
  backgroundColor = '#e6e6e6',
  style,
}: PieProgressProps): JSX.Element => {
  // Ensure progress is within bounds
  const boundedProgress = Math.max(0, Math.min(1, progress))

  // Calculate percentage for the conic gradient
  const percentage = boundedProgress * 100

  // Create the conic gradient
  const backgroundImage = `conic-gradient(
    ${color} 0% ${percentage}%, 
    ${backgroundColor} ${percentage}% 100%
  )`

  return (
    <div
      className={styles.pieProgress}
      style={{
        ...style,
        width: `${size}px`,
        height: `${size}px`,
        background: backgroundImage,
      }}
    />
  )
}
