<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Department;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

class ScrsSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            ['slug' => 'administrator', 'name' => 'Administrator', 'description' => 'Manages system configuration and all reports.'],
            ['slug' => 'citizen', 'name' => 'Citizen', 'description' => 'Creates and tracks personal community reports.'],
            ['slug' => 'department_manager', 'name' => 'Department Manager', 'description' => 'Oversees reports assigned to one department.'],
            ['slug' => 'department_staff', 'name' => 'Department Staff', 'description' => 'Processes reports assigned to one department.'],
        ];

        foreach ($roles as $role) {
            Role::updateOrCreate(['slug' => $role['slug']], $role);
        }

        $departments = [
            'Infrastructure Department' => 'Roads, streetlights, and public infrastructure.',
            'Environment Department' => 'Waste management and environmental concerns.',
            'Water and Sanitation Department' => 'Water supply, leaks, and sanitation.',
            'Public Works Department' => 'Drainage and public works.',
        ];

        foreach ($departments as $name => $description) {
            Department::updateOrCreate(['name' => $name], [
                'description' => $description,
                'is_active' => true,
            ]);
        }

        $categoryDepartments = [
            'Road damage / potholes' => 'Infrastructure Department',
            'Waste management / illegal dumping' => 'Environment Department',
            'Water leakage / water supply' => 'Water and Sanitation Department',
            'Blocked drainage' => 'Public Works Department',
            'Broken streetlights' => 'Infrastructure Department',
            'Damaged public infrastructure' => 'Infrastructure Department',
        ];

        foreach ($categoryDepartments as $name => $departmentName) {
            Category::updateOrCreate(
                ['name' => $name],
                [
                    'description' => "Community reports concerning {$name}.",
                    'department_id' => Department::where('name', $departmentName)->value('id'),
                    'is_active' => true,
                ],
            );
        }

        if (app()->environment('production')) {
            $adminEmail = env('SCRS_ADMIN_EMAIL');
            $adminPassword = env('SCRS_ADMIN_PASSWORD');

            if (($adminEmail === null) !== ($adminPassword === null)) {
                throw new RuntimeException('Set both SCRS_ADMIN_EMAIL and SCRS_ADMIN_PASSWORD to bootstrap production access.');
            }

            if ($adminEmail !== null && ! User::whereHas('role', fn ($query) => $query->where('slug', 'administrator'))->exists()) {
                if (strlen($adminPassword) < 12) {
                    throw new RuntimeException('SCRS_ADMIN_PASSWORD must contain at least 12 characters.');
                }

                if (User::where('email', $adminEmail)->exists()) {
                    throw new RuntimeException('SCRS_ADMIN_EMAIL is already used by a non-administrator account.');
                }

                User::create([
                    'full_name' => 'System Administrator',
                    'email' => $adminEmail,
                    'password' => $adminPassword,
                    'role_id' => Role::where('slug', 'administrator')->value('id'),
                    'is_active' => true,
                ]);
            }

            return;
        }

        $demoPassword = env('SCRS_DEMO_PASSWORD', 'ChangeMe123!');
        $infrastructure = Department::where('name', 'Infrastructure Department')->firstOrFail();

        $demoUsers = [
            ['full_name' => 'SCRS Administrator', 'email' => 'admin@scrs.local', 'role' => 'administrator', 'department_id' => null],
            ['full_name' => 'Infrastructure Manager', 'email' => 'manager@scrs.local', 'role' => 'department_manager', 'department_id' => $infrastructure->id],
            ['full_name' => 'Infrastructure Staff', 'email' => 'staff@scrs.local', 'role' => 'department_staff', 'department_id' => $infrastructure->id],
            ['full_name' => 'Demo Citizen', 'email' => 'citizen@scrs.local', 'role' => 'citizen', 'department_id' => null],
        ];

        foreach ($demoUsers as $demoUser) {
            User::updateOrCreate(
                ['email' => $demoUser['email']],
                [
                    'full_name' => $demoUser['full_name'],
                    'password' => $demoPassword,
                    'role_id' => Role::where('slug', $demoUser['role'])->value('id'),
                    'department_id' => $demoUser['department_id'],
                    'is_active' => true,
                ],
            );
        }
    }
}
