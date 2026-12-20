<?php

namespace Database\Seeders;

use App\Models\AiKnowledgeDocument;
use App\Models\AiProviderConfig;
use Illuminate\Database\Seeder;

class AiSeedSeeder extends Seeder
{
    public function run(): void
    {
        $providers = [
            [
                'provider_id' => 'openai',
                'name' => 'OpenAI',
                'enabled' => false,
                'is_default' => false,
                'api_key' => env('OPENAI_API_KEY', ''),
                'base_url' => 'https://api.openai.com/v1',
                'selected_model' => 'gpt-4o',
                'available_models' => ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano', 'o3-mini', 'o4-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
                'is_local' => false,
            ],
            [
                'provider_id' => 'gemini',
                'name' => 'Google Gemini',
                'enabled' => false,
                'is_default' => false,
                'api_key' => env('GEMINI_API_KEY', ''),
                'base_url' => null,
                'selected_model' => 'gemini-2.5-flash',
                'available_models' => ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-pro', 'gemini-1.5-flash'],
                'is_local' => false,
            ],
            [
                'provider_id' => 'ollama',
                'name' => 'Ollama',
                'enabled' => true,
                'is_default' => true,
                'api_key' => null,
                'base_url' => env('OLLAMA_URL', 'http://localhost:11434'),
                'selected_model' => 'qwen2.5:0.5b',
                'available_models' => ['qwen2.5:0.5b', 'qwen2.5:3b', 'qwen2.5:7b', 'llama3.1:8b', 'llama3.2:3b', 'llama3.2:1b', 'mistral:7b', 'gemma2:9b', 'deepseek-r1:7b'],
                'is_local' => true,
            ],
        ];

        foreach ($providers as $row) {
            AiProviderConfig::updateOrCreate(
                ['provider_id' => $row['provider_id']],
                $row
            );
        }

        $docs = [
            [
                'doc_key' => 'seed-platform-overview',
                'title' => 'About EVENTIFY & Rafeeq AI',
                'category' => 'platform',
                'source' => 'seed',
                'content' => "EVENTIFY is an AI-powered student opportunity hub connecting university students and graduates with competitions, workshops, courses, events, and team formation.\n\nمنصة EVENTIFY هي منصة ذكية لربط الطلاب والخريجين بالفرص النوعية مثل المسابقات، ورش العمل، الدورات، وتكوين الفرق مع مساعد رفيق الذكي.",
                'chunk_count' => 1,
            ],
            [
                'doc_key' => 'seed-global-ai-challenge',
                'title' => 'Global AI Innovation Challenge 2026',
                'category' => 'opportunities',
                'source' => 'seed',
                'content' => "Global AI Innovation Challenge 2026 is a flagship applied AI hackathon open to teams of 2 to 4 members.\n\nتحدي الابتكار العالمي بالذكاء الاصطناعي 2026: هاكاثون متخصص في الذكاء الاصطناعي التطبيقي للفرق من 2 إلى 4 أعضاء، يركّز على Python والتعلم الآلي وبناء أنظمة RAG.",
                'chunk_count' => 1,
            ],
            [
                'doc_key' => 'seed-teams-guide',
                'title' => 'Teams & Recruitment Guide',
                'category' => 'teams',
                'source' => 'seed',
                'content' => "Students can browse active teams on /app/teams, request to join teams, or recruit members on /app/team-dashboard.\n\nيمكن للطلاب تصفح الفرق النشطة عبر صفحة الفرق وطلب الانضمام حسب مهاراتهم أو إنشاء فريق جديد.",
                'chunk_count' => 1,
            ],
            [
                'doc_key' => 'seed-cv-readiness',
                'title' => 'CV Upload & Skill Matching Tips',
                'category' => 'cv',
                'source' => 'seed',
                'content' => "Upload a clear PDF CV at /app/upload-cv to extract core skills and raise opportunity match scores.\n\nلرفع نسبة التطابق في السيرة الذاتية: أضف مشاريع تطبيقية حديثة وحدد المهارات التقنية بدقة.",
                'chunk_count' => 1,
            ],
            [
                'doc_key' => 'seed-certificates-verification',
                'title' => 'Verified Certificates & Organization Verification',
                'category' => 'faq',
                'source' => 'seed',
                'content' => "Organizations undergo admin verification before publishing competitions and issuing verified certificates.\n\nتخضع المنظمات في EVENTIFY لتوثيق من الإدارة قبل نشر الفرص الرسمية وإصدار الشهادات.",
                'chunk_count' => 1,
            ],
        ];

        foreach ($docs as $doc) {
            AiKnowledgeDocument::updateOrCreate(
                ['doc_key' => $doc['doc_key']],
                $doc
            );
        }
    }
}
