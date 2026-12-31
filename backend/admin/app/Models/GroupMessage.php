<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GroupMessage extends Model
{
    protected $table = 'chat_group_messages';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime'];

    public function user() { return $this->belongsTo(ChatUser::class, 'user_id'); }
    public function group() { return $this->belongsTo(ChatGroup::class, 'group_id'); }
}
