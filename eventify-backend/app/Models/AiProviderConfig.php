<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiProviderConfig extends Model
{
    protected $fillable = [
        'provider_id',
        'name',
        'enabled',
        'is_default',
        'api_key',
        'base_url',
        'selected_model',
        'available_models',
        'is_local',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'is_default' => 'boolean',
            'is_local' => 'boolean',
            'available_models' => 'array',
        ];
    }

    public static function maskSecret(?string $secret): string
    {
        $val = trim((string) $secret);
        if ($val === '') {
            return '';
        }
        if (str_contains($val, '•')) {
            return $val;
        }
        if (strlen($val) <= 8) {
            return '••••••••';
        }
        return substr($val, 0, 4) . '••••' . substr($val, -4);
    }

    public function toPublicArray(): array
    {
        $rawKey = trim((string) $this->api_key);
        return [
            'id' => $this->provider_id,
            'name' => $this->name,
            'on' => (bool) $this->enabled,
            'key' => $this->is_local ? '' : self::maskSecret($rawKey),
            'hasKey' => !$this->is_local && $rawKey !== '' && !str_contains($rawKey, '•'),
            'url' => $this->base_url,
            'saved' => $this->is_local ? filled($this->base_url) : filled($rawKey),
            'model' => $this->selected_model,
            'models' => $this->available_models ?? [],
            'local' => (bool) $this->is_local,
        ];
    }
}
