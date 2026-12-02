'use client'

import React from 'react'
import { QRCodeSVG } from 'qrcode.react'

interface UpiQrCodeProps {
  value: string
  size?: number
}

export default function UpiQrCode({ value, size = 130 }: UpiQrCodeProps) {
  return (
    <div className="p-2.5 bg-surface rounded-card border border-line inline-block shadow-card">
      <QRCodeSVG
        value={value}
        size={size}
        fgColor="#111827"
        bgColor="#FFFFFF"
        level="M"
        includeMargin={false}
      />
    </div>
  )
}
