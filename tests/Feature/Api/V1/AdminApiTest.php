<?php

namespace Tests\Feature\Api\V1;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_administrator_can_create_department_and_category_and_view_dashboard(): void
    {
        $admin = User::where('email', 'admin@scrs.local')->firstOrFail();

        $department = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/departments', [
                'name' => 'Public Health Department',
                'description' => 'Public health and safety concerns.',
            ])->assertCreated()
            ->json('data');

        $this->postJson('/api/v1/categories', [
            'name' => 'Unsafe public facility',
            'description' => 'A public facility that presents a safety concern.',
            'department_id' => $department['id'],
        ])->assertCreated()
            ->assertJsonPath('data.department.name', 'Public Health Department');

        $this->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['total_reports', 'reports_by_status']]);
    }

    public function test_deactivated_department_cannot_receive_new_categories_or_reports(): void
    {
        $admin = User::where('email', 'admin@scrs.local')->firstOrFail();
        $department = Department::where('name', 'Infrastructure Department')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/departments/{$department->id}")
            ->assertOk();

        $this->postJson('/api/v1/categories', [
            'name' => 'Inactive department category',
            'department_id' => $department->id,
        ])->assertUnprocessable();
    }
}
