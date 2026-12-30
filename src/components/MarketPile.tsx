import { AssetImage } from "./AssetImage";
import { useZoom } from "./Zoom";

interface MarketPileProps {
  title: string;
  /** What the top card is worth and costs. */
  detail: string;
  image?: string;
  count: number;
  /** Tokens waiting on a shelf card. */
  onCard?: string;
}

export function MarketPile({ title, detail, image, count, onCard }: MarketPileProps) {
  const zoom = useZoom({ src: image ?? "", title, text: detail });
  return (
    <figure className={`pile ${count ? "" : "pile--empty"}`} tabIndex={0} {...(image ? zoom : {})}>
      <div className="pile__card">
        {image ? <AssetImage key={image} src={image} alt={`${title} card`} fallbackLabel={title} /> : <div className="pile__gone">Sold out</div>}
        {onCard && <span className="pile__tokens">{onCard}</span>}
      </div>
      <figcaption>
        <strong>{title}</strong>
        <span>{detail}</span>
        <small>{count} {count === 1 ? "card" : "cards"} left</small>
      </figcaption>
    </figure>
  );
}
