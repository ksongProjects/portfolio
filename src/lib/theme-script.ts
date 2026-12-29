export const THEME_STORAGE_KEY = 'site-theme'

/** Runs before the page is painted, so a visitor who chose blue does not see black first. */
export const themeScript = `try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='blue')document.documentElement.dataset.theme='blue'}catch{}`
