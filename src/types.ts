export interface EntryImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** White line art on a transparent background: drawn in dark ink on the light page. */
  invertOnLight?: boolean;
}

export interface EntryLink {
  label: string;
  href: string;
}

/** One block of the detail page; the heading also appears in the page's side menu. */
export interface EntrySection {
  heading: string;
  paragraphs: string[];
  /** Optional bullet list, shown after the paragraphs. */
  list?: string[];
  /** Optional images, shown at the end of the section, one below the other. */
  images?: EntryImage[];
}

/**
 * Shared shape of everything that appears as a card.
 * Entries with a `body` get a detail page; entries without one are
 * placeholders: their cards are not clickable.
 */
export interface Entry {
  /** URL slug, e.g. "automated-portfolio-pipeline". */
  id: string;
  title: string;
  /** Plain label without the "//" prefix; the prefix is added in CSS. */
  category: string;
  /** ISO date (YYYY-MM-DD), or a label such as "TBA" that is shown as written. */
  date?: string;
  /** Fallback swatch colour when there is no image. */
  color?: string;
  image?: EntryImage;
  /** Sections of the detail page. */
  body?: EntrySection[];
  /** External links shown at the end of the detail page. */
  links?: EntryLink[];
}

export type Project = Entry;

export type PlaygroundItem = Entry;
