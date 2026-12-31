<?php

namespace App\Filament\Resources;

use App\Filament\Resources\Gift\Pages;
use App\Models\Gift as GiftModel;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class Gift extends Resource
{
    protected static ?string $model = GiftModel::class;
    protected static ?string $navigationIcon = 'heroicon-o-gift';
    protected static ?string $navigationLabel = '礼物记录';
    protected static ?string $modelLabel = '礼物记录';
    protected static ?string $pluralModelLabel = '礼物记录';
    protected static ?int $navigationSort = 7;

    public static function canCreate(): bool
    {
        return false;
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('from_id')->label('赠送者 ID'),
                Tables\Columns\TextColumn::make('to_id')->label('接收者 ID'),
                Tables\Columns\TextColumn::make('goods_name')->label('礼物')->limit(30),
                Tables\Columns\TextColumn::make('price')->label('价格')->formatStateUsing(fn($state, $record) => ($record->price_currency ?? '') === 'balance' ? '￥' . number_format((float)($record->price_balance ?? $state), 2) : ((int)$state) . ' 回生点'),
                Tables\Columns\TextColumn::make('status')->label('状态')->badge()->formatStateUsing(fn($state) => match ((int)$state) {
                    0 => '待收下', 1 => '已收下', 2 => '已完成', default => (string)$state,
                }),
                Tables\Columns\TextColumn::make('contact')->label('收货人'),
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
            'index' => Pages\ListGifts::route('/'),
        ];
    }
}
