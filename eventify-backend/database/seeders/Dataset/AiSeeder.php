<?php

namespace Database\Seeders\Dataset;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * AI-related dataset:
 *  - ai_provider_configs: Ollama row (idempotent update-or-insert)
 *  - ai_memories: 15 long-term memories across the first 10 active students
 *  - ai_conversations: 10 realistic conversations (Arabic Rafeeq exchanges)
 *  - ai_messages: ~32 messages across those conversations
 *
 * Role values are 'user' | 'ai' (matching AiAssistantController::prepareTurn
 * and persistAssistantTurn which write role = 'ai').
 */
class AiSeeder extends Seeder
{
    private Carbon $now;

    public function run(): void
    {
        $this->now = now();

        $this->seedProviderConfig();
        $this->seedMemories();
        $this->seedConversations();
    }

    // ─── 1) Provider config (Ollama local) ────────────────────────
    private function seedProviderConfig(): void
    {
        $data = [
            'name' => 'Ollama',
            'enabled' => 1,
            'is_default' => 1,
            'api_key' => null,
            'base_url' => 'http://127.0.0.1:11434',
            'selected_model' => 'llama3:latest',
            'available_models' => json_encode(
                ['llama3:latest', 'llama3.2:3b', 'qwen2.5:7b', 'mistral:7b'],
                JSON_UNESCAPED_UNICODE
            ),
            'is_local' => 1,
            'updated_at' => $this->now,
        ];

        $existing = DB::table('ai_provider_configs')->where('provider_id', 'ollama')->first();
        if ($existing) {
            DB::table('ai_provider_configs')->where('provider_id', 'ollama')->update($data);
        } else {
            $data['provider_id'] = 'ollama';
            $data['created_at'] = $this->now;
            DB::table('ai_provider_configs')->insert($data);
        }
    }

    // ─── 2) Long-term memories ────────────────────────────────────
    private function seedMemories(): void
    {
        $students = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->orderByRaw("CASE WHEN email = 'student@eventify.local' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->limit(10)
            ->get(['id'])
            ->all();

        if (empty($students)) {
            throw new \RuntimeException('AiSeeder requires seeded students.');
        }

        $templates = [
            ['preference', 'تفضيلات الفعاليات', 'يفضّل حضور الفعاليات المتعلقة بالذكاء الاصطناعي وتطوير الويب.'],
            ['goal', 'هدف مهني', 'يسعى لتطوير مهارات البرمجة والعمل على مشاريع مفتوحة المصدر.'],
            ['academic', 'معلومة أكاديمية', 'طالب في السنة الثالثة، يدرس مساقات متقدمة في الخوارزميات.'],
            ['preference', 'مدينة مفضلة', 'يفضّل الفعاليات المقامة في عمّان أو أونلاين.'],
            ['skill', 'مهارة حالية', 'يعمل حالياً على تعلم React و Node.js.'],
            ['goal', 'هدف أكاديمي', 'يستعد لمشروع التخرج في مجال الذكاء الاصطناعي.'],
            ['preference', 'أسلوب التعلم', 'يفضّل الورشات التطبيقية على المحاضرات النظرية.'],
            ['goal', 'خطة مشاركة', 'ينوي المشاركة في هاكاثون الذكاء الاصطناعي القادم.'],
        ];

        $rows = [];
        foreach ($students as $i => $student) {
            $count = 1 + ($i % 2); // 1 or 2 → 15 total
            for ($j = 0; $j < $count; $j++) {
                $tpl = $templates[($i * 2 + $j) % count($templates)];
                $daysAgo = ($i * 3) + ($j * 2) + 1;

                $rows[] = [
                    'user_id' => $student->id,
                    'organization_id' => null,
                    'category' => $tpl[0],
                    'label' => $tpl[1],
                    'content' => $tpl[2],
                    'pinned' => $j === 0 ? 1 : 0,
                    'created_at' => $this->now->copy()->subDays($daysAgo),
                    'updated_at' => $this->now->copy()->subDays($daysAgo),
                ];
            }
        }

        DB::table('ai_memories')->insert($rows);
    }

    // ─── 3) Conversations + messages ──────────────────────────────
    private function seedConversations(): void
    {
        $students = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->orderByRaw("CASE WHEN email = 'student@eventify.local' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->limit(8)
            ->get(['id'])
            ->all();

        if (empty($students)) {
            throw new \RuntimeException('AiSeeder requires seeded students.');
        }

        $templates = [
            [
                'title' => 'استفسار عن فعاليات الذكاء الاصطناعي',
                'pinned' => 1,
                'messages' => [
                    ['user', 'مرحباً رفيق، شو الفعاليات المتوفرة حالياً عن الذكاء الاصطناعي؟'],
                    ['ai', "أهلاً بك! 👋\n\nإليك أهم الفعاليات المتعلقة بالذكاء الاصطناعي على المنصة:\n\n1. **هاكاثون الذكاء الاصطناعي 2027** — مسابقة جماعية (2-4 أعضاء) بجوائز 5,000 JOD، التسجيل مفتوح حالياً.\n2. **ورشة Machine Learning التطبيقية** — ورشة عملية ستُقام في إربد.\n3. **مؤتمر الذكاء الاصطناعي الأردني** — فعالية كبيرة بمشاركة خبراء.\n\nهل ترغب بمزيد من التفاصيل عن أي منها؟"],
                    ['user', 'متى موعد التسجيل في الهاكاثون؟'],
                    ['ai', "هاكاثون الذكاء الاصطناعي 2027 — التسجيل مفتوح الآن وينتهي قبل بداية الفعالية بيوم واحد.\n\n💡 يمكنك التسجيل من صفحة الفعالية مباشرة، أو الانضمام لفريق موجود."],
                ],
            ],
            [
                'title' => 'كيف أنضم لفريق في مسابقة؟',
                'pinned' => 0,
                'messages' => [
                    ['user', 'كيف أقدر أنضم لفريق في مسابقة؟'],
                    ['ai', "للالتحاق بفريق في مسابقة، عندك 3 طرق:\n\n1. **التقديم على فريق مفتوح للتجنيد** — تصفح المسابقات وابحث عن فرق بحالة recruiting.\n2. **إنشاء فريقك الخاص** — اضغط \"إنشاء فريق\" في صفحة المسابقة.\n3. **قبول دعوة** — إذا وصلك إشعار بدعوة لفريق، اقبلها من الإشعار.\n\nهل تريد أن أساعدك بخطوة معينة؟"],
                    ['user', 'بدي أعرف المسابقات اللي فيها فرق recruiting'],
                    ['ai', "الفرق المفتوحة للتجنيد حالياً:\n\n• **هاكاثون المدن الذكية** — فريق UrbanInnovators.\n• **مسابقة مشاريع التخرج** — فريق Innovators.\n• **مسابقة Blockchain & Web3** — فريق Web3Pioneers.\n\nهل تريد الانضمام لأحدها؟"],
                ],
            ],
            [
                'title' => 'توصيات فعاليات بناءً على اهتماماتي',
                'pinned' => 0,
                'messages' => [
                    ['user', 'أنا مهتم بـ Web Development، شو الفعاليات المناسبة؟'],
                    ['ai', "ممتاز! بناءً على اهتمامك بـ **Web Development**، إليك توصياتي:\n\n**ورشات قريبة:**\n• ورشة React للمبتدئين\n• ورشة Laravel API\n• ورشة Node.js و Express\n\n**دورات شاملة:**\n• دورة تطوير الويب الشاملة - Full Stack\n\n**مسابقات ذات صلة:**\n• تحدي تطبيقات الموبايل\n• هاكاثون المدن الذكية\n\n💡 أنصحك تبدأ بورشة React — أساس ممتاز لأي مشروع ويب حديث."],
                ],
            ],
            [
                'title' => 'استفسار عن التسجيل في الفعاليات',
                'pinned' => 0,
                'messages' => [
                    ['user', 'كيف أسجل بفعالية؟'],
                    ['ai', "للتسجيل في أي فعالية:\n\n1. افتح صفحة الفعالية.\n2. اضغط زر **\"التسجيل\"** (يظهر فقط إذا كان التسجيل مفتوحاً).\n3. بعد التسجيل، سيظهر في **طلباتي**.\n\n**ملاحظات:**\n• الورشات والفعاليات والدورات: التسجيل فوري (confirmed).\n• المسابقات الجماعية: التسجيل يبقى pending حتى يقبله قائد الفريق.\n\nهل تريد مساعدة في فعالية معينة؟"],
                ],
            ],
            [
                'title' => 'تسجيل في مسابقة',
                'pinned' => 1,
                'messages' => [
                    ['user', 'بدي أسجل في هاكاثون الذكاء الاصطناعي 2027'],
                    ['ai', "رائع! 🎉 هاكاثون الذكاء الاصطناعي 2027 مسابقة جماعية (2-4 أعضاء) بجوائز 5,000 JOD.\n\nبما أنه فريق، عندك خياران:\n1. **إنشاء فريق جديد** — اضغط \"إنشاء فريق\".\n2. **الانضمام لفريق موجود** — ابحث عن فرق recruiting.\n\nهل تريد أن أساعدك بإنشاء فريق؟"],
                    ['user', 'آه، بدي أعمل فريق اسمه فريق المبدعين'],
                    ['ai', "تمام! ✅ تم إنشاء فريق **فريق المبدعين** في هاكاثون الذكاء الاصطناعي 2027.\n\n🎯 يمكنك الآن:\n• دعوة أعضاء من لوحة الفريق\n• إدارة الفريق من [لوحة الفريق](/app/team-dashboard)\n\nتذكر أن حجم الفريق يتراوح بين 2-4 أعضاء."],
                ],
            ],
            [
                'title' => 'أسئلة عامة عن المنصة',
                'pinned' => 0,
                'messages' => [
                    ['user', 'شو هي منصة EVENTIFY؟'],
                    ['ai', "**EVENTIFY** منصة أردنية تربط طلاب الجامعات بالفعاليات والفرص التعليمية.\n\n**تشمل:**\n• 🎯 مسابقات وهاكاثونات\n• 🛠️ ورشات عمل تطبيقية\n• 📅 فعاليات ومؤتمرات\n• 📚 دورات تدريبية\n• 🏆 تحديات ومشاريع\n\nهل تريد أن أعرفك على فعاليات مفتوحة حالياً؟"],
                ],
            ],
            [
                'title' => 'تحسين الملف الشخصي',
                'pinned' => 0,
                'messages' => [
                    ['user', 'كيف أرفع فرصي في القبول بالمسابقات؟'],
                    ['ai', "نصائح لتحسين ملفك الشخصي:\n\n1. **أضف مهاراتك بدقة** — React، Python، Figma، إلخ.\n2. **اكتب headline واضح** — مثلاً: \"طالب هندسة برمجيات | مهتم بـ AI\".\n3. **أضف about قصير** عن نفسك وأهدافك.\n4. **ارفع دوراتك وشهاداتك** — يزيد ثقة المنظمين.\n5. **شارك بمشاريعك** في التحديات.\n\n💡 كل ما كان ملفك أغنى، كان قبولك في الفرق أسهل."],
                    ['user', 'ممكن أضيف مهارات جديدة؟'],
                    ['ai', "أكيد! تقدر تضيف مهارات من صفحة **الملف الشخصي** → قسم المهارات. أضف فقط المهارات اللي تجيدها فعلاً لأن الفرق تعتمد عليها في اختيار الأعضاء."],
                ],
            ],
            [
                'title' => 'الشهادات والدورات',
                'pinned' => 0,
                'messages' => [
                    ['user', 'هل أستطيع إضافة شهادات من دورات خارجية؟'],
                    ['ai', "نعم! ✅ يمكنك إضافة أي دورة أتممتها (Coursera، Udemy، Google، Microsoft Learn...) من صفحة الملف الشخصي → قسم الدورات.\n\nتظهر الدورات في ملفك العام ويمكن للمنظمين رؤيتها عند مراجعة طلبات الانضمام للفرق."],
                ],
            ],
            [
                'title' => 'الفعاليات القادمة هذا الأسبوع',
                'pinned' => 0,
                'messages' => [
                    ['user', 'شو الفعاليات القريبة هذا الأسبوع؟'],
                    ['ai', "إليك أبرز الفعاليات القادمة:\n\n• **معرض التعليم العالي** — مباشر حالياً في عمّان.\n• **مؤتمر التحول الرقمي** — مباشر حالياً.\n• **ورشة الأمن السيبراني التطبيقي** — مباشر الآن.\n\nهل تريد تفاصيل أي منها؟"],
                ],
            ],
            [
                'title' => 'متابعة فعالية معينة',
                'pinned' => 0,
                'messages' => [
                    ['user', 'كيف أتابع فعالية أضفتها للمحفوظات؟'],
                    ['ai', "الفعاليات المحفوظة تجدها في **الفرص المحفوظة** (Saved Opportunities).\n\nمن هناك يمكنك:\n• فتح صفحة الفعالية مباشرة.\n• إلغاء الحفظ.\n• التسجيل إذا كان التسجيل مفتوحاً.\n\n💡 أنصحك تراجع المحفوظات أسبوعياً لأن بعض الفعاليات لها مواعيد تسجيل قصيرة."],
                ],
            ],
        ];

        foreach ($templates as $i => $conv) {
            $student = $students[$i % count($students)];
            $daysAgo = $i + 1;
            $lastMessageAt = $this->now->copy()->subDays($daysAgo)->subHours(2);

            $conversationId = DB::table('ai_conversations')->insertGetId([
                'user_id' => $student->id,
                'organization_id' => null,
                'title' => $conv['title'],
                'pinned' => $conv['pinned'],
                'short_term_summary' => mb_substr($conv['title'], 0, 120),
                'last_message_at' => $lastMessageAt,
                'created_at' => $this->now->copy()->subDays($daysAgo)->subHours(4),
                'updated_at' => $lastMessageAt,
            ]);

            $messageTime = $this->now->copy()->subDays($daysAgo)->subHours(4);

            foreach ($conv['messages'] as [$role, $content]) {
                $messageTime = $messageTime->copy()->addMinutes(2);

                DB::table('ai_messages')->insert([
                    'conversation_id' => $conversationId,
                    'role' => $role,
                    'content' => $content,
                    'reply_to' => null,
                    'image_data' => null,
                    'provider_id' => $role === 'ai' ? 'ollama' : null,
                    'model' => $role === 'ai' ? 'llama3:latest' : null,
                    'mode' => $role === 'ai' ? 'langchain-agent' : null,
                    'sources' => $role === 'ai' ? json_encode([], JSON_UNESCAPED_UNICODE) : null,
                    'created_at' => $messageTime,
                    'updated_at' => $messageTime,
                ]);
            }
        }
    }
}