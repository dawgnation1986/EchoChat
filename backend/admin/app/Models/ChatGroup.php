<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ChatGroup extends Model
{
    protected $table = 'chat_groups';
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime', 'updated_at' => 'datetime'];

    public function members() { return $this->hasMany(GroupMember::class, 'group_id'); }
    public function messages() { return $this->hasMany(GroupMessage::class, 'group_id'); }
    public function files() { return $this->hasMany(GroupFile::class, 'group_id'); }
    public function owner() { return $this->belongsTo(ChatUser::class, 'owner_id'); }
}
