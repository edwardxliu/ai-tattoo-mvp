import Image from "next/image";
import { animate, motion, useInView, useMotionValue, type MotionStyle } from "framer-motion";
import { ChevronDown, FileMusic, Mouse, Music2, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Book } from "./book.mjs";
import styles from "./sketchbook.module.css";

function BookMusic({ open, visible }: { open: boolean; visible: boolean }) {
  const player = useRef<HTMLAudioElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState(process.env.NEXT_PUBLIC_BOOK_MUSIC || "");
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (source.startsWith("blob:")) return () => URL.revokeObjectURL(source);
  }, [source]);

  function play(track: HTMLAudioElement) {
    track.volume = 0;
    // Wheel input alone isn't an autoplay permission in every browser.
    void track.play().catch(() => setPlaying(false));
  }

  useEffect(() => {
    const track = player.current;
    if (!open || !visible || !track || !source) return;
    let muted = false;
    try { muted = sessionStorage.getItem("museen:music") === "off"; } catch {}
    if (!muted) play(track);
    return () => track.pause();
  }, [open, visible, source]);

  useEffect(() => {
    const track = player.current;
    if (!track || !playing) return;
    const fade = animate(0, 0.32, {
      duration: 1.5,
      onUpdate: value => { track.volume = value; },
    });
    return () => fade.stop();
  }, [playing]);

  function toggle() {
    const track = player.current;
    if (!track) return;
    const mute = !track.paused;
    if (mute) track.pause();
    else play(track);
    try { sessionStorage.setItem("museen:music", mute ? "off" : "on"); } catch {}
  }

  const label = playing ? "Pause music" : "Play music";
  return (
    <>
      <audio ref={player} src={source || undefined} loop preload="auto"
        onError={() => { setSource(""); setPlaying(false); }}
        onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <input ref={picker} hidden type="file" accept="audio/*" aria-label="Background music"
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) setSource(URL.createObjectURL(file));
          event.target.value = "";
        }} />
      {(!source || !open) && (
        <button className={styles.sound} aria-label="Choose music" title="Choose music"
          onClick={() => picker.current?.click()}>
          {source ? <Music2 size={19} /> : <FileMusic size={19} />}
        </button>
      )}
      {open && source && (
        <button className={styles.sound} onClick={toggle} title={label} aria-label={label}>
          {playing ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
      )}
    </>
  );
}

type SketchbookProps = {
  book: Book;
  open: boolean;
  onOpen: () => void;
  children: ReactNode;
};

export default function Sketchbook({ book, open, onOpen, children }: SketchbookProps) {
  const track = useRef<HTMLDivElement>(null);
  const journal = useRef<HTMLElement>(null);
  const progress = useMotionValue(open ? 1 : 0);
  const visible = useInView(journal, { amount: 0.7 });

  useLayoutEffect(() => {
    progress.set(open ? 1 : 0);
    if (open) return;
    const section = track.current!;
    const stage = journal.current!;
    const desk = stage.querySelector<HTMLElement>("[data-desk]")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let destination = 0;

    // The extra height below the sticky cover is the scroll distance for opening it.
    function sync() {
      const bounds = section.getBoundingClientRect();
      const distance = -bounds.top;
      const travel = bounds.height - stage.getBoundingClientRect().height;
      // A direct jump to Meet Us should neither start music nor pull the page back.
      if (distance > travel + stage.clientHeight * 0.3) {
        progress.stop();
        destination = -1;
        return;
      }
      // Scroll offsets round to device pixels, but section boundaries may be fractional.
      const next = distance <= 1 ? 0 : distance >= travel - 1 ? 1 : distance / travel;
      if (next === destination) return;
      destination = next;
      progress.stop();
      animate(progress, next, {
        duration: reduced.matches ? 0 : 0.2,
        ease: "easeOut",
        onComplete: () => { if (next === 1) onOpen(); },
      });
    }
    const size = new ResizeObserver(() => {
      stage.style.setProperty("--fit", String(Math.min(1, stage.clientHeight / desk.offsetHeight)));
      sync();
    });
    size.observe(desk);
    size.observe(section);
    window.addEventListener("scroll", sync, { passive: true });
    return () => {
      size.disconnect();
      progress.stop();
      window.removeEventListener("scroll", sync);
    };
  }, [open, onOpen, progress]);

  function openCover() {
    track.current?.scrollIntoView({
      block: "end",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <div id="make-unique" className={styles.track} ref={track}>
      <motion.section ref={journal} className={styles.journal} data-journal="" data-open={open}
        style={{ "--opened": progress } as MotionStyle} aria-label="The personal sketchbook">
        <div className={styles.landscape} aria-hidden="true" />
        <div className={styles.desk} data-desk="">
          <div className={styles.heading}>
            <div className="running" aria-hidden={!open}>
              <span>MUSEEN / CREATIVE JOURNAL</span>
              <span>{book.page === "review" ? "FINAL PROOF" : "CHAPTER 0" + (book.index + 1) + " / 03"}</span>
            </div>
            <BookMusic open={open} visible={visible} />
          </div>
          <div className={styles.binding}>
            <div className={"spread " + styles.pages} inert={!open} aria-hidden={!open}>
              {children}
              {!open && (
                <div className={styles.cover} aria-hidden="true">
                  <div className={styles.foil}>
                    <span>MUSEEN</span>
                    <Image src="/study-1.jpg" alt="" width={480} height={320} unoptimized />
                    <div>The Personal<br /><em>Sketchbook</em></div>
                  </div>
                </div>
              )}
            </div>
            {!open && (
              <button type="button" data-opener="" className={styles.opener} onClick={openCover}
                aria-label="Open sketchbook" title="Open sketchbook">
                <span><Mouse size={18} strokeWidth={1.6} /> Open sketchbook <ChevronDown size={16} /></span>
              </button>
            )}
          </div>
        </div>
      </motion.section>
      {!open && <div className={styles.travel} aria-hidden="true" />}
    </div>
  );
}
