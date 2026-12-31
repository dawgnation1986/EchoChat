<?php

namespace App\Filament\Resources;

use App\Filament\Resources\GoodsResource\Pages;
use App\Models\Goods;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Tables\Table;

/** 礼物商品管理：后台可上架/下架、设置名称/封面/分类/价格（余额 ￥）/库存 */
class GoodsResource extends Resource
{
    protected static ?string $model = Goods::class;
    protected static ?string $navigationIcon = 'heroicon-o-gift';
    protected static ?string $navigationLabel = '礼物商品';
    protected static ?string $modelLabel = '礼物商品';
    protected static ?string $pluralModelLabel = '礼物商品';
    protected static ?int $navigationSort = 9;

    public static function form(Form $form): Form
    {
        return $form->schema([
            Forms\Components\Section::make('礼物信息')->columns(2)->schema([
                Forms\Components\TextInput::make('name')->label('礼物名称')->required()->maxLength(80),
                Forms\Components\TextInput::make('category')->label('分类')->default('礼物')->maxLength(32),
                Forms\Components\Textarea::make('description')->label('礼物描述')->rows(2)->maxLength(255)->columnSpanFull(),
                Forms\Components\TextInput::make('cover')->label('封面图片地址')->helperText('填写 /uploads/xxx.jpg 或 https:// 图片地址，留空则显示默认礼物图标')->maxLength(255)->columnSpanFull(),
            ]),
            Forms\Components\Section::make('价格与库存')->columns(3)->schema([
                Forms\Components\TextInput::make('price_balance')->label('价格（余额 ￥）')->numeric()->minValue(0)->required()->default(0),
                Forms\Components\TextInput::make('stock')->label('库存数量')->numeric()->minValue(0)->required()->default(0),
                Forms\Components\Hidden::make('price_currency')->default('balance'),
                Forms\Components\Hidden::make('price')->default(0),
                Forms\Components\Toggle::make('status')->label('上架（开启后 APP 礼物商城可见）')->default(true),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('id')->label('ID')->sortable(),
                Tables\Columns\ImageColumn::make('cover')->label('封面')->height(44)->width(44)->defaultImageUrl(''),
                Tables\Columns\TextColumn::make('name')->label('礼物名称')->searchable()->sortable(),
                Tables\Columns\TextColumn::make('category')->label('分类')->badge(),
                Tables\Columns\TextColumn::make('price_balance')->label('价格 (余额)')->money('CNY')->sortable(),
                Tables\Columns\TextColumn::make('stock')->label('库存')->sortable(),
                Tables\Columns\IconColumn::make('status')->label('已上架')->boolean(),
                Tables\Columns\TextColumn::make('created_at')->label('创建时间')->dateTime('Y-m-d H:i')->sortable(),
            ])
            ->filters([
                Tables\Filters\TernaryFilter::make('status')->label('上架状态')->trueLabel('已上架')->falseLabel('已下架'),
                Tables\Filters\SelectFilter::make('category')->label('分类')->options(fn() => Goods::query()->whereNotNull('category')->distinct()->pluck('category', 'category')->toArray()),
            ])
            ->actions([
                Tables\Actions\Action::make('toggleShelf')->label(fn(Goods $record) => (int)$record->status === 1 ? '下架' : '上架')
                    ->color(fn(Goods $record) => (int)$record->status === 1 ? 'warning' : 'success')
                    ->requiresConfirmation()
                    ->action(function (Goods $record) {
                        $record->status = (int)$record->status === 1 ? 0 : 1;
                        $record->save();
                    }),
                Tables\Actions\EditAction::make()->label('编辑'),
                Tables\Actions\DeleteAction::make()->label('删除'),
            ])
            ->bulkActions([
                Tables\Actions\BulkActionGroup::make([
                    Tables\Actions\DeleteBulkAction::make()->label('删除所选'),
                    Tables\Actions\BulkAction::make('batchOn')->label('批量上架')
                        ->action(fn($records) => $records->each(fn(Goods $r) => $r->update(['status' => 1]))),
                    Tables\Actions\BulkAction::make('batchOff')->label('批量下架')
                        ->action(fn($records) => $records->each(fn(Goods $r) => $r->update(['status' => 0]))),
                ]),
            ])
            ->defaultSort('id', 'desc')
            ->paginated([10, 25, 50]);
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\ListGoods::route('/'),
            'create' => Pages\CreateGoods::route('/create'),
            'edit' => Pages\EditGoods::route('/{record}/edit'),
        ];
    }
}
