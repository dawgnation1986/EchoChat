<?php

namespace App\Filament\Resources;

use App\Filament\Resources\GroupResource\Pages;
use App\Filament\Resources\GroupResource\RelationManagers;
use App\Models\ChatGroup;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class GroupResource extends Resource
{
    protected static ?string $model = ChatGroup::class;
    protected static ?string $navigationIcon = 'heroicon-o-chat-bubble-left-right';
    protected static ?string $navigationLabel = '群聊管理';
    protected static ?string $modelLabel = '群聊';
    protected static ?string $pluralModelLabel = '群聊';
    protected static ?int $navigationSort = 3;

    public static function joinModeOptions(): array
    {
        return [0 => '自由加入', 1 => '需要审核', 2 => '仅邀请'];
    }

    public static function form(Form $form): Form
    {
        return $form->schema([
            Forms\Components\Section::make('群资料')->columns(2)->schema([
                Forms\Components\TextInput::make('name')->label('群名称')->required()->maxLength(40),
                Forms\Components\TextInput::make('owner_id')->label('群主用户 ID')->numeric(),
                Forms\Components\Textarea::make('description')->label('群简介')->rows(2)->maxLength(300)->columnSpanFull(),
                Forms\Components\Textarea::make('notice')->label('群公告')->rows(3)->maxLength(500)->columnSpanFull(),
                Forms\Components\Select::make('join_mode')->label('加入方式')->options(self::joinModeOptions())->native(false),
                Forms\Components\TextInput::make('invite_code')->label('邀请码')->maxLength(16),
            ]),
            Forms\Components\Section::make('管理与额度')->columns(3)->schema([
                Forms\Components\TextInput::make('max_members')->label('最大人数')->numeric()->minValue(2)->maxValue(2000),
                Forms\Components\TextInput::make('file_quota_mb')->label('附件额度 (MB)')->numeric()->minValue(0)->maxValue(500),
                Forms\Components\Toggle::make('muted_all')->label('全员禁言')->inline(false),
                Forms\Components\Toggle::make('status')->label('群正常（关闭=封禁/解散）')->inline(false),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\ImageColumn::make('avatar')->label('群头像')->circular()->height(36)->width(36),
                Tables\Columns\TextColumn::make('name')->label('群名称')->searchable()->sortable(),
                Tables\Columns\TextColumn::make('owner_id')->label('群主 ID'),
                Tables\Columns\TextColumn::make('members_count')->counts('members')->label('成员数'),
                Tables\Columns\TextColumn::make('messages_count')->counts('messages')->label('消息数'),
                Tables\Columns\TextColumn::make('file_quota_mb')->label('附件额度(MB)'),
                Tables\Columns\IconColumn::make('muted_all')->label('全员禁言')->boolean(),
                Tables\Columns\IconColumn::make('status')->label('状态')->boolean(),
                Tables\Columns\TextColumn::make('created_at')->label('创建时间')->dateTime('Y-m-d H:i')->sortable(),
            ])
            ->filters([
                Tables\Filters\TernaryFilter::make('status')->label('状态')->trueLabel('正常')->falseLabel('封禁'),
            ])
            ->actions([
                Tables\Actions\ViewAction::make()->label('成员/消息'),
                Tables\Actions\EditAction::make()->label('编辑'),
                Tables\Actions\Action::make('muteAll')->label(fn(ChatGroup $record) => (int)$record->muted_all === 1 ? '解除禁言' : '全员禁言')
                    ->color('warning')->requiresConfirmation()
                    ->action(function (ChatGroup $record) {
                        $record->muted_all = (int)$record->muted_all === 1 ? 0 : 1;
                        $record->save();
                    }),
                Tables\Actions\Action::make('open')->label(fn(ChatGroup $record) => (int)$record->status === 1 ? '封禁' : '恢复')
                    ->color(fn(ChatGroup $record) => (int)$record->status === 1 ? 'danger' : 'success')
                    ->requiresConfirmation()
                    ->action(function (ChatGroup $record) {
                        $record->status = (int)$record->status === 1 ? 0 : 1;
                        $record->save();
                    }),
            ])
            ->defaultSort('id', 'desc')
            ->paginated([10, 25, 50]);
    }

    public static function getRelations(): array
    {
        return [
            RelationManagers\MembersRelationManager::class,
            RelationManagers\MessagesRelationManager::class,
            RelationManagers\FilesRelationManager::class,
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\ListGroups::route('/'),
            'view' => Pages\ViewGroup::route('/{record}'),
            'edit' => Pages\EditGroup::route('/{record}/edit'),
        ];
    }
}
