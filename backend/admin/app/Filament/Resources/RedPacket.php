<?php

namespace App\Filament\Resources;

use App\Filament\Resources\RedPacket\Pages;
use App\Models\RedPacket as RedPacketModel;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class RedPacket extends Resource
{
    protected static ?string $model = RedPacketModel::class;
    protected static ?string $navigationIcon = 'heroicon-o-gift-top';
    protected static ?string $navigationLabel = '红包记录';
    protected static ?string $modelLabel = '红包记录';
    protected static ?string $pluralModelLabel = '红包记录';
    protected static ?int $navigationSort = 6;

    public static function canCreate(): bool
    {
        return false;
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('scene')->label('场景')->badge(),
                Tables\Columns\TextColumn::make('from_id')->label('发送者 ID'),
                Tables\Columns\TextColumn::make('to_id')->label('接收者 ID'),
                Tables\Columns\TextColumn::make('amount')->label('金额 (元)')->money('CNY'),
                Tables\Columns\TextColumn::make('greeting')->label('祝福语')->limit(30),
                Tables\Columns\TextColumn::make('status')->label('状态')->badge()->formatStateUsing(fn($state) => match ((int)$state) {
                    0 => '待领取', 1 => '已领取', 2 => '已过期', default => (string)$state,
                }),
                Tables\Columns\TextColumn::make('created_at')->label('时间')->dateTime('Y-m-d H:i:s'),
            ])
            ->defaultSort('id', 'desc')
            ->actions([
                Tables\Actions\DeleteAction::make()->label('删除'),
            ])
            ->bulkActions([
                Tables\Actions\BulkActionGroup::make([
                    Tables\Actions\DeleteBulkAction::make()->label('删除所选'),
                ]),
            ])
            ->paginated([10, 25, 50]);
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\ListRedPackets::route('/'),
        ];
    }
}
