<?php

namespace App\Filament\Resources;

use App\Filament\Resources\DirectMessageResource\Pages;
use App\Models\DirectMessage as DirectMessageModel;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class DirectMessageResource extends Resource
{
    protected static ?string $model = DirectMessageModel::class;
    protected static ?string $navigationIcon = 'heroicon-o-envelope';
    protected static ?string $navigationLabel = '私信记录';
    protected static ?string $modelLabel = '私信记录';
    protected static ?string $pluralModelLabel = '私信记录';
    protected static ?int $navigationSort = 4;

    public static function canCreate(): bool
    {
        return false;
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('from_id')->label('发送者 ID'),
                Tables\Columns\TextColumn::make('to_id')->label('接收者 ID'),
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
            'index' => Pages\ListDirectMessages::route('/'),
        ];
    }
}
