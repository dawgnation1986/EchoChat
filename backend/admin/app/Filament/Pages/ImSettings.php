<?php

namespace App\Filament\Pages;

use Filament\Forms\Components\Section;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Forms\Concerns\InteractsWithForms;
use Filament\Forms\Contracts\HasForms;
use Filament\Forms\Form;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\DB;

/**
 * @property Form $form
 */
class ImSettings extends Page implements HasForms
{
    use InteractsWithForms;

    protected static ?string $navigationIcon = 'heroicon-o-cog-6-tooth';
    protected static ?string $navigationLabel = 'IM 配置中心';
    protected static ?string $title = 'IM 配置中心';
    protected static ?string $slug = 'im-settings';
    protected static ?int $navigationSort = 1;
    protected static string $view = 'filament.pages.im-settings';

    public ?array $data = [];

    public static function configKeys(): array
    {
        return [
            'group_file_quota_mb' => '20',
            'group_max_members' => '200',
            'red_packet_max_amount' => '200',
            'red_packet_expire_hours' => '24',
            'file_helper_ttl_days' => '3',
            'im_announcement' => '',
            'im_register_enabled' => '1',
        ];
    }

    public function mount(): void
    {
        $rows = DB::table('app_config')->whereIn('k', array_keys(self::configKeys()))->pluck('v', 'k')->all();
        $data = [];
        foreach (self::configKeys() as $k => $default) {
            $data[$k] = $rows[$k] ?? $default;
        }
        $data['im_register_enabled'] = ($data['im_register_enabled'] ?? '1') === '1';
        $this->form->fill($data);
    }

    public function form(Form $form): Form
    {
        return $form
            ->schema([
                Section::make('群聊')->columns(2)->schema([
                    TextInput::make('group_file_quota_mb')->label('群附件总额度 (MB)')->numeric()->minValue(1)->maxValue(500)->required(),
                    TextInput::make('group_max_members')->label('群最大人数')->numeric()->minValue(2)->maxValue(2000)->required(),
                ]),
                Section::make('红包与文件')->columns(2)->schema([
                    TextInput::make('red_packet_max_amount')->label('单个红包金额上限 (元)')->numeric()->minValue(1)->required(),
                    TextInput::make('red_packet_expire_hours')->label('红包过期时间 (小时)')->numeric()->minValue(1)->required(),
                    TextInput::make('file_helper_ttl_days')->label('文件传输助手保留天数')->numeric()->minValue(1)->maxValue(30)->required(),
                ]),
                Section::make('基础')->schema([
                    Toggle::make('im_register_enabled')->label('开放新用户注册'),
                    TextInput::make('im_announcement')->label('全站公告')->maxLength(300),
                ]),
            ])
            ->statePath('data');
    }

    public function save(): void
    {
        $state = $this->form->getState();
        foreach (self::configKeys() as $k => $default) {
            $v = $state[$k] ?? $default;
            if (is_bool($v)) $v = $v ? '1' : '0';
            DB::table('app_config')->updateOrInsert(['k' => $k], ['v' => (string)$v, 'updated_at' => now()]);
        }
        Notification::make()->title('配置已保存')->success()->send();
    }
}
