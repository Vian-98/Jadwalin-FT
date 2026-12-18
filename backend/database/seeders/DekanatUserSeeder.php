<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DekanatUserSeeder extends Seeder
{
    public function run(): void
    {
        $config = config('jadwalin.dekanat');

        $user = User::firstOrCreate(
            ['email' => $config['email']],
            [
                'name' => $config['name'],
                'password' => Hash::make($config['password']),
                'role' => 'staff_dekanat',
                'prodi_id' => null,
                'is_active' => true,
                'must_change_password' => false,
            ],
        );

        $user->syncRoles(['staff_dekanat']);
    }
}
