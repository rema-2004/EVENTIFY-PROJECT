<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrganizationDocument extends Model
{
    protected $fillable = ['organization_id', 'kind', 'path', 'original_name', 'mime_type', 'size'];

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}