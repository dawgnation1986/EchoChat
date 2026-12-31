<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GroupFile extends Model
{
    protected $table = 'chat_group_files';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime'];

    public function user() { return $this->belongsTo(ChatUser::class, 'user_id'); }
}
