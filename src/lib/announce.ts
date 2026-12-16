import { GOODLIFE_BAR } from "@/content/goodlife";

/** Where the browser remembers the announcement someone closed (its id). */
export const BAR_KEY = "stretchflex-bar";

/** Set on <html> once the bar is closed; the stylesheet hides the bar and gives its room back. */
export const BAR_OFF = "data-bar-off";

/**
 * Runs before the page paints (src/app/layout.tsx), so a bar that was closed
 * never flashes back on the next page.
 */
export const BAR_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(BAR_KEY)})===${JSON.stringify(GOODLIFE_BAR.id)})document.documentElement.setAttribute(${JSON.stringify(BAR_OFF)},"")}catch(e){}`;
