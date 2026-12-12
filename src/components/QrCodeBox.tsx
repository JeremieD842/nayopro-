import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
  label?: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({ value, size = 124, label = 'QR NAYOPRO' }) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: {
        dark: '#071A3E',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-white border-2 border-[#071A3E]/20 flex items-center justify-center text-[10px] font-bold text-[#071A3E]"
      >
        nayo.pro
      </div>
    );
  }

  return (
    <div
      className="rounded-xl bg-white p-2 border-2 border-[#071A3E]/20 shadow-sm inline-flex items-center justify-center shrink-0"
      aria-label={label}
    >
      <img
        src={`data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`}
        alt={label}
        width={size}
        height={size}
        className="block"
      />
    </div>
  );
};
