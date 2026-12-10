import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR code em SVG (carregado sob demanda para não pesar a página inicial). */
export default function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B0C09', light: '#FFFFFF' },
    })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [value]);

  return (
    <div className="qr" role="img" aria-label={label}>
      {svg ? <div className="qr__svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="qr__svg sk" />}
    </div>
  );
}
