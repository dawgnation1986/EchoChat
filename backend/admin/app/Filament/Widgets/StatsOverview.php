<?php

namespace App\Filament\Widgets;

use Filament\Widgets\StatsOverviewWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Support\Facades\DB;

class StatsOverview extends StatsOverviewWidget
{
    protected static ?int $sort = 1;

    protected function getStats(): array
    {
        $today = now()->startOfDay();
        return [
            Stat::make('用户总数', DB::table('users')->count())
                ->description('今日新增 ' . DB::table('users')->where('created_at', '>=', $today)->count())
                ->color('success'),
            Stat::make('群聊数量', DB::table('chat_groups')->count())
                ->description('今日新建 ' . DB::table('chat_groups')->where('created_at', '>=', $today)->count()),
            Stat::make('今日消息', DB::table('direct_messages')->where('created_at', '>=', $today)->count()
                + DB::table('chat_group_messages')->where('created_at', '>=', $today)->count()
                + DB::table('messages')->where('created_at', '>=', $today)->count())
                ->description('私信 + 群聊 + 公共聊天室'),
            Stat::make('红包 / 礼物', DB::table('red_packets')->count() . ' / ' . DB::table('gifts')->count())
                ->description('累计发出'),
        ];
    }
}
