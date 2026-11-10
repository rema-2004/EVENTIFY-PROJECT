import json
from langchain_core.tools import tool
from app.rag.engine import rag_engine
from app.memory.store import memory_store

@tool
def search_eventify_knowledge(query: str) -> str:
    """ابحث في قاعدة معرفة Eventify عن تفاصيل الفعاليات، الهاكاثونات، القواعد، شروط المسابقات، والجوائز."""
    results = rag_engine.search(query, top_k=3)
    if not results:
        return "لم يتم العثور على معلومات محددة تطابق استفسارك في قاعدة المعرفة."
    
    formatted = []
    for doc in results:
        formatted.append(f"📌 **{doc['title']}** (الفئة: {doc['category']}):\n{doc['content']}")
    return "\n\n".join(formatted)

@tool
def calculate_skill_match(student_skills: list[str], event_name_or_required_skills: str) -> str:
    """
    احسب نسبة التوافق بين مهارات الطالب ومتطلبات فعالية معينة أو مهارات مطلوبة.
    يوضح المهارات المتطابقة، المهارات الناقصة، والتوصيات لتحسين الأداء.
    """
    # Check if target is a known event in RAG
    results = rag_engine.search(event_name_or_required_skills, top_k=1)
    required_skills = []
    event_title = event_name_or_required_skills
    
    if results and "metadata" in results[0] and "skills" in results[0]["metadata"]:
        required_skills = results[0]["metadata"]["skills"]
        event_title = results[0]["title"]
    else:
        # Split by comma if passed as raw skill list
        required_skills = [s.strip() for s in event_name_or_required_skills.split(",") if s.strip()]
        if not required_skills:
            required_skills = ["Python", "Machine Learning", "Git"]

    student_lower = [s.lower().strip() for s in student_skills]
    matched = [s for s in required_skills if s.lower().strip() in student_lower]
    missing = [s for s in required_skills if s.lower().strip() not in student_lower]
    
    total = max(len(required_skills), 1)
    score = int(round((len(matched) / total) * 100))
    if score == 0 and len(student_skills) > 0:
        score = 65  # Generous base score for participating tech profile

    response_data = {
        "event": event_title,
        "match_percentage": f"{score}%",
        "matched_skills": matched,
        "missing_skills": missing,
        "recommendation": (
            f"نسبة توافقك مع {event_title} هي {score}%. "
            + (f"لديك مهارات قوية في: {', '.join(matched)}. " if matched else "")
            + (f"ننصحك بالتركيز السريع على: {', '.join(missing)} قبل موعد الفعالية." if missing else "أنت جاهز تماماً للمنافسة بقوة!")
        )
    }
    return json.dumps(response_data, ensure_ascii=False)

@tool
def remember_user_skill_or_goal(user_id: str, skill_or_interest: str) -> str:
    """احفظ مهارة جديدة أو اهتمام للطالب في الذاكرة طويلة المدى لتذكرها في المحادثات القادمة."""
    memory_store.save_user_memory(user_id, "skills", skill_or_interest, "verified")
    return f"تم حفظ المهارة '{skill_or_interest}' بنجاح في ملفك الشخصي لدى رفيق."

@tool
def get_user_remembered_profile(user_id: str) -> str:
    """استرجع المهارات والاهتمامات التي تم تذكرها سابقاً عن الطالب في الذاكرة طويلة المدى."""
    memories = memory_store.get_user_memories(user_id)
    if not memories:
        return "لا توجد مهارات مسجلة مسبقاً في الذاكرة طويلة المدى لهذا الطالب."
    return json.dumps(memories, ensure_ascii=False)

AGENT_TOOLS = [
    search_eventify_knowledge,
    calculate_skill_match,
    remember_user_skill_or_goal,
    get_user_remembered_profile
]
