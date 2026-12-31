<?php

namespace App\Models;

use Filament\Models\Contracts\FilamentUser;
use Filament\Models\Contracts\HasName;
use Filament\Panel;
use Illuminate\Foundation\Auth\User as Authenticatable;

/** 后台管理员（admin_users 表），Filament 登录用 */
class User extends Authenticatable implements FilamentUser, HasName
{
    protected $table = 'admin_users';

    public $timestamps = false;

    protected $fillable = ['username', 'password', 'nickname', 'role', 'status', 'user_id'];

    protected $hidden = ['password'];

    public function canAccessPanel(Panel $panel): bool
    {
        return (int)$this->status === 1;
    }

    public function getFilamentName(): string
    {
        return (string)($this->nickname ?: $this->username);
    }
}
