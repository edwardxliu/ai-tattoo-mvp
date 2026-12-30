import Image from "next/image";
import { CircleChevronRight, CircleX, ShoppingBag, UserRound } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import styles from "./home.module.css";

const studies = [
  {
    id: "volley", title: "Last Light",
    alt: "Palm trees against a sunset on a volleyball player's arm",
    caption: "A little piece of the beach to carry past summer.",
  },
  {
    id: "peaks", title: "Ridgeline",
    alt: "Fine mountain outlines running down a wrist",
    caption: "A single line traces the peaks of a familiar trail.",
  },
  {
    id: "court", title: "Match Point",
    alt: "A tennis player with her racket resting on her shoulder",
    caption: "A tribute to the quiet moment just before a serve.",
  },
  {
    id: "flight", title: "In Flight",
    alt: "Blue birds in flight across a collarbone",
    caption: "Three small silhouettes mark the start of a new chapter.",
  },
  {
    id: "roses", title: "Wild Roses",
    alt: "A delicate trail of red roses on an upper arm",
    caption: "A winding stem follows the curve of the shoulder.",
  },
  {
    id: "cornflowers", title: "Pressed Flowers",
    alt: "Blue flowers and tiny daisies along the collarbone",
    caption: "Wildflowers in soft blue, like keepsakes between book pages.",
  },
  {
    id: "hills", title: "Open Country",
    alt: "A man in the hills with a mountain tattoo on his arm",
    caption: "A distant horizon drawn close in a few fine strokes.",
  },
];

type Panel = (typeof studies)[number] | "sketchbook" | "bag";
type HomeProps = {
  children: ReactNode;
  ready: boolean;
  onViewDesign: () => void;
  onCheckout: () => void;
  answered: number;
  artwork?: { url: string; version: number };
  paid: boolean;
  edition: string;
};

function Start({ onClick }: { onClick: () => void }) {
  return (
    <button className={styles.start} onClick={onClick}>
      <span>Let&apos;s start</span>
      <CircleChevronRight aria-hidden="true" strokeWidth={2} />
    </button>
  );
}

export default function Home({ ready, onViewDesign, onCheckout, answered, artwork, paid, edition, children }: HomeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const photo = panel && typeof panel === "object" ? panel : null;
  const inBag = artwork && !paid;

  function open(detail: Panel) {
    setPanel(detail);
    dialog.current?.showModal();
  }

  function onStart() {
    const section = document.getElementById("make-unique");
    section?.querySelector<HTMLElement>("[data-opener], [data-open=true] h2")?.focus({ preventScroll: true });
    section?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <main id="my-vibe" className={styles.home} aria-busy={!ready} inert={!ready}>
      <header className={styles.header}>
        <p>welcome to our web</p>
        <div className={styles.bar}>
          <a href="#my-vibe" aria-label="MUSEEN home">
            <Image className={styles.logo} src="/museen/logo.png" alt="MUSEEN" width={780} height={141} unoptimized />
          </a>
          <nav aria-label="Main">
            <a href="#my-vibe">My Vibe</a>
            <a href="#museum">Museum</a>
            <button onClick={onStart}>Make Unique</button>
            <a href="#meet-us">Meet Us</a>
          </nav>
          <div className={styles.tools}>
            <button aria-label="My sketchbook" title="My sketchbook" onClick={() => open("sketchbook")}>
              <UserRound aria-hidden="true" />
            </button>
            <button aria-label="Shopping bag" title="Shopping bag" onClick={() => open("bag")}>
              <ShoppingBag aria-hidden="true" />
              {inBag && <span>1</span>}
            </button>
          </div>
        </div>
      </header>

      <section className={styles.hero}>
        <h1>
          Let’s create <span>your own tattoo</span>
          <span className={styles.line}>With <em>Only</em> 3 questions</span>
        </h1>
        <div className={styles.scene}>
          <Image src="/museen/cover.webp" width={1800} height={1018} preload unoptimized
            alt="A seated woman with botanical tattoos on her shoulder and forearm" />
          <Start onClick={onStart} />
          <p>No two stories are the same,<br />and no two tattoos should be either.<br />
            Create a personalized design<br />inspired by your own journey.</p>
        </div>
      </section>

      <section id="museum" className={styles.museum} aria-labelledby="museum-title">
        <div className={styles.wall}>
          <h2 id="museum-title">
            Discover plenty<br /> of tattoo inspirations<br /> here and find your own<br /> unique style.
          </h2>
          {studies.map(study => (
            <button key={study.id} className={styles.photo} data-study={study.id}
              aria-haspopup="dialog" aria-label={"View " + study.title} onClick={() => open(study)}>
              <Image src={"/museen/" + study.id + ".webp"} alt={study.alt}
                width={1120} height={1120} unoptimized />
            </button>
          ))}
          <Start onClick={onStart} />
        </div>
      </section>

      {children}

      <section id="meet-us" className={styles.meet} aria-label="Meet Us">
        <Image src="/museen/meet-us.webp" width={2800} height={1261} unoptimized
          alt="MUSEEN · Three friends laughing together in the coastal hills" />
      </section>

      <dialog className={styles.dialog} ref={dialog} aria-labelledby="detail-title"
        onClose={() => setPanel(null)}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className={styles.dialogBar}>
          <button onClick={() => dialog.current?.close()} aria-label="Close" title="Close">
            <CircleX aria-hidden="true" strokeWidth={1.7} />
          </button>
        </div>
        {photo ? (
          <figure className={styles.detail}>
            <Image src={"/museen/" + photo.id + ".webp"} alt={photo.alt}
              width={1120} height={1120} unoptimized />
            <figcaption>
              <h2 id="detail-title">{photo.title}</h2>
              <p>{photo.caption}</p>
            </figcaption>
          </figure>
        ) : panel && (
          <div className={styles.session}>
            <h2 id="detail-title">{panel === "bag" ? "Shopping bag" : "My sketchbook"}</h2>
            {panel === "bag" && !inBag ? (
              <p>Your bag is empty.</p>
            ) : artwork ? (
              <p>{panel === "bag" ? edition : "Your design · Version " + artwork.version}</p>
            ) : (
              <p>{answered} of 3 questions answered</p>
            )}
            {panel === "bag" && inBag ? (
              <button onClick={onCheckout}>Demo checkout</button>
            ) : (
              <button onClick={() => {
                dialog.current?.close();
                if (artwork) onViewDesign();
                else onStart();
              }}>
                {artwork ? "Open my design" : answered ? "Continue sketchbook" : "Start my sketchbook"}
              </button>
            )}
          </div>
        )}
      </dialog>
    </main>
  );
}
