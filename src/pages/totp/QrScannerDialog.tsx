import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { useDropzone } from 'react-dropzone'
import { Button, Dialog, Input } from 'src/common'
import { parseMigrationExport } from 'src/lib/totp/migration'
import { toTokenInput, type TokenInput, type TokenValidation } from 'src/lib/totp/token'
import type { Token } from 'src/lib/totp/types'
import { parseOtpauthUri } from 'src/lib/totp/uri'
import { TokenForm } from './TokenForm'
import styles from './styles.module.css'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
/** QR codes are read reliably at this size; anything larger only slows decoding down. */
const MAX_DECODE_EDGE = 1200

type Scan =
  | { state: 'idle' | 'decoding' }
  | { state: 'parsed'; input: TokenInput }
  | { state: 'migration'; imported: ImportedMigration }
  | { state: 'failed'; message: string; detail?: string }

export interface ImportedMigration {
  tokens: Token[]
  rejected: number
  /** Set when Google split the export across more than one QR code. */
  moreBatches: boolean
}

export interface QrScannerDialogProps {
  open: boolean
  onClose: () => void
  onSave: (input: TokenInput) => TokenValidation
  onImport?: (imported: ImportedMigration) => void
}

export function QrScannerDialog({
  open,
  onClose,
  onSave,
  onImport,
}: QrScannerDialogProps): ReactElement {
  return (
    <Dialog open={open} title="Add token from a QR code" onClose={onClose}>
      {/* Content is mounted only while open (see Dialog), so every opening starts fresh. */}
      {open && <ScannerBody onSave={onSave} onImport={onImport} />}
    </Dialog>
  )
}

function ScannerBody({
  onSave,
  onImport,
}: Pick<QrScannerDialogProps, 'onSave' | 'onImport'>): ReactElement {
  const [scan, setScan] = useState<Scan>({ state: 'idle' })
  const [preview, setPreview] = useState<string | null>(null)
  const [link, setLink] = useState('')

  const acceptText = useCallback(
    (text: string | null): void => {
      const next = interpret(text)
      if (next.state === 'migration') {
        onImport?.(next.imported)
        return
      }
      setScan(next)
    },
    [onImport]
  )

  const handleImage = useCallback(
    async (file: File): Promise<void> => {
      setScan({ state: 'decoding' })
      setPreview(null)
      try {
        const image = await readFileAsDataUrl(file)
        setPreview(image)
        acceptText(await decodeQrImage(file))
      } catch {
        setScan({ state: 'failed', message: 'That file is not a readable image.' })
      }
    },
    [acceptText]
  )

  // Images pasted from the clipboard (Ctrl+V / ⌘V) work as well.
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent): void => {
      const item = Array.from(event.clipboardData?.items ?? []).find(entry =>
        entry.type.startsWith('image/')
      )
      const file = item?.getAsFile()
      if (!file) return
      event.preventDefault()
      void handleImage(file)
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
  }, [handleImage])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    multiple: false,
    maxSize: MAX_IMAGE_BYTES,
    onDrop: (accepted, rejections) => {
      const file = accepted[0]
      if (file) {
        void handleImage(file)
        return
      }
      setScan(
        rejections[0]?.errors.some(error => error.code === 'file-too-large')
          ? { state: 'failed', message: 'That image is larger than 10 MB.' }
          : { state: 'failed', message: 'That file is not an image.' }
      )
    },
  })

  if (scan.state === 'parsed') {
    return (
      <>
        <p className={styles.paragraph}>QR code recognized. Check the details, then save.</p>
        <TokenForm
          initial={scan.input}
          submitLabel="Add token"
          onSave={onSave}
          onCancel={() => setScan({ state: 'idle' })}
        />
      </>
    )
  }

  return (
    <div className={styles.stack}>
      <div
        {...getRootProps({
          role: 'button',
          'aria-label': 'Choose an image with a QR code',
        })}
        className={styles.dropzone}
        data-active={isDragActive || undefined}
      >
        <input {...getInputProps()} />
        <p className={styles.paragraph}>
          {isDragActive
            ? 'Drop the image here'
            : 'Drag a screenshot with the QR code here, or click to choose an image'}
        </p>
        <p className={styles.muted}>You can also paste an image with Ctrl+V (⌘V on Mac).</p>
      </div>

      <CameraReader onText={acceptText} />

      {preview && <img src={preview} alt="Selected image" className={styles.preview} />}

      {scan.state === 'decoding' && <p className={styles.muted}>Reading the QR code…</p>}

      {scan.state === 'failed' && (
        <p className={styles.error} role="alert">
          {scan.message}
          {scan.detail && <span className={styles.detail}> It says: “{scan.detail}”</span>}
        </p>
      )}

      <form
        className={styles.inlineForm}
        onSubmit={event => {
          event.preventDefault()
          if (link.trim()) acceptText(link)
        }}
      >
        <Input
          label="Or paste an otpauth:// link"
          name="link"
          value={link}
          onChange={value => setLink(value)}
          placeholder="otpauth://totp/…"
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" disabled={link.trim() === ''}>
          Read
        </Button>
      </form>
    </div>
  )
}

function interpret(text: string | null): Scan {
  const migration = text ? parseMigrationExport(text) : null
  if (migration?.ok) {
    if (migration.tokens.length === 1 && migration.tokens[0]) {
      return { state: 'parsed', input: toTokenInput(migration.tokens[0]) }
    }
    return {
      state: 'migration',
      imported: {
        tokens: migration.tokens,
        rejected: migration.rejected,
        moreBatches: (migration.batchSize ?? 1) > 1,
      },
    }
  }
  if (migration?.reason === 'invalid') {
    return { state: 'failed', message: 'That Google Authenticator export could not be read.' }
  }
  return readKeyUri(text)
}

/** Interprets text found in a QR code (or pasted) as a key URI. */
function readKeyUri(text: string | null): Scan {
  if (text === null) {
    return {
      state: 'failed',
      message: 'No QR code found. Use a sharper screenshot that shows the whole code.',
    }
  }
  const result = parseOtpauthUri(text)
  if (result.ok) return { state: 'parsed', input: result.input }

  const messages = {
    'not-otpauth': 'This QR code does not contain an account key.',
    'missing-secret': 'The link has no secret key.',
    'invalid-secret': 'The secret key in the link cannot be read.',
    'invalid-params': 'The link contains a setting this app cannot apply.',
  } as const
  return result.reason === 'not-otpauth'
    ? { state: 'failed', message: messages[result.reason], detail: text.slice(0, 120) }
    : { state: 'failed', message: messages[result.reason] }
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const { result } = reader
      if (typeof result === 'string') resolve(result)
      else reject(new Error('The file could not be read as text.'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'))
    reader.readAsDataURL(file)
  })
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The file is not a readable image.'))
    image.src = url
  })
}

/** Decodes the QR code in an image file. Resolves to null when the image has none. */
async function decodeQrImage(file: Blob): Promise<string | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const scale = Math.min(1, MAX_DECODE_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(image, 0, 0, width, height)
    const { data } = context.getImageData(0, 0, width, height)
    // The decoder is only needed here, so it loads on demand rather than at start-up.
    const { default: jsQR } = await import('jsqr')
    return jsQR(data, width, height)?.data ?? null
  } finally {
    URL.revokeObjectURL(url)
  }
}

function CameraReader({ onText }: { onText: (text: string | null) => void }): ReactElement {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!running) return
    const video = videoRef.current
    if (!video) return

    let stopped = false
    let frame = 0
    let stream: MediaStream | null = null

    const stopTracks = (): void => {
      stream?.getTracks().forEach(track => track.stop())
      stream = null
    }

    const run = async (): Promise<void> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This browser has no camera API. Use an image or paste a link instead.')
        setRunning(false)
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
      } catch {
        if (!stopped) {
          setError('Camera access was denied. You can still use an image or paste a link.')
          setRunning(false)
        }
        return
      }
      if (stopped) {
        stopTracks()
        return
      }
      video.srcObject = stream
      await video.play()
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d', { willReadFrequently: true })
      const { default: jsQR } = await import('jsqr')
      if (stopped || !context) return

      const tick = (): void => {
        if (stopped) return
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          context.drawImage(video, 0, 0)
          const image = context.getImageData(0, 0, canvas.width, canvas.height)
          const code = jsQR(image.data, canvas.width, canvas.height)
          if (code?.data) {
            stopped = true
            stopTracks()
            setRunning(false)
            onText(code.data)
            return
          }
        }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }

    void run()
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stopTracks()
    }
  }, [onText, running])

  return (
    <div className={styles.stack}>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setError(null)
          setRunning(current => !current)
        }}
      >
        {running ? 'Stop camera' : 'Use camera'}
      </Button>
      {running && <video ref={videoRef} className={styles.video} muted playsInline />}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
