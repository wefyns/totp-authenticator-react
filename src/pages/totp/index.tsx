import * as OTPAuth from 'otpauth'

import { SteamTotp } from 'browserify-steam-totp'
import { useEffect, useState } from 'react'
import { DragDropContext, Draggable, DropResult, Droppable } from 'react-beautiful-dnd'
import { Icons } from 'src/assets/icons'
import { Dropdown, RoundButton } from 'src/common'
import { DropdownItem } from 'src/common/dropdown/item'
import { CustomFilePicker } from 'src/common/filepicker'
import { Modal } from 'src/common/modal'
import { useCopyToClipboard } from 'usehooks-ts'
import { TOTPForm } from './form'
import { TotpItem } from './item'
import { Totp, TotpType } from './types'

import { QRCodeScanner } from './qrcode'
import styles from './styles.module.css'

const generateTotp = ({ label, secret }: { label: string; secret: string }): Totp => {
  const totp = new OTPAuth.TOTP({
    label,
    secret,
    digits: 6,
    period: 30,
    issuer: label,
    algorithm: 'SHA1',
  })

  const newTotp = {
    label,
    secret,
    uri: totp.toString(),
    currentOTP: totp.generate(),
    id: Math.random().toString(),
    type: 'totp' as const,
  }

  return newTotp
}

const generateSteamCode = ({ secret }: { secret: string }): string => {
  try {
    return SteamTotp.generateAuthCode(secret)
  } catch (e) {
    console.error('Steam code generation error:', e)
    return 'ERROR'
  }
}

// Calculate remaining seconds until next TOTP refresh
const getRemainingSeconds = (): number => {
  const seconds = new Date().getSeconds()
  // For 30-second period, calculate how many seconds until the next 30-second mark
  return seconds < 30 ? 30 - seconds : 60 - seconds
}

export const TotpPage = (): JSX.Element => {
  const [, copy] = useCopyToClipboard()
  const [isAddFormVisible, setAddFormVisible] = useState(false)
  const [isQrScannerVisible, setQrScannerVisible] = useState(false)

  const [items, setItems] = useState<Totp[]>([])
  const [timeRemaining, setTimeRemaining] = useState<number>(getRemainingSeconds())

  useEffect(() => {
    const storedTotp = JSON.parse(localStorage.getItem('totps') ?? '[]')
    setItems(storedTotp)

    refreshTotps(storedTotp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refreshTotps = (specificItems?: Totp[]): void => {
    const data = specificItems && specificItems?.length > 0 ? specificItems : items

    setItems(
      data.map(item => {
        if (item.type === 'steam') {
          return {
            ...item,
            currentOTP: generateSteamCode({ secret: item.secret }),
          }
        } else {
          return {
            ...item,
            currentOTP: generateTotp({ label: item.label, secret: item.secret }).currentOTP,
          }
        }
      })
    )
  }

  useEffect(() => {
    // Update timer every second
    const timerInterval = setInterval(() => {
      const remaining = getRemainingSeconds()
      setTimeRemaining(remaining)

      // When we reach 0, refresh the TOTP codes
      if (remaining === 30 || remaining === 0) {
        refreshTotps()
      }
    }, 1000)

    return () => clearInterval(timerInterval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  useEffect(() => {
    localStorage.setItem('totps', JSON.stringify(items))
  }, [items])

  const addTotp = (label: string, secret: string, type: TotpType = 'totp'): void => {
    const newTotp = generateTotp({ label, secret })

    // Add the specified type to the new TOTP item
    setItems([...items, { ...newTotp, type }])
  }

  const exportToJSON = (items: Totp[]): void => {
    const dataToExport = JSON.stringify(items)
    const blob = new Blob([dataToExport], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'totps.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  // Function to import TOTP data from a JSON file
  const importFromJSON = (file: File): void => {
    const reader = new FileReader()
    reader.onload = (event: ProgressEvent<FileReader>) => {
      try {
        if (!event.target?.result) return
        const importedData = JSON.parse(event.target.result as string)
        setItems(importedData)
      } catch (error) {
        console.error('Error parsing JSON file:', error)
        alert('Failed to import TOTP backup file. Please ensure it is valid.')
      }
    }
    reader.readAsText(file)
  }

  const reorder = (list: Totp[], startIndex: number, endIndex: number): Totp[] => {
    const result = Array.from(list)
    const [removed] = result.splice(startIndex, 1)
    result.splice(endIndex, 0, removed)
    return result
  }

  const onDragEnd = (result: DropResult): void => {
    if (!result.destination) {
      return
    }

    const updated = reorder(items, result.source.index, result.destination.index)

    setItems(updated)
  }

  const removeTotp = (index: number): void => {
    const newTotp = [...items]
    newTotp.splice(index, 1)
    setItems(newTotp)
  }

  const handleExport = (): void => {
    exportToJSON(items)
  }

  const handleSteamImport = (file: File): void => {
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      try {
        const content = reader.result as string

        const data = JSON.parse(content)

        if (!data.shared_secret) {
          alert('Invalid Steam maFile: No shared_secret found')
          return
        }

        const label = data.account_name || file.name.replace('.maFile', '')

        const steamTotp = {
          id: Math.random().toString(),
          label,
          secret: data.shared_secret,
          uri: `otpauth://totp/Steam:${label}?secret=${data.shared_secret}&issuer=Steam`,
          currentOTP: generateSteamCode({ secret: data.shared_secret }),
          type: 'steam' as const,
        }

        const newItems = [...items, steamTotp]
        setItems(newItems)

        refreshTotps(newItems)
      } catch (error) {
        alert('Failed to import Steam maFile. Make sure it is a valid maFile.')
        console.error('Steam maFile import error:', error)
      }
    }
    reader.readAsText(file)
  }

  // Handle import for regular TOTP JSON backups
  const handleImport = (file: File): void => {
    if (!file) return

    // Regular TOTP JSON import for backup files
    importFromJSON(file)
  }

  return (
    <div className={styles.container}>
      <div className={styles.form}>
        <div className={styles.headerContent}>
          <div className={styles.dropDownContainer}>
            <Dropdown
              button={
                <div className={styles.dropDownButton}>
                  <RoundButton icon={<Icons.AddCircle />} />
                </div>
              }
            >
              <DropdownItem
                onClick={() => {
                  setAddFormVisible(true)
                }}
              >
                Manual
              </DropdownItem>
              <DropdownItem
                onClick={() => {
                  setQrScannerVisible(true)
                }}
              >
                Qr Code
              </DropdownItem>
              <DropdownItem>
                <CustomFilePicker text="Import Steam maFile" onChange={handleSteamImport} />
              </DropdownItem>
            </Dropdown>
          </div>

          <div className={styles.dropDownContainer}>
            <Dropdown
              button={
                <div className={styles.dropDownButtonRight}>
                  <RoundButton icon={<Icons.Menu />} />
                </div>
              }
            >
              <DropdownItem onClick={handleExport}>Export TOTP Data</DropdownItem>
              <DropdownItem>
                <CustomFilePicker text="Import TOTP Backup" onChange={handleImport} />
              </DropdownItem>
            </Dropdown>
          </div>
        </div>

        <Modal isVisible={isAddFormVisible} setVisible={setAddFormVisible}>
          <TOTPForm
            onSubmit={(label, secret) => {
              addTotp(label, secret)
              setAddFormVisible(false)
            }}
          />
        </Modal>

        <Modal isVisible={isQrScannerVisible} setVisible={setQrScannerVisible}>
          <QRCodeScanner
            onSubmit={(label, secret) => {
              addTotp(label, secret)
              setQrScannerVisible(false)
            }}
          />
        </Modal>

        <div className={styles.listContainer}>
          {!items?.length && (
            <div className={styles.emptyState}>
              <p>No TOTP added yet</p>
            </div>
          )}
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="droppable">
              {provided => (
                <div {...provided.droppableProps} ref={provided.innerRef}>
                  {items.map((item: Totp, index: number) => (
                    <Draggable
                      key={item.label + index}
                      draggableId={item.label + index}
                      index={index}
                    >
                      {provided => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          {...provided.dragHandleProps}
                        >
                          <TotpItem
                            item={item}
                            copy={copy}
                            remove={() => removeTotp(index)}
                            timeRemaining={timeRemaining}
                          />
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        </div>
      </div>
    </div>
  )
}
