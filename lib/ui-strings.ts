// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  feedbackEmail:'Reply email',note:'Message',sendNote:'Send message',sendingNote:'Sending…',sentNote:'Message saved. Thank you.',retryNote:'Message not saved. Check the email and try again.',unavailable:'Not available yet',faq:'Frequently asked questions',choose:'Choose file', drop:'Drop an MP3 or WAV here', change:'Change file', add:'Add a track to extend', start:'Compose extension', work:'Composing…', cancel:'Cancel', edit:'Edit extension', full:'Download full WAV', preview:'Preview seam', play:'Play original', pause:'Pause', resume:'Play', point:'Continuation point', length:'Extension length (seconds)', options:'More options', direction:'Direction', match:'Match source', resolve:'Resolve', build:'Build', reading:'Reading track…', analyze:'Analyzing rhythm and pitch', composing:'Composing extension', writing:'Writing WAV', original:'Original', extension:'Extension', seek:'Playback position', bad:'Couldn’t read this file. Try a fresh MP3 or WAV export.', quiet:'No music found before this point. Choose a later point or another track.', fail:'Couldn’t compose this take. Try a shorter source.', invalid:'Enter 1 to 15 seconds for a free take.', playback:'Playback unavailable. Try downloading the WAV or reopening in another browser.', menu:'Menu', skip:'Skip to content', support:'Support', back:'Extend a track', built:'Built with ShipSite',
  selected:'selected',available:'available',mode:'Mode',fresh:'AI Continuation',insert:'Original Track Extension',from:'Start (s)',total:'Target total (s)',keep:'Insert music and keep the original ending.',replace:'Replace everything after Start with instrumental music.',added:'Added',generate:'Generate two edits',join:'Play join',pauseJoin:'Pause join',save:'Export selected WAV',section:'Save added section',a:'Take A',b:'Take B',first:'Creating Take A',second:'Creating Take B',clear:'Clear source',retry:'Try again',fix:'Check timing',sample:'Use sample audio',sampleTitle:'Carefree.wav',another:'Choose another file',range:'Choose a start inside the song. For a new ending, leave some music before it.',longer:'Enter a target longer than the music you’re keeping.',limit:'Add up to 15 seconds of new music. Move Start later or reduce the target.',allowance:'Free: up to {seconds} s of new music per edit, {takes} takes to compare.',allowancePaid:'{name} — {price} once · {edits} advanced edits on one track.',allowanceLink:'Get {name}',cancelHint:'No track chosen — pick a file or use the sample audio.',dismiss:'Dismiss',exporting:'Exporting…',savedNote:'WAV saved — look for the .wav file in your downloads folder.',onDevice:'Generated on your device by our Web Audio continuation algorithm — no third-party AI model or cloud processing.',
  // toolErrorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}

/** The pricing contract's numbers the site's own code quotes (the Worker's
 * backend/pay.mjs CATALOG and content/pricing.json sell the same tiers;
 * change all three together). A component never hardcodes a price or a
 * limit: it reads them here and builds its line with allowanceCopy. */
export const pricingContract = {
  currency: "USD",
  free: { secondsPerEdit: 15, takesPerEdit: 2 },
  entry: { id: "single", name: "Single-Track Advanced Edit", amount: 7.99, advancedEdits: 3 },
  checkoutPath: "/api/pay/checkout?plan=single",
} as const;

/** The upload area's allowance line: the free plan's limits and the entry
 * paid tier beside them, in this language's numbers and currency. Neutral
 * factual copy, composed from the contract, never a testimonial. */
export function allowanceCopy(t: UiStrings, language: string): { line: string; paid: string; link: string } {
  const lang = language || "en";
  const price = formatPrice(pricingContract.entry.amount, pricingContract.currency, lang);
  return {
    line: formatMessage(t.allowance, { seconds: formatNumber(pricingContract.free.secondsPerEdit, lang), takes: formatNumber(pricingContract.free.takesPerEdit, lang) }),
    paid: formatMessage(t.allowancePaid, { name: pricingContract.entry.name, price, edits: formatNumber(pricingContract.entry.advancedEdits, lang) }),
    link: formatMessage(t.allowanceLink, { name: pricingContract.entry.name }),
  };
}
