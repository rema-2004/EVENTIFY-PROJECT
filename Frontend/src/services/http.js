// Shared request helper used by every module service.
// Builds on apiFetch() from api.js (base URL + Bearer token) and adds:
//   - JSON body encoding (FormData is sent as-is for file uploads)
//   - query string building
//   - parsing Laravel's { success, message, data, meta, errors } envelope
//   - throwing ApiError on non-2xx responses
import { apiFetch } from './api.js'
import { localizeApiErrors, localizeApiMessage } from '../utils/apiMessages.js'

export class ApiError extends Error {
    constructor(message, status, errors = null, body = null) {
        super(message)
        this.name = 'ApiError'
        this.status = status
        this.errors = errors // Laravel validation errors: { field: [messages] }
        this.body = body
    }
}

function buildQuery(params) {
    if (!params) return ''
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return
        if (Array.isArray(value)) value.forEach((v) => qs.append(`${key}[]`, v))
        else qs.append(key, value)
    })
    const str = qs.toString()
    return str ? `?${str}` : ''
}

async function send(method, path, { body, params, raw = false, headers } = {}) {
    let finalMethod = method
    let payload = body
    const finalHeaders = { ...headers }

    if (body instanceof FormData) {
        // PHP does not parse multipart bodies on PATCH/PUT, so use Laravel
        // method spoofing: POST + _method field.
        if (method === 'PATCH' || method === 'PUT') {
            body.append('_method', method)
            finalMethod = 'POST'
        }
    } else if (body !== undefined) {
        payload = JSON.stringify(body)
        finalHeaders['Content-Type'] = 'application/json'
    }

    const response = await apiFetch(`${path}${buildQuery(params)}`, {
        method: finalMethod,
        headers: finalHeaders,
        body: payload,
    })

    if (raw && response.ok) return response // file downloads (blob)

    const json = await response.json().catch(() => null)
    if (!response.ok) {
        // Arabic site: the API's English message / field errors are shown in Arabic.
        throw new ApiError(
            localizeApiMessage(json?.message || `Request failed (${response.status})`),
            response.status,
            localizeApiErrors(json?.errors ?? null),
            json,
        )
    }
    return json
}

export const http = {
    get: (path, params, opts) => send('GET', path, { ...opts, params }),
    post: (path, body, opts) => send('POST', path, { ...opts, body }),
    put: (path, body, opts) => send('PUT', path, { ...opts, body }),
    patch: (path, body, opts) => send('PATCH', path, { ...opts, body }),
    delete: (path, opts) => send('DELETE', path, opts),
}

// Wraps a single File in FormData under the given field name.
export function fileForm(field, file) {
    const form = new FormData()
    form.append(field, file)
    return form
}

// Converts a plain object to FormData (used when a payload carries a file).
export function toFormData(data) {
    const form = new FormData()
    Object.entries(data).forEach(([key, value]) => {
        if (value === undefined || value === null) return
        if (Array.isArray(value)) value.forEach((v) => form.append(`${key}[]`, v))
        else if (typeof value === 'boolean') form.append(key, value ? '1' : '0')
        else form.append(key, value)
    })
    return form
}

// Downloads a file endpoint (CV, license, CSV export) as a Blob.
export async function downloadBlob(path, params) {
    const response = await send('GET', path, { params, raw: true })
    return response.blob()
}
