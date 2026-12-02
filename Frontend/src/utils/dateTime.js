// كل التواريخ والأوقات في الموقع تُعرض بتوقيت الأردن، بغض النظر عن توقيت جهاز المستخدم.

export const APP_TIME_ZONE = 'Asia/Amman'

const ymdFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
})

/** تاريخ اليوم (أو التاريخ المعطى) بصيغة YYYY-MM-DD بتوقيت الأردن. */
export function ammanDateIso(value = new Date()) {
    const d = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(d.getTime())) return ''
    return ymdFormat.format(d)
}

/** السنة بتوقيت الأردن (أو '' إذا كان التاريخ غير صالح). */
export function ammanYear(value) {
    const iso = ammanDateIso(value)
    return iso ? Number(iso.slice(0, 4)) : ''
}
