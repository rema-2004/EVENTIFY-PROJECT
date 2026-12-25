// Curated local 16:9 widescreen covers matched to event domain & category so
// every opportunity looks vibrant even when no custom banner was uploaded.

const TOPIC_RULES = [
    {
        cover: '/assets/covers/cyber-ctf.jpg',
        pattern: /\b(cyber|ctf|owasp|penetration|pentest|forensic|security|infosec|hackthebox)\b|أمن\s*سيبراني|اختراق|تشفير/i,
    },
    {
        cover: '/assets/covers/robotics-iot.jpg',
        pattern: /\b(robot|robotics|embedded|iot|arduino|esp32|stm32|sensor|rover|mechatronic|drone)\b|روبوت|مدمجة|إنترنت\s*الأشياء/i,
    },
    {
        cover: '/assets/covers/uiux-design.jpg',
        pattern: /\b(ui\/ux|ui|ux|figma|wireframe|prototype|product\s*design|graphic)\b|تصميم|واجهات/i,
    },
    {
        cover: '/assets/covers/engineering-cad.jpg',
        pattern: /\b(cad|solidworks|autocad|revit|bim|3d\s*print|smart\s*city|civil|mechanical|architect)\b|تصميم\s*هندسي|معماري|مدينة\s*ذكية/i,
    },
    {
        cover: '/assets/covers/fintech-cloud.jpg',
        pattern: /\b(fintech|cloud|docker|kubernetes|ci\/cd|devops|microservice|aws|azure|payment|blockchain)\b|سحابي|مالية|مدفوعات/i,
    },
    {
        cover: '/assets/covers/ai-hackathon.jpg',
        pattern: /\b(ai|rag|llm|langchain|ollama|machine\s*learning|deep\s*learning|nlp|neural|data\s*science|data\s*analytics|python\s+for\s+ai|genai)\b|ذكاء\s*اصطناعي|تحليل\s*البيانات/i,
    },
    {
        cover: '/assets/covers/coding-sprint.jpg',
        pattern: /\b(full-?stack|react|laravel|tailwind|icpc|coding|programming|software|web|api|sanctum|javascript|typescript|backend|frontend)\b|برمج|تطوير\s*الويب/i,
    },
    {
        cover: '/assets/covers/tech-summit.jpg',
        pattern: /\b(career|fair|expo|summit|women\s+in\s+tech|startup|pitch|entrepreneur|open\s*source|conference|networking|graduation)\b|معرض|مؤتمر|ريادة|شركات\s*ناشئة|توظيف/i,
    },
]

const FALLBACK_POOLS = {
    competition: [
        '/assets/covers/ai-hackathon.jpg',
        '/assets/covers/cyber-ctf.jpg',
        '/assets/covers/coding-sprint.jpg',
        '/assets/covers/robotics-iot.jpg',
        '/assets/covers/fintech-cloud.jpg',
    ],
    workshop: [
        '/assets/covers/uiux-design.jpg',
        '/assets/covers/coding-sprint.jpg',
        '/assets/covers/engineering-cad.jpg',
        '/assets/covers/robotics-iot.jpg',
    ],
    course: [
        '/assets/covers/ai-hackathon.jpg',
        '/assets/covers/coding-sprint.jpg',
        '/assets/covers/uiux-design.jpg',
        '/assets/covers/fintech-cloud.jpg',
    ],
    event: [
        '/assets/covers/tech-summit.jpg',
        '/assets/covers/engineering-cad.jpg',
        '/assets/images/event1.jpeg',
        '/assets/images/event3.jpeg',
    ],
}

function stableHash(str) {
    let hash = 0
    for (let i = 0; i < str.length; i += 1) {
        hash = (hash * 31 + str.charCodeAt(i)) >>> 0
    }
    return hash
}

/**
 * Picks a topic-relevant exciting cover image for an event/card object.
 * Always prioritizes a real organizer-uploaded `cover_image` if passed to `getEventCover`.
 */
export function resolveFallbackCover(ev = {}) {
    const text = [ev.title, ev.description, ev.requirements, ev.sub].filter(Boolean).join(' ')
    for (const rule of TOPIC_RULES) {
        if (rule.pattern.test(text)) return rule.cover
    }
    const type = ev.type || ev.cat || 'event'
    const pool = FALLBACK_POOLS[type] || FALLBACK_POOLS.event
    const key = String(ev.slug || ev.id || ev.title || type)
    return pool[stableHash(key) % pool.length]
}

export function getEventCover(ev = {}) {
    return ev.cover_image || ev.img || resolveFallbackCover(ev)
}
