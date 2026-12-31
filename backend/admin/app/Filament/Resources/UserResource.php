<?php

namespace App\Filament\Resources;

use App\Filament\Resources\UserResource\Pages;
use App\Models\ChatUser;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

class UserResource extends Resource
{
    protected static ?string $model = ChatUser::class;
    protected static ?string $navigationIcon = 'heroicon-o-users';
    protected static ?string $navigationLabel = '用户管理';
    protected static ?string $modelLabel = '用户';
    protected static ?string $pluralModelLabel = '用户';
    protected static ?int $navigationSort = 2;

    public static function form(Form $form): Form
    {
        return $form->schema([
            Forms\Components\Section::make('基本资料')->columns(2)->schema([
                Forms\Components\TextInput::make('nickname')->label('昵称')->required()->maxLength(40),
                Forms\Components\TextInput::make('username')->label('账号')->disabled(),
                Forms\Components\TextInput::make('bio')->label('简介')->maxLength(200)->columnSpanFull(),
            ]),
            Forms\Components\Section::make('资产与状态')->columns(3)->schema([
                Forms\Components\TextInput::make('coin')->label('回生点')->numeric(),
                Forms\Components\TextInput::make('balance')->label('余额 (元)')->numeric(),
                Forms\Components\Select::make('role')->label('角色')->options([
                    'user' => '普通用户', 'admin' => '管理员', 'super' => '超级管理员', 'service' => '客服',
                ])->native(false),
                Forms\Components\Toggle::make('status')->label('账号正常（关闭=封禁）')->inline(false),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\ImageColumn::make('avatar')->label('头像')->circular()->height(36)->width(36),
                Tables\Columns\TextColumn::make('nickname')->label('昵称')->searchable()->sortable(),
                Tables\Columns\TextColumn::make('username')->label('账号')->searchable(),
                Tables\Columns\TextColumn::make('role')->label('角色')->badge()->formatStateUsing(fn($state) => [
                    'user' => '普通用户', 'admin' => '管理员', 'super' => '超级管理员', 'service' => '客服',
                ][$state] ?? (string)$state),
                Tables\Columns\TextColumn::make('coin')->label('回生点')->sortable(),
                Tables\Columns\TextColumn::make('balance')->label('余额'),
                Tables\Columns\IconColumn::make('status')->label('状态')->boolean(),
                Tables\Columns\TextColumn::make('created_at')->label('注册时间')->dateTime('Y-m-d H:i')->sortable(),
            ])
            ->filters([
                Tables\Filters\SelectFilter::make('role')->label('角色')->options([
                    'user' => '普通用户', 'admin' => '管理员', 'super' => '超级管理员', 'service' => '客服',
                ]),
                Tables\Filters\TernaryFilter::make('status')->label('状态')->trueLabel('正常')->falseLabel('封禁'),
            ])
            ->actions([
                Tables\Actions\EditAction::make()->label('编辑'),
                Tables\Actions\Action::make('ban')->label(fn(ChatUser $record) => (int)$record->status === 1 ? '封禁' : '解封')
                    ->color(fn(ChatUser $record) => (int)$record->status === 1 ? 'danger' : 'success')
                    ->requiresConfirmation()
                    ->action(function (ChatUser $record) {
                        $record->status = (int)$record->status === 1 ? 0 : 1;
                        $record->save();
                    }),
            ])
            ->defaultSort('id', 'desc')
            ->paginated([10, 25, 50]);
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\ListUsers::route('/'),
            'edit' => Pages\EditUser::route('/{record}/edit'),
        ];
    }
}
