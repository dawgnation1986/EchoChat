<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DirectMessage extends Model
{
    protected $table = 'direct_messages';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime', 'read_at' => 'datetime'];

    public function fromUser() { return $this->belongsTo(ChatUser::class, 'from_id'); }
    public function toUser() { return $this->belongsTo(ChatUser::class, 'to_id'); }
}
