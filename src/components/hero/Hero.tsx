import { useEffect, useRef, useState } from 'react';
import styles from './Hero.module.css';

/**
 * Start page: name and one line about me over a black hole in ASCII
 * characters (blackHole.ts). three.js is loaded here on demand, as its own
 * file, so the other pages don't load it.
 */
export default function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  // Fades the picture in once it has drawn.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dispose: (() => void) | null = null;
    let cancelled = false;
    import('./blackHole').then(({ mountBlackHole }) => {
      if (cancelled || !stage.current) return;
      dispose = mountBlackHole(stage.current);
      if (dispose) setReady(true);
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  return (
    <section className={styles.hero} data-ready={ready || undefined}>
      <div
        ref={stage}
        className={styles.stage}
        role="img"
        aria-label="A black hole drawn in ASCII characters: a dark shadow, a glowing disk of gas bent around it, and stars."
      />

      <div className={styles.intro}>
        <h1 className={styles.name}>Valentín Schwarz</h1>
        <p className={styles.lede}>Former carpenter, now studying Data Science.</p>
      </div>
    </section>
  );
}
