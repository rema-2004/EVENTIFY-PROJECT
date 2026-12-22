<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiKnowledgeDocument extends Model
{
    protected $fillable = [
        'doc_key',
        'title',
        'category',
        'source',
        'content',
        'chunk_count',
    ];
}
