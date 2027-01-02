// Mirrors the backend rule: Password::min(8)->mixedCase()->numbers()

// Returns the i18n key of the first unmet rule, or '' when the password is accepted.
export function getPasswordIssue(value) {
    if (value.length < 8) return 'auth.signup.passwordTooShort'
    if (!/\p{Lu}/u.test(value)) return 'auth.signup.passwordNeedsUppercase'
    if (!/\p{Ll}/u.test(value)) return 'auth.signup.passwordNeedsLowercase'
    if (!/\p{N}/u.test(value)) return 'auth.signup.passwordNeedsNumber'
    return ''
}

// 'strong' is only returned for passwords the backend accepts.
export function getPasswordStrength(value) {
    if (value.length < 8) return 'weak'
    return getPasswordIssue(value) ? 'medium' : 'strong'
}
