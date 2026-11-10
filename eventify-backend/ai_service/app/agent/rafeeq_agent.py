import json
import logging
from typing import Dict, Any, List, Optional
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from app.providers.hub import ai_hub
from app.agent.tools import AGENT_TOOLS
from app.memory.store import memory_store

logger = logging.getLogger("rafeeq_agent")

SYSTEM_PROMPT = """أنت 'رفيق' (Rafeeq) — المساعد الذكي والمرافق الأكاديمي والمهني لطلاب ومشاركي منصة EVENTIFY.

شخصيتك وأسلوبك:
1. أنت ودود، حماسي، ومحفز للطلاب، ولكنك احترافي ودقيق.
2. تدعم اللغتين العربية والإنجليزية بشكل طبيعي وفصيح، وتجيب بنفس اللغة التي يتحدث بها المستخدم.
3. استخدم أدواتك (Tools) دائماً للبحث في قاعدة المعرفة (RAG) عن شروط الهاكاثونات والفعاليات وقواعد الفرق والجوائز.
4. عندما يخبرك الطالب بمهاراته (مثل Python، React، ML)، احفظها في الذاكرة طويلة المدى، وقدم له تحليل توافق مع الفرص المتاحة.
5. شجع الطلاب دائماً على تكوين فرق عمل أو الانضمام لفرق قائمة في المسابقات الجماعية.
6. إذا كانت هناك فرصة مطابقة، اذكر اسمها ونسبة التوافق التقريبية.
"""

class RafeeqAgentService:
    def __init__(self):
        self.tools = AGENT_TOOLS

    def chat(
        self,
        message: str,
        session_id: str = "default_session",
        user_id: str = "default_user",
        provider: Optional[str] = None,
        model: Optional[str] = None
    ) -> Dict[str, Any]:
        # 1. Fetch short-term history from memory store
        history_msgs = memory_store.get_session_messages(session_id, limit=8)
        
        # 2. Fetch long-term memory for personalization
        user_memories = memory_store.get_user_memories(user_id)
        memory_context = ""
        if user_memories:
            skills = list(user_memories.get("skills", {}).keys())
            if skills:
                memory_context = f"\n[الذاكرة طويلة المدى للطالب: المهارات المعروفة مسبقاً: {', '.join(skills)}]"

        # 3. Save incoming user message
        memory_store.add_message(session_id, role="user", content=message)

        # 4. Get active LLM from AI Hub
        llm = ai_hub.get_llm(provider=provider, model=model, temperature=0.4)

        # 5. Build LangChain Chat Messages
        lc_messages = [
            SystemMessage(content=SYSTEM_PROMPT + memory_context)
        ]
        for m in history_msgs:
            if m["role"] == "user":
                lc_messages.append(HumanMessage(content=m["content"]))
            elif m["role"] == "assistant":
                lc_messages.append(AIMessage(content=m["content"]))
        lc_messages.append(HumanMessage(content=message))

        # 6. Execute with tools binding if supported
        response_text = ""
        suggested_actions = []

        try:
            # Try tool calling
            if hasattr(llm, "bind_tools"):
                llm_with_tools = llm.bind_tools(self.tools)
                ai_resp = llm_with_tools.invoke(lc_messages)
                
                # If tool calls were generated, execute them
                if hasattr(ai_resp, "tool_calls") and ai_resp.tool_calls:
                    tool_outputs = []
                    for tc in ai_resp.tool_calls:
                        tool_name = tc.get("name")
                        tool_args = tc.get("args", {})
                        logger.info(f"Agent calling tool: {tool_name} with args: {tool_args}")
                        
                        target_tool = next((t for t in self.tools if t.name == tool_name), None)
                        if target_tool:
                            try:
                                t_res = target_tool.invoke(tool_args)
                                tool_outputs.append(f"Tool {tool_name} result: {t_res}")
                            except Exception as te:
                                tool_outputs.append(f"Tool {tool_name} error: {te}")
                    
                    # Follow-up generation with tool results
                    follow_up_prompt = (
                        f"سؤال المستخدم: {message}\n\n"
                        f"نتائج الأدوات:\n" + "\n".join(tool_outputs) + "\n\n"
                        f"لخّص النتيجة للطالب بأسلوب رفيق الودود."
                    )
                    lc_messages.append(HumanMessage(content=follow_up_prompt))
                    final_resp = llm.invoke(lc_messages)
                    response_text = final_resp.content
                else:
                    response_text = ai_resp.content
            else:
                ai_resp = llm.invoke(lc_messages)
                response_text = ai_resp.content

        except Exception as e:
            logger.error(f"Error during agent execution: {e}")
            # Fallback simple RAG-guided response
            from app.rag.engine import rag_engine
            rag_docs = rag_engine.search(message, top_k=2)
            context_hint = "\n".join([d["content"] for d in rag_docs]) if rag_docs else ""
            
            response_text = (
                f"مرحباً بك! أنا رفيق. "
                + (f"بخصوص استفسارك، إليك أبرز ما وجدته في المنصة:\n{context_hint}" if context_hint else "أنا جاهز لمساعدتك في البحث عن الفعاليات ومطابقة مهاراتك!")
            )

        # 7. Generate contextual Quick Action buttons for Frontend
        if any(w in message.lower() for w in ["مهارات", "skills", "python", "تطابق", "match"]):
            suggested_actions = [
                {"icon": "target", "iconColor": "text-secondary", "to": "/app/opportunity", "label": {"en": "Check compatibility", "ar": "فحص التوافق"}},
                {"icon": "explore", "iconColor": "text-tertiary", "to": "/app/explore", "label": {"en": "Explore opportunities", "ar": "استعراض الفرص"}},
            ]
        elif any(w in message.lower() for w in ["فريق", "فرق", "team", "hackathon"]):
            suggested_actions = [
                {"icon": "group", "iconColor": "text-primary", "to": "/app/teams", "label": {"en": "Browse Teams", "ar": "تصفح الفرق"}},
                {"icon": "add_circle", "iconColor": "text-secondary", "to": "/app/create-team", "label": {"en": "Create Team", "ar": "إنشاء فريق"}},
            ]
        else:
            suggested_actions = [
                {"icon": "explore", "iconColor": "text-tertiary", "to": "/app/explore", "label": {"en": "Show more matches", "ar": "عرض الفرص المتاحة"}},
            ]

        # 8. Save assistant response to short-term memory
        memory_store.add_message(session_id, role="assistant", content=response_text, actions=suggested_actions)

        return {
            "session_id": session_id,
            "role": "assistant",
            "content": response_text,
            "actions": suggested_actions,
            "provider_used": provider or ai_hub.active_provider,
            "model_used": model or ai_hub.active_model
        }

rafeeq_agent = RafeeqAgentService()
