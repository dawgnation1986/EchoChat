<?php

namespace App\Filament\Resources\GroupResource\RelationManagers;

use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables;
use Filament\Tables\Table;

class FilesRelationManager extends RelationManager
{
    protected static string $relationship = 'files';
    protected static ?string $title = '群附件';
    protected static ?string $modelLabel = '附件';

    public function table(Table $table): Table
    {
        return $table
            ->recordTitleAttribute('id')
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\TextColumn::make('name')->label('文件名')->limit(40)->searchable(),
                Tables\Columns\TextColumn::make('ext')->label('类型')->badge(),
                Tables\Columns\TextColumn::make('size')->label('大小')->formatStateUsing(fn($state) => number_format(((int)$state) / 1024, 1) . ' KB'),
                Tables\Columns\TextColumn::make('user.nickname')->label('上传者'),
                Tables\Columns\TextColumn::make('created_at')->label('上传时间')->dateTime('Y-m-d H:i'),
            ])
            ->defaultSort('id', 'desc')
            ->headerActions([])
            ->actions([
                Tables\Actions\DeleteAction::make()->label('删除'),
            ])
            ->paginated([10, 25, 50]);
    }
}
