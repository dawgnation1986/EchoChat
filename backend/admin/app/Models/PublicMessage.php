<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PublicMessage extends Model
{
    protected $table = 'messages';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime'];

    public function user() { return $this->belongsTo(ChatUser::class, 'user_id'); }
}
