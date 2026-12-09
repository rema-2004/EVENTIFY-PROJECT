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
// Layout: accent bar + title + meta line, summary cards, then a real bordered table
// whose header row repeats on every page.
function buildPdf(report) {
    const { headers, rows } = report
    const title = String(report.name)
    const meta = report.meta ? String(report.meta) : ''
    const summary = report.summary || []
    const W = 1190
    const H = 1684
    const M = 80
    const FOOT = 70
    const ACCENT = '#ff4d2e'
    const INK = '#111827'
    const MUTED = '#6b7280'
    const LINE = '#d1d5db'
    const rtl = /[؀-ۿ]/.test(meta + headers.join('') + summary.map((s) => s.label).join(''))
    const isAr = (t) => /[؀-ۿ]/.test(String(t))
    const FONT = '"Segoe UI", Tahoma, Arial, "Noto Naskh Arabic", sans-serif'
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    const pagesJpeg = []
    const edgeStart = rtl ? W - M : M
    let y = M
    let pageNo = 0

    const font = (size, weight = 'normal') => { ctx.font = `${weight} ${size}px ${FONT}` }
    const align = (a) => { ctx.textAlign = a }
    const wrap = (text, maxW) => {
        const out = []
        let cur = ''
        String(text).split(' ').forEach((w) => {
            const next = cur ? cur + ' ' + w : w
            if (cur && ctx.measureText(next).width > maxW) { out.push(cur); cur = w } else cur = next
        })
        out.push(cur)
        return out
    }
    // A single very long word would overflow its cell: cut it with an ellipsis.
    const fit = (text, maxW) => {
        let t = String(text)
        if (ctx.measureText(t).width <= maxW) return t
        while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
        return t + '…'
    }

    const footer = () => {
        ctx.fillStyle = MUTED
        font(20)
        ctx.direction = 'ltr'
        align('left')
        ctx.fillText('EVENTIFY', M, H - M + 6)
        align('right')
        ctx.fillText(String(pageNo), W - M, H - M + 6)
        ctx.strokeStyle = LINE
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(M, H - M - 8)
        ctx.lineTo(W - M, H - M - 8)
        ctx.stroke()
    }
    const flush = () => { footer(); pagesJpeg.push(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]) }
    const newPage = () => {
        pageNo += 1
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = ACCENT
        ctx.fillRect(0, 0, W, 18)
        ctx.direction = rtl ? 'rtl' : 'ltr'
        ctx.textBaseline = 'top'
        align(rtl ? 'right' : 'left')
        y = M
    }

    // ---- column widths: numeric columns take what they need (headers may wrap onto two lines),
    // the first column (event / metric name) takes the rest ----
    const tableW = W - 2 * M
    const PAD = 14
    font(22)
    const need = headers.map((_, i) => {
        let m = 0
        rows.forEach((r) => { m = Math.max(m, ctx.measureText(String(r[i] ?? '')).width) })
        return m
    })
    font(21, 'bold')
    headers.forEach((h, i) => {
        const word = Math.max(...String(h).split(' ').map((w) => ctx.measureText(w).width))
        need[i] = i === 0 ? Math.max(need[i], word) : Math.max(Math.min(need[i], 200), word)
        need[i] = Math.min(need[i], i === 0 ? 520 : 260) + PAD * 2
    })
    const total = need.reduce((a, b) => a + b, 0)
    let widths
    if (total <= tableW) {
        const extra = tableW - total
        widths = need.map((n) => n + (extra * n) / total)
    } else {
        const others = total - need[0]
        const first = Math.max(260, tableW - others)
        const sum = first + others
        widths = need.map((n, i) => ((i === 0 ? first : n) / sum) * tableW)
    }
    const cols = []
    let used = 0
    widths.forEach((w) => {
        const x0 = rtl ? W - M - used - w : M + used
        cols.push({ x0, x1: x0 + w, w })
        used += w
    })
    const dirFor = (t) => (isAr(t) ? 'rtl' : 'ltr')

    const drawHeaderRow = () => {
        font(21, 'bold')
        const hl = headers.map((h, i) => wrap(h, cols[i].w - PAD * 2))
        const rh = Math.max(...hl.map((l) => l.length)) * 30 + 26
        ctx.fillStyle = '#1f2937'
        ctx.fillRect(M, y, tableW, rh)
        ctx.fillStyle = '#ffffff'
        font(21, 'bold')
        hl.forEach((lns, i) => {
            const c = cols[i]
            lns.forEach((t, k) => {
                ctx.direction = dirFor(t)
                if (i === 0) { align(rtl ? 'right' : 'left'); ctx.fillText(t, rtl ? c.x1 - PAD : c.x0 + PAD, y + 13 + k * 30) }
                else { align('center'); ctx.fillText(t, (c.x0 + c.x1) / 2, y + 13 + k * 30) }
            })
        })
        y += rh
    }

    // ---- page 1 header ----
    newPage()
    ctx.fillStyle = INK
    font(42, 'bold')
    align(rtl ? 'right' : 'left')
    wrap(title, tableW).forEach((row) => { ctx.fillText(row, edgeStart, y); y += 60 })
    if (meta) {
        ctx.fillStyle = MUTED
        font(24)
        wrap(meta, tableW).forEach((row) => { ctx.fillText(row, edgeStart, y); y += 38 })
    }
    y += 26

    // ---- summary cards (up to 4 per row) ----
    if (summary.length) {
        const perRow = Math.min(4, summary.length)
        const gap = 18
        const cw = (tableW - gap * (perRow - 1)) / perRow
        const ch = 104
        summary.forEach((s, i) => {
            const rowIdx = Math.floor(i / perRow)
            const colIdx = i % perRow
            if (colIdx === 0 && rowIdx > 0) y += ch + gap
            const x0 = rtl ? W - M - colIdx * (cw + gap) - cw : M + colIdx * (cw + gap)
            ctx.fillStyle = '#f9fafb'
            ctx.fillRect(x0, y, cw, ch)
            ctx.strokeStyle = LINE
            ctx.lineWidth = 2
            ctx.strokeRect(x0, y, cw, ch)
            ctx.fillStyle = ACCENT
            ctx.fillRect(rtl ? x0 + cw - 6 : x0, y, 6, ch)
            const tx = rtl ? x0 + cw - 24 : x0 + 24
            ctx.direction = rtl ? 'rtl' : 'ltr'
            align(rtl ? 'right' : 'left')
            ctx.fillStyle = MUTED
            font(20)
            ctx.fillText(fit(s.label, cw - 48), tx, y + 16)
            ctx.fillStyle = INK
            font(38, 'bold')
            ctx.fillText(fit(String(s.value), cw - 48), tx, y + 48)
        })
        y += ch + 40
    }

    // ---- table ----
    drawHeaderRow()
    rows.forEach((r, ri) => {
        font(22)
        const cells = r.map((c, i) => (i === 0 ? wrap(c, cols[i].w - PAD * 2).map((t) => fit(t, cols[i].w - PAD * 2)) : [fit(c, cols[i].w - PAD * 2)]))
        const lines = Math.max(...cells.map((c) => c.length))
        const rh = lines * 32 + 24
        if (y + rh > H - M - FOOT) { flush(); newPage(); drawHeaderRow() }
        ctx.fillStyle = ri % 2 ? '#f3f4f6' : '#ffffff'
        ctx.fillRect(M, y, tableW, rh)
        ctx.strokeStyle = LINE
        ctx.lineWidth = 1
        ctx.strokeRect(M, y, tableW, rh)
        ctx.fillStyle = INK
        font(22)
        cells.forEach((lns, i) => {
            const c = cols[i]
            if (i === 0) { align(rtl ? 'right' : 'left'); lns.forEach((t, k) => { ctx.direction = dirFor(t); ctx.fillText(t, rtl ? c.x1 - PAD : c.x0 + PAD, y + 12 + k * 32) }) }
            else { align('center'); lns.forEach((t, k) => { ctx.direction = dirFor(t); ctx.fillText(t, (c.x0 + c.x1) / 2, y + 12 + k * 32) }) }
            if (i > 0) {
                ctx.strokeStyle = LINE
                ctx.beginPath()
                ctx.moveTo(rtl ? c.x1 : c.x0, y)
                ctx.lineTo(rtl ? c.x1 : c.x0, y + rh)
                ctx.stroke()
            }
        })
        y += rh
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
        saveBlob(base + '.pdf', buildPdf(report))
    } else if (format === 'Excel') {
        // Title, meta line and summary come first (spanning the table width), then a blank row and the table.
        const span = Math.max(headers.length, 2)
        const top = [
            `<tr><td colspan="${span}" style="font-size:16pt;font-weight:bold">${escHtml(report.name)}</td></tr>`,
            ...(report.meta ? [`<tr><td colspan="${span}" style="color:#6b7280">${escHtml(report.meta)}</td></tr>`] : []),
            ...(report.summary || []).map((s) => `<tr><td style="font-weight:bold">${escHtml(s.label)}</td><td style="text-align:right">${escHtml(s.value)}</td></tr>`),
            `<tr><td colspan="${span}"></td></tr>`,
        ].join('')
        // Every column after the first is centred so numbers and text never touch each other;
        // percentages stay as typed ("26.7%") instead of Excel re-formatting them to "26.70%".
        const cell = (c, i) => {
            const text = String(c)
            const style = [
                i > 0 ? 'text-align:center' : '',
                /%\s*$/.test(text) || /[^\d.,\s-]/.test(text) ? "mso-number-format:'\\@'" : '',
            ].filter(Boolean).join(';')
            return `<td${style ? ` style="${style}"` : ''}>${escHtml(c)}</td>`
        }
        const table = `<table>${top}<tr>${headers.map((h, i) => `<th style="background:#1f2937;color:#ffffff${i > 0 ? ';text-align:center' : ''}">${escHtml(h)}</th>`).join('')}</tr>${rows
            .map((r) => `<tr>${r.map(cell).join('')}</tr>`)
            .join('')}</table>`
        const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>${table}</body></html>`
        saveBlob(base + '.xls', new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' }))
    } else {
        const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
        saveBlob(base + '.csv', new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    }
}
