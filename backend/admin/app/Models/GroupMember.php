<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GroupMember extends Model
{
    protected $table = 'chat_group_members';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['joined_at' => 'datetime', 'muted_until' => 'datetime'];

    public function user() { return $this->belongsTo(ChatUser::class, 'user_id'); }
    public function group() { return $this->belongsTo(ChatGroup::class, 'group_id'); }
}
