/* eslint-disable react-refresh/only-export-components -- Every export of this file is an icon component; the rule cannot see that through the factory. */
import type { ReactElement, SVGProps } from 'react'

export type IconProps = SVGProps<SVGSVGElement>

/** Material-style 24×24 glyph. Icons inherit the text colour. */
function createIcon(name: string, path: string): (props: IconProps) => ReactElement {
  function Icon(props: IconProps): ReactElement {
    return (
      <svg
        viewBox="0 0 24 24"
        width={20}
        height={20}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path d={path} />
      </svg>
    )
  }
  Icon.displayName = name
  return Icon
}

export const AddIcon = createIcon('AddIcon', 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z')
export const CheckIcon = createIcon(
  'CheckIcon',
  'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z'
)
export const CloseIcon = createIcon(
  'CloseIcon',
  'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'
)
export const CopyIcon = createIcon(
  'CopyIcon',
  'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z'
)
export const DeleteIcon = createIcon(
  'DeleteIcon',
  'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z'
)
export const DownloadIcon = createIcon('DownloadIcon', 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z')
export const EditIcon = createIcon(
  'EditIcon',
  'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z'
)
export const GripIcon = createIcon(
  'GripIcon',
  'M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'
)
export const KeyIcon = createIcon(
  'KeyIcon',
  'M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z'
)
export const MenuIcon = createIcon(
  'MenuIcon',
  'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'
)
export const MoonIcon = createIcon(
  'MoonIcon',
  'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z'
)
export const NextIcon = createIcon('NextIcon', 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z')
export const QrIcon = createIcon(
  'QrIcon',
  'M3 3h8v8H3V3zm2 2v4h4V5H5zm6-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm8-2h2v2h-2v-2zm6 0h2v2h-2v-2zm-6 6h2v2h-2v-2zm3-3h2v2h-2v-2zm3 3h2v2h-2v-2z'
)
export const SunIcon = createIcon(
  'SunIcon',
  'M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0 .39-.39.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z'
)
export const TradeIcon = createIcon(
  'TradeIcon',
  'M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z'
)
export const UploadIcon = createIcon('UploadIcon', 'M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z')

const eyeOutlineProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.66667,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function EyeOffIcon(props: IconProps): ReactElement {
  return (
    <svg viewBox="0 0 21 20" width={20} height={20} aria-hidden="true" focusable="false" {...props}>
      <g {...eyeOutlineProps}>
        <path d="M9.45245 4.2436C9.79113 4.19353 10.1405 4.16667 10.5003 4.16667C14.7545 4.16667 17.5461 7.9207 18.4839 9.40569C18.5974 9.58542 18.6542 9.67528 18.6859 9.81389C18.7098 9.91799 18.7098 10.0822 18.6859 10.1863C18.6541 10.3249 18.597 10.4154 18.4827 10.5963C18.2328 10.9918 17.8518 11.5476 17.3471 12.1504M6.1036 5.59586C4.30187 6.81808 3.07871 8.51615 2.51759 9.4044C2.40357 9.58489 2.34656 9.67514 2.31478 9.81373C2.29091 9.91783 2.2909 10.082 2.31476 10.1861C2.34652 10.3247 2.40328 10.4146 2.51678 10.5943C3.45462 12.0793 6.24618 15.8333 10.5003 15.8333C12.2157 15.8333 13.6932 15.223 14.9073 14.3972M3.00035 2.5L18.0003 17.5M8.73258 8.23223C8.28017 8.68464 8.00035 9.30964 8.00035 10C8.00035 11.3807 9.11963 12.5 10.5003 12.5C11.1907 12.5 11.8157 12.2202 12.2681 11.7678" />
      </g>
    </svg>
  )
}

export function EyeOnIcon(props: IconProps): ReactElement {
  return (
    <svg viewBox="0 0 21 20" width={20} height={20} aria-hidden="true" focusable="false" {...props}>
      <g {...eyeOutlineProps}>
        <path d="M2.51677 10.5956C2.40328 10.4159 2.34654 10.3261 2.31477 10.1875C2.29091 10.0834 2.29091 9.91922 2.31477 9.81512C2.34654 9.67654 2.40328 9.58669 2.51677 9.40699C3.45461 7.922 6.24617 4.16797 10.5003 4.16797C14.7545 4.16797 17.5461 7.922 18.4839 9.40699C18.5974 9.58669 18.6541 9.67654 18.6859 9.81512C18.7098 9.91922 18.7098 10.0834 18.6859 10.1875C18.6541 10.3261 18.5974 10.4159 18.4839 10.5956C17.5461 12.0806 14.7545 15.8346 10.5003 15.8346C6.24617 15.8346 3.45461 12.0806 2.51677 10.5956Z" />
        <path d="M10.5003 12.5013C11.881 12.5013 13.0003 11.382 13.0003 10.0013C13.0003 8.62059 11.881 7.5013 10.5003 7.5013C9.11962 7.5013 8.00034 8.62059 8.00034 10.0013C8.00034 11.382 9.11962 12.5013 10.5003 12.5013Z" />
      </g>
    </svg>
  )
}
