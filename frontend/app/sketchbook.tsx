import Image from "next/image";
import { animate, motion, useMotionValue, type MotionStyle } from "framer-motion";
import { ChevronDown, FileMusic, Mouse, Music2, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Book } from "./book.mjs";
import styles from "./sketchbook.module.css";

function BookMusic({ open }: { open: boolean }) {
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
    if (!open || !track || !source) return;
    let muted = false;
    try { muted = sessionStorage.getItem("museen:music") === "off"; } catch {}
    if (!muted) play(track);
    return () => track.pause();
  }, [open, source]);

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

export default function Sketchbook({ book, children }: { book: Book; children: ReactNode }) {
  const [open, setOpen] = useState(() => book.index !== 0 || book.editing || !!book.answers.narrative);
  const journal = useRef<HTMLElement>(null);
  const progress = useMotionValue(open ? 1 : 0);
  const target = useRef(0);

  const move = useCallback((destination: number, duration: number) => {
    target.current = Math.min(1, Math.max(0, destination));
    progress.stop();
    animate(progress, target.current, {
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration,
      ease: "easeOut",
      onComplete: () => {
        if (target.current === 1) setOpen(true);
      },
    });
  }, [progress]);

  useEffect(() => {
    if (open) {
      journal.current?.querySelector("h1")?.focus({ preventScroll: true });
      return;
    }
    const stage = journal.current!;
    const desk = stage.querySelector<HTMLElement>("[data-desk]")!;
    function fit() {
      const available = window.innerHeight - stage.getBoundingClientRect().top;
      stage.style.setProperty("--fit", String(Math.min(1, available / desk.offsetHeight)));
    }
    const size = new ResizeObserver(fit);
    size.observe(desk);
    window.addEventListener("resize", fit);
    fit();
    // Accumulate input against the destination, not the still easing cover.
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 360 : 1;
      const delta = Math.max(-240, Math.min(240, event.deltaY * unit));
      if (target.current === 1 && delta > 0) return;
      move(target.current + delta / 900, 0.32);
    }
    let lastY: number | undefined;
    function touchStart(event: TouchEvent) {
      lastY = event.touches.length === 1 ? event.touches[0].clientY : undefined;
    }
    function touchMove(event: TouchEvent) {
      if (lastY === undefined || event.touches.length !== 1) return;
      event.preventDefault();
      const y = event.touches[0].clientY;
      move(target.current + (lastY - y) / Math.min(360, innerHeight * 0.48), 0.16);
      lastY = y;
    }
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      size.disconnect();
      window.removeEventListener("resize", fit);
      progress.stop();
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchmove", touchMove);
    };
  }, [move, open, progress]);

  return (
    <motion.section ref={journal} className={styles.journal} data-journal="" data-open={open}
      style={{ "--opened": progress } as MotionStyle} aria-label="The personal sketchbook">
      <div className={styles.landscape} aria-hidden="true" />
      <div className={styles.desk} data-desk="">
        <div className={styles.heading}>
          <div className="running" aria-hidden={!open}>
            <span>MUSEEN / CREATIVE JOURNAL</span>
            <span>{book.page === "review" ? "FINAL PROOF" : "CHAPTER 0" + (book.index + 1) + " / 03"}</span>
          </div>
          <BookMusic open={open} />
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
            <button type="button" className={styles.opener} onClick={() => move(1, 1.1)}
              aria-label="Open sketchbook" title="Open sketchbook">
              <span><Mouse size={18} strokeWidth={1.6} /> Open sketchbook <ChevronDown size={16} /></span>
            </button>
          )}
        </div>
      </div>
    </motion.section>
  );
}
