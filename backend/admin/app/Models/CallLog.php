<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CallLog extends Model
{
    protected $table = 'calls';
    protected $guarded = [];
    protected $casts = ['created_at' => 'datetime', 'updated_at' => 'datetime', 'started_at' => 'datetime', 'ended_at' => 'datetime'];
}
