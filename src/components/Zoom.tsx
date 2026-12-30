/** Hovering or focusing a card shows it large, so the printed text can be read. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AssetImage } from "./AssetImage";

export interface Zoomed { src: string; title: string; text?: string; wide?: boolean; side?: "left" | "right" }
const Context = createContext<(card: Zoomed | null) => void>(() => {});

export function ZoomProvider({ children }: { children: ReactNode }) {
  const [card, setCard] = useState<Zoomed | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useRef((next: Zoomed | null) => {
    clearTimeout(timer.current);
    if (!next) return setCard(null);
    timer.current = setTimeout(() => setCard(next), 350);
  }).current;
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Context.Provider value={show}>
      {children}
      {card && (
        <figure className={`zoom ${card.wide ? "zoom--wide" : ""} ${card.side === "left" ? "zoom--left" : ""}`} aria-hidden="true">
          <AssetImage key={card.src} src={card.src} alt="" fallbackLabel={card.title} />
          <figcaption><strong>{card.title}</strong>{card.text && <span>{card.text}</span>}</figcaption>
        </figure>
      )}
    </Context.Provider>
  );
}

/** Spread onto the element that should open the preview. */
export function useZoom(card: Zoomed) {
  const show = useContext(Context);
  // Open on the far side so the preview never covers the card being looked at.
  const open = (e: { currentTarget: Element }) => {
    const box = e.currentTarget.getBoundingClientRect();
    show({ ...card, side: box.left + box.width / 2 > window.innerWidth / 2 ? "left" : "right" });
  };
  return { onMouseEnter: open, onMouseLeave: () => show(null), onFocus: open, onBlur: () => show(null) };
}
