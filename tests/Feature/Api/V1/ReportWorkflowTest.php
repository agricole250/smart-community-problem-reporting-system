<?php

namespace Tests\Feature\Api\V1;

use App\Models\Category;
use App\Models\Report;
use App\Models\StatusHistory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ReportWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_report_creation_requires_authentication_and_citizen_role(): void
    {
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();
        $payload = [
            'category_id' => $category->id,
            'title' => 'Large pothole near the market',
            'description' => 'A large pothole is creating a dangerous hazard for road users.',
            'location' => 'Near the central market entrance',
        ];

        $this->postJson('/api/v1/reports', $payload)
            ->assertUnauthorized();

        $staff = User::where('email', 'staff@scrs.local')->firstOrFail();
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/reports', $payload)
            ->assertForbidden();

        $this->assertDatabaseCount('reports', 0);
    }

    public function test_registered_citizen_can_create_report_with_login_token(): void
    {
        $registration = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Report Submitter',
            'email' => 'report.submitter@example.test',
            'phone' => '+250780000000',
            'password' => 'StrongPassword123',
            'password_confirmation' => 'StrongPassword123',
        ])->assertCreated();

        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();

        $this->withToken($registration->json('data.token'))
            ->postJson('/api/v1/reports', [
                'category_id' => $category->id,
                'title' => 'Large pothole near the market',
                'description' => 'A large pothole is creating a dangerous hazard for road users.',
                'location' => 'Near the central market entrance',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.active_assignment.department.name', 'Infrastructure Department');
    }

    public function test_citizen_report_is_routed_to_category_department_and_is_private(): void
    {
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();

        $response = $this->actingAs($citizen, 'sanctum')->postJson('/api/v1/reports', [
            'category_id' => $category->id,
            'title' => 'Large pothole near the market',
            'description' => 'A large pothole is creating a dangerous hazard for road users.',
            'location' => 'Near the central market entrance',
            'district' => 'Gasabo',
            'sector' => 'Kimironko',
            'latitude' => -1.9441,
            'longitude' => 30.1014,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.active_assignment.department.name', 'Infrastructure Department')
            ->assertJsonPath('data.status_history.0.new_status', 'submitted');

        $reportId = $response->json('data.id');
        $report = Report::findOrFail($reportId);

        $this->assertDatabaseHas('report_assignments', [
            'report_id' => $reportId,
            'department_id' => $category->department_id,
            'assignment_status' => 'active',
        ]);
        $this->assertSame(1, StatusHistory::where('report_id', $reportId)->count());

        $otherCitizen = User::factory()->create();

        $this->actingAs($otherCitizen, 'sanctum')
            ->getJson("/api/v1/reports/{$report->id}")
            ->assertForbidden();
    }

    public function test_department_staff_can_progress_report_and_status_changes_are_audited(): void
    {
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $staff = User::where('email', 'staff@scrs.local')->firstOrFail();
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();

        $report = Report::create([
            'report_code' => 'SCRS-TEST-000001',
            'citizen_id' => $citizen->id,
            'category_id' => $category->id,
            'title' => 'Damaged streetlight',
            'description' => 'The streetlight has stopped working and the road is dark.',
            'location' => 'Kimironko sector',
            'status' => 'submitted',
            'priority' => 'normal',
        ]);
        StatusHistory::create([
            'report_id' => $report->id,
            'previous_status' => null,
            'new_status' => 'submitted',
            'changed_by' => $citizen->id,
            'remarks' => 'Report submitted.',
            'changed_at' => now(),
        ]);

        $report->assignments()->create([
            'department_id' => $category->department_id,
            'assigned_by' => $citizen->id,
            'assigned_at' => now(),
            'assignment_status' => 'active',
        ]);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/reports/{$report->id}/status", [
                'status' => 'under_review',
            ])->assertOk()
            ->assertJsonPath('data.status', 'under_review');

        $this->patchJson("/api/v1/reports/{$report->id}/status", [
            'status' => 'in_progress',
            'remarks' => 'Repair crew has been assigned.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'in_progress');

        $this->patchJson("/api/v1/reports/{$report->id}/status", [
            'status' => 'resolved',
            'remarks' => 'The streetlight has been repaired and tested.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'resolved');

        $this->assertSame(4, StatusHistory::where('report_id', $report->id)->count());
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $citizen->id,
            'report_id' => $report->id,
            'type' => 'report_status',
        ]);
    }

    public function test_invalid_status_transition_is_rejected_with_validation_error(): void
    {
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $staff = User::where('email', 'staff@scrs.local')->firstOrFail();
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();

        $report = Report::create([
            'report_code' => 'SCRS-TEST-000002',
            'citizen_id' => $citizen->id,
            'category_id' => $category->id,
            'title' => 'Blocked drainage',
            'description' => 'Drainage is blocked and water is accumulating in the road.',
            'location' => 'Kimironko sector',
            'status' => 'submitted',
            'priority' => 'normal',
        ]);
        $report->assignments()->create([
            'department_id' => $category->department_id,
            'assigned_by' => $citizen->id,
            'assigned_at' => now(),
            'assignment_status' => 'active',
        ]);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/reports/{$report->id}/status", [
                'status' => 'resolved',
                'remarks' => 'Work was completed.',
            ])->assertUnprocessable()
            ->assertJsonPath('success', false)
            ->assertJsonStructure(['errors' => ['status']]);

        $this->assertDatabaseHas('reports', ['id' => $report->id, 'status' => 'submitted']);
    }

    public function test_citizen_can_reopen_a_resolved_report_with_audited_remarks(): void
    {
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();
        $report = Report::create([
            'report_code' => 'SCRS-TEST-000003',
            'citizen_id' => $citizen->id,
            'category_id' => $category->id,
            'title' => 'Road repair needs follow-up',
            'description' => 'The repair has failed and the pothole has returned.',
            'location' => 'Kimironko sector',
            'status' => 'resolved',
            'priority' => 'normal',
        ]);
        $report->assignments()->create([
            'department_id' => $category->department_id,
            'assigned_by' => $citizen->id,
            'assigned_at' => now(),
            'assignment_status' => 'active',
        ]);

        $this->actingAs($citizen, 'sanctum')
            ->postJson("/api/v1/reports/{$report->id}/reopen", [
                'remarks' => 'The repair failed and the issue has returned.',
            ])->assertOk()
            ->assertJsonPath('data.status', 'reopened');

        $this->assertDatabaseHas('status_histories', [
            'report_id' => $report->id,
            'previous_status' => 'resolved',
            'new_status' => 'reopened',
            'changed_by' => $citizen->id,
        ]);
    }

    public function test_report_images_are_private_and_validated_as_images(): void
    {
        Storage::fake('local');
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $category = Category::where('name', 'Road damage / potholes')->firstOrFail();
        $report = Report::create([
            'report_code' => 'SCRS-TEST-000004',
            'citizen_id' => $citizen->id,
            'category_id' => $category->id,
            'title' => 'Evidence upload test',
            'description' => 'The road surface is damaged and needs attention.',
            'location' => 'Kimironko sector',
            'status' => 'submitted',
            'priority' => 'normal',
        ]);
        $report->assignments()->create([
            'department_id' => $category->department_id,
            'assigned_by' => $citizen->id,
            'assigned_at' => now(),
            'assignment_status' => 'active',
        ]);

        $response = $this->actingAs($citizen, 'sanctum')
            ->post("/api/v1/reports/{$report->id}/images", [
                'image' => UploadedFile::fake()->image('evidence.png'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        $imageId = $response->json('data.id');
        $image = $report->images()->findOrFail($imageId);
        Storage::disk('local')->assertExists($image->image_path);

        $this->getJson("/api/v1/reports/{$report->id}/images/{$imageId}/download")
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $otherCitizen = User::factory()->create();
        $this->actingAs($otherCitizen, 'sanctum')
            ->getJson("/api/v1/reports/{$report->id}/images/{$imageId}/download")
            ->assertForbidden();
    }
}
