<?php

namespace App\Filament\Resources\GroupResource\RelationManagers;

use App\Models\GroupMember;
use Filament\Forms;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables;
use Filament\Tables\Table;

class MembersRelationManager extends RelationManager
{
    protected static string $relationship = 'members';
    protected static ?string $title = '群成员管理';
    protected static ?string $modelLabel = '成员';

    public function table(Table $table): Table
    {
        return $table
            ->recordTitleAttribute('id')
            ->columns([
                Tables\Columns\TextColumn::make('user_id')->label('用户 ID')->sortable(),
                Tables\Columns\TextColumn::make('user.nickname')->label('昵称'),
                Tables\Columns\TextColumn::make('nickname')->label('群昵称'),
                Tables\Columns\TextColumn::make('role')->label('身份')->badge()->formatStateUsing(fn($state) => match ((int)$state) {
                    2 => '群主', 1 => '管理员', default => '成员',
                })->color(fn($state) => match ((int)$state) { 2 => 'warning', 1 => 'success', default => 'gray' }),
                Tables\Columns\TextColumn::make('muted_until')->label('禁言到')->dateTime('Y-m-d H:i')->placeholder('未禁言'),
                Tables\Columns\IconColumn::make('status')->label('在群')->boolean(),
                Tables\Columns\TextColumn::make('joined_at')->label('加入时间')->dateTime('Y-m-d H:i'),
            ])
            ->filters([
                Tables\Filters\TernaryFilter::make('status')->label('在群状态')->trueLabel('在群')->falseLabel('已移出'),
            ])
            ->headerActions([])
            ->actions([
                Tables\Actions\Action::make('mute')->label('禁言')->icon('heroicon-o-speaker-x-mark')->color('warning')
                    ->form([
                        Forms\Components\Select::make('hours')->label('禁言时长')->options([
                            '1' => '1 小时', '24' => '1 天', '168' => '7 天', '720' => '30 天', '0' => '永久（100 年）',
                        ])->required()->native(false),
                    ])
                    ->action(function (GroupMember $record, array $data) {
                        $hours = (int)$data['hours'];
                        $record->muted_until = $hours === 0 ? now()->addYears(100) : now()->addHours($hours);
                        $record->save();
                    }),
                Tables\Actions\Action::make('unmute')->label('解除禁言')->color('success')
                    ->action(function (GroupMember $record) {
                        $record->muted_until = null;
                        $record->save();
                    }),
                Tables\Actions\Action::make('role')->label(fn(GroupMember $record) => (int)$record->role === 1 ? '取消管理员' : '设为管理员')
                    ->color('info')->visible(fn(GroupMember $record) => (int)$record->role !== 2)
                    ->action(function (GroupMember $record) {
                        $record->role = (int)$record->role === 1 ? 0 : 1;
                        $record->save();
                    }),
                Tables\Actions\Action::make('remove')->label('移出群聊')->color('danger')->requiresConfirmation()
                    ->visible(fn(GroupMember $record) => (int)$record->role !== 2)
                    ->action(function (GroupMember $record) {
                        $record->status = 0;
                        $record->save();
                    }),
            ]);
    }
}
