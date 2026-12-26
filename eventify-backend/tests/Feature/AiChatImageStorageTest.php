<?php

namespace Tests\Feature;

use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AiChatImageStorageTest extends TestCase
{
    use RefreshDatabase;

    private const TINY_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    public function test_chat_images_are_stored_on_disk_served_and_cleaned_up_on_delete(): void
    {
        Storage::fake('local');
        Http::fake([
            '*/api/agent/chat' => Http::response([
                'reply' => 'تم تحليل الصورة بنجاح.',
                'mode' => 'langchain-agent',
                'provider_id' => 'gemini',
                'model' => 'gemini-flash-lite-latest',
                'sources' => [],
                'new_memories' => [],
                'actions' => [],
                'tools_used' => [],
            ], 200),
        ]);

        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $res = $this->postJson('/api/v1/ai/chat', [
            'message' => 'شو رأيك بهذه الصورة؟',
            'image_b64' => self::TINY_PNG_B64,
            'image_mime' => 'image/png',
            'language' => 'ar',
        ]);

        $res->assertOk();

        $userMsg = AiMessage::query()->where('role', 'user')->firstOrFail();
        $this->assertStringStartsWith('storage:ai-chat/', (string) $userMsg->image_data);
        $this->assertStringNotContainsString('base64,', (string) $userMsg->image_data);

        $relativePath = substr((string) $userMsg->image_data, strlen('storage:'));
        Storage::disk('local')->assertExists($relativePath);

        $convId = $userMsg->conversation_id;
        $listRes = $this->getJson('/api/v1/ai/conversations');
        $listRes->assertOk();
        $imageUrl = data_get($listRes->json(), 'data.conversations.0.messages.0.imageUrl');
        $this->assertIsString($imageUrl);
        $this->assertStringContainsString('/api/v1/ai/chat-images/', $imageUrl);

        $filename = basename($relativePath);
        $imgRes = $this->get('/api/v1/ai/chat-images/' . $filename);
        $imgRes->assertOk();

        $this->deleteJson('/api/v1/ai/conversations/' . $convId)->assertOk();
        Storage::disk('local')->assertMissing($relativePath);
        $this->assertDatabaseMissing('ai_conversations', ['id' => $convId]);
    }

    public function test_legacy_base64_image_data_still_resolves(): void
    {
        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $conv = AiConversation::create([
            'user_id' => $student->id,
            'title' => 'Legacy Image Chat',
            'last_message_at' => now(),
        ]);
        $legacyUri = 'data:image/png;base64,' . self::TINY_PNG_B64;
        AiMessage::create([
            'conversation_id' => $conv->id,
            'role' => 'user',
            'content' => 'صورة قديمة',
            'image_data' => $legacyUri,
        ]);

        $res = $this->getJson('/api/v1/ai/conversations');
        $res->assertOk();
        $this->assertSame($legacyUri, data_get($res->json(), 'data.conversations.0.messages.0.imageUrl'));
    }
}
