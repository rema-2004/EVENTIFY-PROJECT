// Downloads a report in its own format (PDF / Excel / CSV) from plain table data.
// No libraries: the PDF is hand-built from canvas pages (Arabic-safe), Excel is an HTML table
// that Excel opens natively, CSV is UTF-8 with a BOM so Excel reads Arabic correctly.

function saveBlob(filename, blob) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
}

const escHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// PDF built page by page: each page is drawn on a canvas (so Arabic letters are shaped
// and right-to-left text works with the system fonts) and embedded as a JPEG image.
function buildPdf(title, lines) {
    const W = 1190
    const H = 1684
    const M = 80
    const rtl = /[؀-ۿ]/.test(String(title) + lines.join(''))
    const FONT = '"Segoe UI", Tahoma, Arial, "Noto Naskh Arabic", sans-serif'
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    const pagesJpeg = []
    let y = M

    const newPage = () => {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = '#111111'
        ctx.direction = rtl ? 'rtl' : 'ltr'
        ctx.textAlign = rtl ? 'right' : 'left'
        ctx.textBaseline = 'top'
        y = M
    }
    const flush = () => pagesJpeg.push(canvas.toDataURL('image/jpeg', 0.92).split(',')[1])
    const wrap = (text, maxW) => {
        const words = String(text).split(' ')
        const out = []
        let cur = ''
        words.forEach((w) => {
            const next = cur ? cur + ' ' + w : w
            if (cur && ctx.measureText(next).width > maxW) { out.push(cur); cur = w } else cur = next
        })
        out.push(cur)
        return out
    }
    const x = rtl ? W - M : M
    const draw = (text, size, weight, step) => {
        ctx.font = `${weight} ${size}px ${FONT}`
        wrap(text, W - 2 * M).forEach((row) => {
            if (y + step > H - M) { flush(); newPage() }
            ctx.fillText(row, x, y)
            y += step
        })
    }

    newPage()
    draw(title, 38, 'bold', 58)
    y += 12
    lines.forEach((line) => {
        if (line === '') { y += 20; return }
        draw(line, 24, 'normal', 38)
    })
    flush()

    // Assemble the PDF as bytes (the JPEG data is binary).
    const NL = String.fromCharCode(10)
    const enc = new TextEncoder()
    const parts = []
    let pos = 0
    const push = (u8) => { parts.push(u8); pos += u8.length }
    const pushStr = (str) => push(enc.encode(str))
    const offsets = []
    const obj = (n, body) => { offsets[n] = pos; pushStr([`${n} 0 obj`, body, 'endobj', ''].join(NL)) }
    const count = pagesJpeg.length
    pushStr('%PDF-1.4' + NL)
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
    obj(2, `<< /Type /Pages /Kids [${pagesJpeg.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] /Count ${count} >>`)
    pagesJpeg.forEach((b64, i) => {
        const bin = atob(b64)
        const bytes = new Uint8Array(bin.length)
        for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k)
        const img = 3 + i * 3
        const page = 4 + i * 3
        const content = 5 + i * 3
        offsets[img] = pos
        pushStr([`${img} 0 obj`, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`, 'stream', ''].join(NL))
        push(bytes)
        pushStr([ '', 'endstream', 'endobj', ''].join(NL))
        obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>`)
        const stream = 'q 595 0 0 842 0 0 cm /Im0 Do Q'
        obj(content, [`<< /Length ${stream.length} >>`, 'stream', stream, 'endstream'].join(NL))
    })
    const size = 3 + count * 3
    const xref = pos
    let table = ['xref', `0 ${size}`, '0000000000 65535 f ', ''].join(NL)
    for (let n = 1; n < size; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n ` + NL
    table += ['trailer', `<< /Size ${size} /Root 1 0 R >>`, 'startxref', `${xref}`, '%%EOF'].join(NL)
    pushStr(table)
    return new Blob(parts, { type: 'application/pdf' })
}

/**
 * @param {{name:string, format?:string, meta?:string, summary?:{label:string,value:any}[], headers:string[], rows:any[][]}} report
 * @param {string} [formatOverride] 'PDF' | 'Excel' | 'CSV'
 */
export function downloadReport(report, formatOverride) {
    const format = formatOverride || report.format
    const base = String(report.name).replace(/\s+/g, '_')
    const { headers, rows } = report
    if (format === 'PDF') {
        const lines = [
            ...(report.meta ? [report.meta, ''] : []),
            ...(report.summary || []).map((s) => `${s.label}: ${s.value}`),
            ...((report.summary || []).length ? [''] : []),
            headers.join('  |  '),
            ...rows.map((r) => r.join('  |  ')),
        ]
        saveBlob(base + '.pdf', buildPdf(report.name, lines))
    } else if (format === 'Excel') {
        const table = `<table><tr>${headers.map((h) => `<th>${escHtml(h)}</th>`).join('')}</tr>${rows
            .map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join('')}</tr>`)
            .join('')}</table>`
        const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>${table}</body></html>`
        saveBlob(base + '.xls', new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' }))
    } else {
        const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
        saveBlob(base + '.csv', new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    }
}
