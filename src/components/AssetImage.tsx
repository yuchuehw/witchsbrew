import { useState } from "react";

interface AssetImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function AssetImage({ src, alt, className = "", fallbackLabel }: AssetImageProps) {
  // Remember which source failed, so a new card in the same slot gets its own attempt.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return (
      <div className={`asset-fallback ${className}`} role="img" aria-label={alt}>
        <span>{fallbackLabel ?? alt}</span>
      </div>
    );
  }

  return <img className={className} src={src} alt={alt} onError={() => setFailedSrc(src)} draggable={false} />;
}
