<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RedPacket extends Model
{
    protected $table = 'red_packets';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime', 'claimed_at' => 'datetime'];
}
