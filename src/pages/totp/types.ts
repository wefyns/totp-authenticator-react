export type TotpType = 'totp' | 'steam'

export interface Totp {
  id: string
  label: string
  currentOTP: string
  secret: string
  uri: string
  type?: TotpType // 'totp' for regular, 'steam' for Steam maFile
}
