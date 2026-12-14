// Singlish (phonetic Roman) → Sinhala Unicode transliteration.
// e.g. "aayuboovan" → ආයුබෝවන්, "shrii laxkaa" → ශ්‍රී ලංකා, "prashna" → ප්‍රශ්න

const HAL = "්"; // ්
const ZWJ = "‍";

/** Consonants, longest keys first when matching. */
const CONSONANTS: [string, string][] = [
  ["zdh", "ඳ"], ["nndh", "ඳ"], ["zd", "ඬ"], ["nnd", "ඬ"], ["zg", "ඟ"], ["nng", "ඟ"], ["zb", "ඹ"], ["mmb", "ඹ"], ["zj", "ඦ"],
  ["kh", "ඛ"], ["gh", "ඝ"], ["chh", "ඡ"], ["Ch", "ඡ"], ["ch", "ච"], ["jh", "ඣ"], ["ny", "ඤ"], ["GN", "ඥ"], ["kn", "ඥ"],
  ["Th", "ථ"], ["th", "ත"], ["Dh", "ධ"], ["dh", "ද"], ["ph", "ඵ"], ["bh", "භ"], ["Sh", "ෂ"], ["sh", "ශ"],
  ["k", "ක"], ["g", "ග"], ["c", "ච"], ["j", "ජ"], ["T", "ඨ"], ["t", "ට"], ["D", "ඪ"], ["d", "ඩ"],
  ["N", "ණ"], ["n", "න"], ["P", "ඵ"], ["p", "ප"], ["B", "භ"], ["b", "බ"], ["m", "ම"], ["y", "ය"], ["r", "ර"],
  ["L", "ළ"], ["l", "ල"], ["w", "ව"], ["v", "ව"], ["S", "ෂ"], ["s", "ස"], ["h", "හ"], ["f", "ෆ"], ["q", "ක"],
];

/** Independent vowels (start of a word or after another vowel). */
const VOWELS: [string, string][] = [
  ["aee", "ඈ"], ["AA", "ඈ"], ["ae", "ඇ"], ["aa", "ආ"], ["ai", "ඓ"], ["au", "ඖ"], ["A", "ඇ"], ["a", "අ"],
  ["ii", "ඊ"], ["ee", "ඊ"], ["I", "ඊ"], ["i", "ඉ"], ["uu", "ඌ"], ["oo", "ඕ"], ["U", "ඌ"], ["u", "උ"],
  ["ea", "ඒ"], ["E", "ඒ"], ["e", "එ"], ["O", "ඕ"], ["o", "ඔ"], ["Ru", "ඎ"], ["R", "ඍ"],
];

/** Vowel signs after a consonant. "a" is the inherent vowel (no sign). */
const SIGNS: [string, string][] = [
  ["aee", "ෑ"], ["AA", "ෑ"], ["ae", "ැ"], ["aa", "ා"], ["ai", "ෛ"], ["au", "ෞ"], ["A", "ැ"], ["a", ""],
  ["ii", "ී"], ["ee", "ී"], ["I", "ී"], ["i", "ි"], ["uu", "ූ"], ["oo", "ෝ"], ["U", "ූ"], ["u", "ු"],
  ["ea", "ේ"], ["E", "ේ"], ["e", "ෙ"], ["O", "ෝ"], ["o", "ො"], ["Ru", "ෲ"], ["R", "ෘ"],
];

const SPECIAL: [string, string][] = [["x", "ං"], ["H", "ඃ"]];

function match(table: [string, string][], s: string, i: number): [string, string] | null {
  let best: [string, string] | null = null;
  for (const entry of table) {
    if (s.startsWith(entry[0], i) && (!best || entry[0].length > best[0].length)) best = entry;
  }
  return best;
}

const isVowelStart = (s: string, i: number) => match(SIGNS, s, i) !== null;

export function singlishToSinhala(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const special = match(SPECIAL, input, i);
    if (special) {
      out += special[1];
      i += special[0].length;
      continue;
    }
    const cons = match(CONSONANTS, input, i);
    if (cons) {
      out += cons[1];
      i += cons[0].length;
      // Rakaransaya / yansaya: consonant + r/y + vowel → ක්‍ර, ක්‍ය
      const next = input[i];
      if ((next === "r" || next === "y") && cons[0] !== "r" && isVowelStart(input, i + 1)) {
        out += HAL + ZWJ + (next === "r" ? "ර" : "ය");
        i += 1;
      }
      const sign = match(SIGNS, input, i);
      if (sign) {
        out += sign[1];
        i += sign[0].length;
      } else {
        out += HAL;
      }
      continue;
    }
    const vowel = match(VOWELS, input, i);
    if (vowel) {
      out += vowel[1];
      i += vowel[0].length;
      continue;
    }
    out += input[i];
    i += 1;
  }
  return out;
}

/** Characters that are part of a Singlish word (everything else ends the word). */
export const SINGLISH_CHAR = /^[A-Za-z]$/;

export type Replacement = { from: number; to: number; text: string };

/**
 * Live typing: keeps the Roman letters of the word being typed and re-transliterates the
 * whole word on every key, so "k" → ක්, "ka" → ක, "kaa" → කා. Positions are caret offsets.
 */
export class SinglishTyper {
  private buf = "";
  private start = -1;
  private len = 0;

  reset() {
    this.buf = "";
    this.start = -1;
    this.len = 0;
  }

  /** A letter key. Returns the replacement to apply, or null to let the key through. */
  key(ch: string, selFrom: number, selTo: number): Replacement | null {
    if (!SINGLISH_CHAR.test(ch)) {
      this.reset();
      return null;
    }
    let to: number;
    if (this.buf && selFrom === selTo && selFrom === this.start + this.len) {
      this.buf += ch;
      to = this.start + this.len;
    } else {
      this.buf = ch;
      this.start = selFrom;
      to = selTo;
    }
    const text = singlishToSinhala(this.buf);
    this.len = text.length;
    return { from: this.start, to, text };
  }

  /** Backspace inside the word being typed removes one Roman letter. */
  backspace(selFrom: number, selTo: number): Replacement | null {
    if (!this.buf || selFrom !== selTo || selFrom !== this.start + this.len) {
      this.reset();
      return null;
    }
    this.buf = this.buf.slice(0, -1);
    const text = this.buf ? singlishToSinhala(this.buf) : "";
    const r = { from: this.start, to: this.start + this.len, text };
    this.len = text.length;
    if (!this.buf) this.reset();
    return r;
  }
}

/** On-screen keyboard rows. */
export const SINHALA_KEYS = {
  vowels: ["අ", "ආ", "ඇ", "ඈ", "ඉ", "ඊ", "උ", "ඌ", "ඍ", "එ", "ඒ", "ඓ", "ඔ", "ඕ", "ඖ"],
  consonants: [
    "ක", "ඛ", "ග", "ඝ", "ඞ", "ඟ", "ච", "ඡ", "ජ", "ඣ", "ඤ", "ඥ", "ට", "ඨ", "ඩ", "ඪ", "ණ", "ඬ",
    "ත", "ථ", "ද", "ධ", "න", "ඳ", "ප", "ඵ", "බ", "භ", "ම", "ඹ", "ය", "ර", "ල", "ව", "ශ", "ෂ", "ස", "හ", "ළ", "ෆ",
  ],
  signs: ["්", "ා", "ැ", "ෑ", "ි", "ී", "ු", "ූ", "ෘ", "ෙ", "ේ", "ෛ", "ො", "ෝ", "ෞ", "ං", "ඃ"],
  joiners: [
    { label: "්‍ර", insert: "්‍ර" },
    { label: "්‍ය", insert: "්‍ය" },
    { label: "ර්‍", insert: "ර්‍" },
    { label: "ZWJ", insert: ZWJ },
  ],
};

/** Help table shown next to the keyboard. */
export const SINGLISH_HELP: [string, string][] = [
  ["a aa A ae", "අ ආ ඇ ඈ"],
  ["i ii u uu", "ඉ ඊ උ ඌ"],
  ["e ea/E o oo/O", "එ ඒ ඔ ඕ"],
  ["k kh g gh", "ක ඛ ග ඝ"],
  ["ch Ch j ny", "ච ඡ ජ ඤ"],
  ["t T d D N", "ට ඨ ඩ ඪ ණ"],
  ["th Th dh Dh n", "ත ථ ද ධ න"],
  ["p ph b bh m", "ප ඵ බ භ ම"],
  ["y r l L w/v", "ය ර ල ළ ව"],
  ["sh Sh s h f", "ශ ෂ ස හ ෆ"],
  ["zg zd zdh zb", "ඟ ඬ ඳ ඹ"],
  ["x H", "ං ඃ"],
  ["kra kya", "ක්‍ර ක්‍ය"],
];
