import { rafeeqService } from './rafeeqService.js'

export function detectTextLanguage(text, fallback = 'ar') {
    const raw = String(text || '').trim()
    const fb = fallback === 'en' ? 'en' : 'ar'
    if (!raw || raw === '__AUTO_EVENT_SUMMARY__') return fb
    const arChars = (raw.match(/[\u0600-\u06FF]/g) || []).length
    const enChars = (raw.match(/[A-Za-z]/g) || []).length
    if (arChars >= 2) return 'ar'
    if (enChars >= 1 && arChars === 0) return 'en'
    if (arChars > enChars) return 'ar'
    if (enChars > arChars) return 'en'
    return fb
}

export function cleanSpeechText(text) {
    return String(text || '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[*#`>_~]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

export function stopRafeeqSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
            window.speechSynthesis.cancel()
        } catch {
            // ignore
        }
    }
}

export function speakRafeeqText(text, fallbackLang = 'ar', { onStart, onEnd } = {}) {
    const spoken = cleanSpeechText(text)
    if (!spoken || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
        window.speechSynthesis.cancel()
        const langCode = detectTextLanguage(spoken, fallbackLang)
        const targetLang = langCode === 'ar' ? 'ar-SA' : 'en-US'
        const utter = new SpeechSynthesisUtterance(spoken)
        utter.lang = targetLang
        utter.rate = 1.02

        const voices = window.speechSynthesis.getVoices?.() || []
        const prefix = langCode === 'ar' ? 'ar' : 'en'
        const matchedVoice = voices.find((v) => String(v.lang || '').toLowerCase().startsWith(prefix))
        if (matchedVoice) {
            utter.voice = matchedVoice
        }

        utter.onstart = () => onStart?.()
        utter.onend = () => onEnd?.()
        utter.onerror = () => onEnd?.()
        window.speechSynthesis.speak(utter)
    } catch {
        onEnd?.()
    }
}

async function convertAudioBlobToWav(blob) {
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AudioCtx) return blob
    let ctx = null
    try {
        const arrBuf = await blob.arrayBuffer()
        ctx = new AudioCtx()
        const decoded = await ctx.decodeAudioData(arrBuf)
        const targetRate = 16000
        const frameCount = Math.max(1, Math.floor(decoded.duration * targetRate))
        const offline = new OfflineAudioContext(1, frameCount, targetRate)
        const src = offline.createBufferSource()
        src.buffer = decoded
        src.connect(offline.destination)
        src.start(0)
        const rendered = await offline.startRendering()
        const samples = rendered.getChannelData(0)

        const buf = new ArrayBuffer(44 + samples.length * 2)
        const view = new DataView(buf)
        const writeStr = (offset, str) => {
            for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i))
        }
        writeStr(0, 'RIFF')
        view.setUint32(4, 36 + samples.length * 2, true)
        writeStr(8, 'WAVE')
        writeStr(12, 'fmt ')
        view.setUint32(16, 16, true)
        view.setUint16(20, 1, true)
        view.setUint16(22, 1, true)
        view.setUint32(24, targetRate, true)
        view.setUint32(28, targetRate * 2, true)
        view.setUint16(32, 2, true)
        view.setUint16(34, 16, true)
        writeStr(36, 'data')
        view.setUint32(40, samples.length * 2, true)

        let offset = 44
        for (let i = 0; i < samples.length; i += 1) {
            const s = Math.max(-1, Math.min(1, samples[i]))
            view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
            offset += 2
        }
        return new Blob([buf], { type: 'audio/wav' })
    } catch {
        return blob
    } finally {
        if (ctx) {
            try { await ctx.close() } catch { /* ignore */ }
        }
    }
}

function startBrowserSpeechRecognition({ ar, onListeningChange, onStatus, onTranscript, onError }) {
    const SpeechRec = typeof window !== 'undefined'
        ? (window.SpeechRecognition || window.webkitSpeechRecognition)
        : null
    if (!SpeechRec) return null

    const rec = new SpeechRec()
    rec.lang = ar ? 'ar-SA' : (navigator.language || 'en-US')
    rec.interimResults = false
    rec.maxAlternatives = 1
    let captured = ''
    let hadError = false

    rec.onstart = () => {
        onListeningChange?.(true)
        onStatus?.(ar ? 'تحدّث الآن...' : 'Speak now...')
    }
    rec.onresult = (ev) => {
        const txt = ev?.results?.[0]?.[0]?.transcript?.trim()
        if (txt) captured = txt
    }
    rec.onerror = (ev) => {
        hadError = true
        captured = ''
        onListeningChange?.(false)
        const msgs = {
            'not-allowed': ar ? 'تم رفض الوصول إلى الميكروفون.' : 'Microphone access was denied.',
            'no-speech': ar ? 'لم يُكتشف أي كلام. حاول مرة أخرى.' : 'No speech detected. Try again.',
        }
        onError?.(msgs[ev.error] || (ar ? 'تعذّر التقاط الصوت من المتصفح، جرّب الكتابة.' : 'Browser speech failed; try typing.'))
    }
    rec.onend = () => {
        onListeningChange?.(false)
        if (captured) {
            onStatus?.('')
            onTranscript?.(captured)
        } else if (!hadError) {
            onError?.(ar ? 'لم يُسمع صوت واضح، جرّب التحدث قرب المايك.' : 'No clear speech heard; try speaking closer to the mic.')
        }
    }

    try {
        rec.start()
        return () => {
            try { rec.abort() } catch { /* ignore */ }
            onListeningChange?.(false)
        }
    } catch {
        onListeningChange?.(false)
        return null
    }
}

let preferBrowserStt = false

/**
 * Bilingual voice capture:
 * Records microphone audio, converts to clean 16kHz PCM WAV, and transcribes via server Pipecat/Gemini STT
 * so both Arabic and English work automatically in Chrome, Edge, and Firefox without language toggles.
 * Automatically falls back to browser Web Speech Recognition when no server cloud STT key is configured.
 */
export function startBilingualVoiceCapture({ ar, onListeningChange, onStatus, onTranscript, onError }) {
    let stopped = false
    let recorder = null
    let stream = null
    let audioCtx = null
    let rafId = null
    let maxTimer = null
    let browserAbort = null

    if (preferBrowserStt) {
        browserAbort = startBrowserSpeechRecognition({ ar, onListeningChange, onStatus, onTranscript, onError })
        if (browserAbort) {
            return { stop: () => browserAbort?.() }
        }
    }

    const cleanupAudioMonitor = () => {
        if (rafId) {
            cancelAnimationFrame(rafId)
            rafId = null
        }
        if (maxTimer) {
            clearTimeout(maxTimer)
            maxTimer = null
        }
        if (audioCtx) {
            try { audioCtx.close() } catch { /* ignore */ }
            audioCtx = null
        }
    }

    const stop = () => {
        if (stopped) return
        stopped = true
        cleanupAudioMonitor()
        if (browserAbort) {
            browserAbort()
            browserAbort = null
            return
        }
        try {
            if (recorder && recorder.state !== 'inactive') {
                recorder.stop()
            }
        } catch {
            onListeningChange?.(false)
        }
    }

    onListeningChange?.(true)
    onStatus?.(ar ? 'جارٍ تشغيل الميكروفون...' : 'Starting microphone...')

    ;(async () => {
        if (!navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            browserAbort = startBrowserSpeechRecognition({ ar, onListeningChange, onStatus, onTranscript, onError })
            if (!browserAbort) {
                onListeningChange?.(false)
                onError?.(ar ? 'الإدخال الصوتي غير مدعوم في هذا المتصفح.' : 'Voice input is not supported in this browser.')
            }
            return
        }

        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            if (stopped) {
                stream.getTracks().forEach((t) => t.stop())
                onListeningChange?.(false)
                return
            }

            const chunks = []
            recorder = new MediaRecorder(stream)
            recorder.ondataavailable = (ev) => {
                if (ev.data?.size > 0) chunks.push(ev.data)
            }

            recorder.onstart = () => {
                onListeningChange?.(true)
                onStatus?.(
                    ar
                        ? 'تحدّث الآن (عربي أو إنجليزي) — اضغط إيقاف عند الانتهاء'
                        : 'Speak now (Arabic or English) — tap stop when done',
                )
            }

            recorder.onstop = async () => {
                stopped = true
                cleanupAudioMonitor()
                stream?.getTracks().forEach((t) => t.stop())
                onListeningChange?.(false)

                const rawBlob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
                if (rawBlob.size < 200) {
                    onError?.(ar ? 'التسجيل قصير جداً، تحدّث قليلاً ثم أوقفه.' : 'Recording too short; speak a little longer.')
                    return
                }

                onStatus?.(ar ? 'جارٍ تجهيز الصوت وتحويله إلى نص...' : 'Processing audio and transcribing...')
                const wavBlob = await convertAudioBlobToWav(rawBlob)
                const res = await rafeeqService.transcribeAudio(wavBlob, 'auto')
                if (res?.ok && res?.text?.trim()) {
                    onStatus?.('')
                    onTranscript?.(res.text.trim())
                    return
                }

                if (res?.engine === 'pipecat-browser-stt') {
                    preferBrowserStt = true
                    const recStop = startBrowserSpeechRecognition({ ar, onListeningChange, onStatus, onTranscript, onError })
                    if (recStop) {
                        browserAbort = recStop
                        onStatus?.(ar ? 'لا يوجد مفتاح STT سحابي؛ تم التبديل لإملاء المتصفح — تحدّث الآن...' : 'No cloud STT key active; switched to browser speech — speak now...')
                        return
                    }
                }

                onError?.(
                    ar
                        ? 'تعذّر تحويل الصوت إلى نص — تأكد من وضوح الصوت أو اتصال خدمة الذكاء الاصطناعي.'
                        : 'Could not transcribe speech — check microphone clarity or AI service connection.',
                )
            }

            const AudioCtx = window.AudioContext || window.webkitAudioContext
            if (AudioCtx) {
                try {
                    audioCtx = new AudioCtx()
                    const source = audioCtx.createMediaStreamSource(stream)
                    const analyser = audioCtx.createAnalyser()
                    analyser.fftSize = 1024
                    source.connect(analyser)
                    const data = new Uint8Array(analyser.fftSize)
                    const startedAt = performance.now()
                    let ambientSum = 0
                    let ambientSamples = 0
                    let heardSpeech = false
                    let lastLoudAt = startedAt

                    const tick = () => {
                        if (stopped || !recorder || recorder.state !== 'recording') return
                        analyser.getByteTimeDomainData(data)
                        let sumSq = 0
                        for (let i = 0; i < data.length; i += 1) {
                            const v = (data[i] - 128) / 128
                            sumSq += v * v
                        }
                        const rms = Math.sqrt(sumSq / data.length)
                        const now = performance.now()
                        const elapsed = now - startedAt

                        if (elapsed >= 150 && elapsed < 450) {
                            ambientSum += rms
                            ambientSamples += 1
                        } else if (elapsed >= 450) {
                            const ambient = Math.min(0.03, ambientSamples ? ambientSum / ambientSamples : 0.008)
                            const speechThreshold = Math.max(0.015, ambient * 1.8)
                            if (rms > speechThreshold) {
                                heardSpeech = true
                                lastLoudAt = now
                            } else if (heardSpeech && elapsed > 1400 && now - lastLoudAt > 1700) {
                                stop()
                                return
                            }
                        }
                        rafId = requestAnimationFrame(tick)
                    }
                    rafId = requestAnimationFrame(tick)
                } catch {
                    // manual stop works cleanly
                }
            }

            maxTimer = setTimeout(() => {
                if (!stopped) stop()
            }, 15000)

            recorder.start(250)
        } catch {
            onListeningChange?.(false)
            browserAbort = startBrowserSpeechRecognition({ ar, onListeningChange, onStatus, onTranscript, onError })
            if (!browserAbort) {
                onError?.(ar ? 'تعذّر الوصول إلى الميكروفون. تأكد من السماح بالمايك في المتصفح.' : 'Could not access microphone; please allow mic permission.')
            }
        }
    })()

    return { stop }
}
