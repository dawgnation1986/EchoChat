<?php

namespace App\Filament\Resources;

use App\Filament\Resources\PublicMessage\Pages;
use App\Models\PublicMessage as PublicMessageModel;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class PublicMessage extends Resource
{
    protected static ?string $model = PublicMessageModel::class;
    protected static ?string $navigationIcon = 'heroicon-o-megaphone';
    protected static ?string $navigationLabel = '公共聊天室';
    protected static ?string $modelLabel = '公共聊天室';
    protected static ?string $pluralModelLabel = '公共聊天室';
    protected static ?int $navigationSort = 5;

    public static function canCreate(): bool
    {
        return false;
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('user.nickname')->label('发送者'),
                Tables\Columns\TextColumn::make('type')->label('类型')->badge(),
                Tables\Columns\TextColumn::make('content')->label('内容')->limit(60)->searchable(),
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
            'index' => Pages\ListPublicMessages::route('/'),
        ];
    }
}
