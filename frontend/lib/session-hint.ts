/**
 * Remembers, on this device, that someone was signed in and where their workplace opens.
 * Static pages use it to show the right buttons at once instead of changing them after a request.
 * It is only a hint: the API still decides who may see what.
 */
const KEY = "kip-home";

/** Runs in the page before anything is painted. */
export const SESSION_HINT_SCRIPT = `try{if(localStorage.getItem("${KEY}"))document.documentElement.dataset.signedIn=""}catch{}`;

export function rememberHome(path: string | null): void {
  document.documentElement.toggleAttribute("data-signed-in", path !== null);
  try {
    if (path) localStorage.setItem(KEY, path);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be switched off; the pages then behave as for a new visitor
  }
}

export function readHome(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
