import { useEffect, useState, type ReactElement } from 'react'
import { Dialog } from 'src/common'
import { toOtpauthUri } from 'src/lib/totp/otpauthUri'
import { tokenTitle } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import styles from './styles.module.css'

export interface TokenQrDialogProps {
  token: Token | null
  onClose: () => void
}

/** Shows a QR another authenticator can scan. Steam has no standard key URI, so it gets an explanation instead. */
export function TokenQrDialog({ token, onClose }: TokenQrDialogProps): ReactElement {
  const uri = token ? toOtpauthUri(token) : null
  const [image, setImage] = useState<{ uri: string; url: string } | null>(null)
  const shown = image?.uri === uri ? (image?.url ?? null) : null

  useEffect(() => {
    if (!uri) return
    let cancelled = false
    void import('qrcode').then(async module => {
      const url = await module.toDataURL(uri, { margin: 1, width: 280, errorCorrectionLevel: 'M' })
      if (!cancelled) setImage({ uri, url })
    })
    return () => {
      cancelled = true
    }
  }, [uri])

  const title = token ? tokenTitle(token).title : ''

  return (
    <Dialog
      open={token !== null}
      title={token ? `QR code for ${title}` : 'QR code'}
      onClose={onClose}
    >
      {token && uri === null && (
        <p className={styles.paragraph}>
          Steam Guard has no standard otpauth link. A QR code of this secret would make another app
          generate the wrong code. Transfer it with “Export backup” or the shared secret itself.
        </p>
      )}
      {uri && (
        <div className={styles.stack}>
          <p className={styles.paragraph}>
            Scan this with another authenticator. Anyone who can see it can generate your codes.
          </p>
          {shown ? (
            <img src={shown} alt="" className={styles.qr} />
          ) : (
            <p className={styles.muted}>Preparing the QR code…</p>
          )}
        </div>
      )}
    </Dialog>
  )
}
