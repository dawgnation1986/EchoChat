<?php

namespace App\Filament\Resources;

use App\Filament\Resources\CallLog\Pages;
use App\Models\CallLog as CallLogModel;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class CallLog extends Resource
{
    protected static ?string $model = CallLogModel::class;
    protected static ?string $navigationIcon = 'heroicon-o-video-camera';
    protected static ?string $navigationLabel = '通话记录';
    protected static ?string $modelLabel = '通话记录';
    protected static ?string $pluralModelLabel = '通话记录';
    protected static ?int $navigationSort = 8;

    public static function canCreate(): bool
    {
        return false;
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('caller_id')->label('主叫 ID'),
                Tables\Columns\TextColumn::make('callee_id')->label('被叫 ID'),
                Tables\Columns\TextColumn::make('type')->label('类型')->badge()->formatStateUsing(fn($state) => (int)$state === 2 ? '视频' : '语音'),
                Tables\Columns\TextColumn::make('status')->label('状态')->badge(),
                Tables\Columns\TextColumn::make('started_at')->label('开始')->dateTime('Y-m-d H:i:s')->placeholder('-'),
                Tables\Columns\TextColumn::make('ended_at')->label('结束')->dateTime('Y-m-d H:i:s')->placeholder('-'),
                Tables\Columns\TextColumn::make('created_at')->label('发起时间')->dateTime('Y-m-d H:i:s'),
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
            'index' => Pages\ListCallLogs::route('/'),
        ];
    }
}
