import { Dropdown, RoundButton } from 'src/common'
import { DropdownItem } from 'src/common/dropdown/item'
import { Icons } from 'src/assets/icons'
import { useAlert } from 'src/common/alert'
import { PieProgress } from 'src/common/pie-progress'
import { Totp } from './types'

import styles from './styles.module.css'

export const TotpItem = ({
  item,
  copy,
  remove,
  timeRemaining,
}: {
  item: Totp
  copy: (str: string) => void
  remove: () => void
  timeRemaining: number // Time remaining in seconds (0-30)
}): JSX.Element => {
  const alert = useAlert()

  // Calculate progress (1 means full, 0 means empty)
  const progress = timeRemaining / 30

  // Determine color based on remaining time
  const timerColor = timeRemaining < 5 ? '#ff4d4f' : '#1a73e8'

  return (
    <div className={styles.item}>
      <div
        onClick={() => {
          copy(item.currentOTP)
          alert.success('Copied')
        }}
        className={styles.itemTextContainer}
      >
        <p className={styles.title}>
          {item.label}
          {item.type === 'steam' && (
            <span style={{ marginLeft: 8, color: '#1b2836', fontWeight: 600, fontSize: 12 }}>
              [Steam]
            </span>
          )}
        </p>

        <div style={{ display: 'flex', gap: 20 }}>
          <p className={styles.code}>{item.currentOTP}</p>

          <div className={styles.timerContainer}>
            <PieProgress progress={progress} color={timerColor} size={24} />
            <span className={styles.timeRemaining}>{timeRemaining}s</span>
          </div>
        </div>
      </div>

      <div className={styles.dropDownContainer}>
        <Dropdown
          button={
            <div className={styles.dropDownButtonRight}>
              <RoundButton icon={<Icons.Edit />} />
            </div>
          }
        >
          <DropdownItem
            onClick={() => {
              copy(item.currentOTP)
              alert.success('Copied')
            }}
          >
            Copy
          </DropdownItem>
          <DropdownItem
            onClick={() => {
              remove()
              alert.success('Removed')
            }}
          >
            Remove
          </DropdownItem>
        </Dropdown>
      </div>
    </div>
  )
}
