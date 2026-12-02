// Form validators store a translation KEY (e.g. 'auth.common.required') instead of
// the translated sentence, so a message already on screen follows the site language
// when the user switches it. A text from the API is not a key and is shown as it is.

const KEY = /^auth\.[A-Za-z0-9_.]+$/

export function errorText(t, value) {
    return typeof value === 'string' && KEY.test(value) ? t(value) : value
}
