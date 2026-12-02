/** Delar av bildtexterna som även webbläsaren behöver. Ingen server-kod här. */

export interface ImageText {
  image: number;
  alt: string;
  longDescription: string;
  caption: string;
  filename: string;
  title: string;
}

export const MAX_ALT = 125;
