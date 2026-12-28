import { useEffect, useRef, useState } from 'react';
import styles from './Hero.module.css';

const PHONE = '(max-width: 40em)';

type Variant = 'blackHole' | 'nightSky';

const DESCRIPTION: Record<Variant, string> = {
  blackHole:
    'A black hole drawn in ASCII characters: a dark shadow, a glowing disk of gas bent around it, and stars.',
  nightSky:
    'A night sky drawn in ASCII characters, with the three bright stars of Orion’s belt and now and then a shooting star.',
};

/**
 * Start page: name and one line about me over a picture in ASCII characters.
 * Wide screens get the black hole (blackHole.ts); phones get a quiet night sky
 * with Las Tres Marías (nightSky.ts) that fills the screen exactly, so the
 * page does not scroll there. Both are loaded on demand: phones never fetch
 * three.js, and the other pages load neither.
 */
export default function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  // Fades the picture in once it has drawn; remembers which picture it was.
  const [readyVariant, setReadyVariant] = useState<Variant | null>(null);
  const variant: Variant = phone ? 'nightSky' : 'blackHole';

  // Follow the breakpoint: turning a phone or resizing the window switches.
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const onChange = () => setPhone(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // On phones the start page is one screen: no scrolling behind the sky.
  useEffect(() => {
    if (!phone) return;
    const root = document.documentElement;
    root.dataset.scrollLock = '';
    return () => {
      delete root.dataset.scrollLock;
    };
  }, [phone]);

  useEffect(() => {
    let dispose: (() => void) | null = null;
    let cancelled = false;

    async function mount(): Promise<(() => void) | null> {
      const container = stage.current;
      if (!container) return null;
      if (phone) {
        const { mountNightSky } = await import('./nightSky');
        return mountNightSky(container);
      }
      const { mountBlackHole } = await import('./blackHole');
      return mountBlackHole(container);
    }

    mount().then((cleanup) => {
      if (cancelled) {
        cleanup?.();
        return;
      }
      dispose = cleanup;
      if (cleanup) setReadyVariant(phone ? 'nightSky' : 'blackHole');
    });

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [phone]);

  return (
    <section className={styles.hero} data-ready={readyVariant === variant || undefined}>
      <div ref={stage} className={styles.stage} role="img" aria-label={DESCRIPTION[variant]} />

      <div className={styles.intro}>
        <h1 className={styles.name}>Valentín Schwarz</h1>
        <p className={styles.lede}>Data Science</p>
      </div>
    </section>
  );
}
