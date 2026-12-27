import { qrMatrix, qrPath } from "@/lib/qr";

/** Un QR code net à toute taille. Toujours sombre sur clair : c'est ce que lisent les téléphones. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const matrix = qrMatrix(text);
  if (!matrix) return null;
  const side = matrix.length + 8;
  return (
    <svg className="qr" viewBox={`-4 -4 ${side} ${side}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={qrPath(matrix)} />
    </svg>
  );
}
